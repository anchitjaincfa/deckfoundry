import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {Pool,type PoolClient} from 'pg';
import {z} from 'zod';
import {DeckLineSchema,PlayerDataSchema,QuoteOptionsSchema,ShopSaveSchema,TRANSITIONS,type Access,type Player,type Shop,type Quote,type QuoteEnvelope,type PullRequest,type RequestStatus,type DeckLine,type QuoteOptions,type LineDiff} from '../src/lib/types.js';
import {cards,starterCollection,starterDecks,starterInventory,demoShop} from '../src/lib/seed.js';
import {priceWants,shopifyCartUrl} from '../src/lib/domain.js';
import {transaction} from './db.js';
import {HttpError,fail} from './errors.js';

type Row=Record<string,any>;
type Meta={ip:string};
const known=new Set(cards.map(c=>c.id));
const id=z.string().uuid();
const identity=z.object({id}).strict();
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const freshKey=(role:'player'|'merchant')=>(role==='player'?'dfp_':'dfm_')+randomBytes(32).toString('base64url');
const day=86400000;
const stamp=(days:number)=>new Date(Date.now()+days*day).toISOString();
const REQUEST_STATUSES=['requested','accepted','rejected','fulfilled','cancelled','released'] as const;
function parse<S extends z.ZodType>(schema:S,data:unknown):z.output<S> {
 const result=schema.safeParse(data);
 if(!result.success)throw new HttpError(400,'invalid','Invalid request data',{details:result.error.issues.map(i=>({path:i.path.join('.'),message:i.message})).slice(0,12)});
 return result.data;
}
function checkCards(values:Iterable<string>){for(const value of values)if(!known.has(value))fail(400,'invalid','Unknown card: '+value)}
function playerView(row:Row):Player{return {id:row.id,revision:row.revision,data:row.data,expiresAt:new Date(row.expires_at).toISOString()}}
function shopView(row:Row):Shop{return {...row.data,id:row.id,revision:row.revision,updatedAt:new Date(row.updated_at).toISOString(),expiresAt:new Date(row.expires_at).toISOString()}}
function requestView(row:Row):PullRequest{return {id:row.id,shopId:row.shop_id,status:row.status,quote:row.quote,createdAt:new Date(row.created_at).toISOString(),displayHandle:row.display_handle,pickupCode:row.pickup_code}}
function normalizeIp(ip:string):string {
 if(ip.startsWith('::ffff:') && /^\d+\.\d+\.\d+\.\d+$/.test(ip.slice(7)))return ip.slice(7);
 if(!ip.includes(':'))return ip;
 const halves=ip.split('::');
 const left=(halves[0]||'').split(':').filter(Boolean);
 const right=(halves[1]||'').split(':').filter(Boolean);
 const all=halves.length===2?[...left,...Array(Math.max(0,8-left.length-right.length)).fill('0'),...right]:left;
 return all.slice(0,4).map(x=>parseInt(x||'0',16).toString(16)).join(':')+'/64';
}
function quoteDiff(before:Quote,after:Quote):LineDiff[]{
 const totals=(q:Quote)=>{const out=new Map<string,{quantity:number;totalCents:number}>();for(const l of q.lines){const p=out.get(l.requestedCardId)||{quantity:0,totalCents:0};p.quantity+=l.quantity;p.totalCents+=l.quantity*l.priceCents;out.set(l.requestedCardId,p)}return out};
 const a=totals(before),b=totals(after);
 return [...new Set([...a.keys(),...b.keys()])].sort().map(cardId=>({cardId,before:a.get(cardId)||{quantity:0,totalCents:0},after:b.get(cardId)||{quantity:0,totalCents:0}})).filter(x=>JSON.stringify(x.before)!==JSON.stringify(x.after));
}
function quoteFingerprint(q:Quote):string{
 const lines=q.lines.map(l=>[l.sku,l.cardId,l.requestedCardId,l.quantity,l.priceCents,l.condition,l.variantId??null])
  .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const shortfalls=q.shortfalls.map(s=>[s.cardId,s.unavailable,s.budgetExcluded])
  .sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
 return JSON.stringify([lines,shortfalls,q.totalCents,q.requestedCount,q.availableCount,q.unavailableCount,q.budgetExcludedCount]);
}
export class Service {
 public pool:Pool;
 constructor(pool:Pool){this.pool=pool}
 private async auth(c:PoolClient,token:string,role:'player'|'merchant',resourceId?:string,lock=false):Promise<Row>{
  const prefix=role==='player'?'dfp_':'dfm_';
  if(!token.startsWith(prefix))fail(403,'forbidden','A '+role+' access key is required');
  if(!/^df[pm]_[A-Za-z0-9_-]{43}$/.test(token))fail(404,'not_found','Workspace not found');
  const table=role==='player'?'df_players':'df_shops';
  const result=await c.query('SELECT * FROM '+table+' WHERE token_hash=$1 AND expires_at>now()'+(lock?' FOR NO KEY UPDATE':''),[hash(token)]);
  const row=result.rows[0];
  if(!row || (resourceId && row.id!==resourceId))fail(404,'not_found','Workspace not found');
  return row;
 }
 private async renew(c:PoolClient,row:Row,role:'player'|'merchant'){
  if(role==='merchant' && row.data.sandbox)return;
  const table=role==='player'?'df_players':'df_shops';
  await c.query('UPDATE '+table+" SET expires_at=now()+interval '90 days' WHERE id=$1",[row.id]);
 }
 private async rate(c:PoolClient,key:string,max:number,windowSeconds=3600){
  const bucket=key+':'+Math.floor(Date.now()/(windowSeconds*1000));
  const r=await c.query('INSERT INTO df_rates(bucket,count,expires_at) VALUES($1,1,now()+($2::text || \' seconds\')::interval) ON CONFLICT(bucket) DO UPDATE SET count=df_rates.count+1 RETURNING count',[bucket,windowSeconds*2]);
  if(r.rows[0].count>max)fail(429,'quota','Too many requests. Please try again later');
 }
 private async creationLimit(c:PoolClient,meta:Meta,kind:string){
  if(process.env.VERCEL && !process.env.IP_HASH_SALT)fail(503,'unavailable','Workspace creation is temporarily unavailable');
  await this.rate(c,'create:'+kind+':'+hash((process.env.IP_HASH_SALT||'local-development')+normalizeIp(meta.ip)),kind==='player'?20:10);
  await this.rate(c,'global-create:'+kind,2000,86400);
  const table=kind==='player'?'df_players':'df_shops';
  const r=await c.query('SELECT count(*)::int AS n FROM '+table);
  if(r.rows[0].n>=10000)fail(429,'quota','Workspace capacity reached');
 }
 private async getShop(c:PoolClient,shopId:string,lock=false):Promise<Shop>{
  if(shopId==='demo')return {...demoShop};
  const r=await c.query('SELECT * FROM df_shops WHERE id=$1 AND expires_at>now()'+(lock?' FOR NO KEY UPDATE':''),[shopId]);
  if(!r.rows[0])fail(404,'not_found','Shop not found');
  return shopView(r.rows[0]);
 }
 async execute(action:string,body:unknown,token='',query:Record<string,string>={},meta:Meta={ip:'local'}):Promise<any>{
  if(action==='health'){
   const r=await this.pool.query("SELECT 1 AS connected, has_schema_privilege(current_user,'public','CREATE') AS can_create");
   return {ok:true,database:r.rows[0]?.connected===1,runtimeRestricted:r.rows[0]?.can_create===false};
  }
  if(action==='cleanup'){
   const secret=process.env.CRON_SECRET;
   if(!secret || Buffer.byteLength(token)!==Buffer.byteLength(secret) || !timingSafeEqual(Buffer.from(token),Buffer.from(secret)))fail(403,'forbidden','Cleanup authorization required');
   return this.purge();
  }
  return transaction(this.pool,async c=>{
   switch(action){
    case 'player.create':{
     parse(z.object({}).strict(),body);
     await this.creationLimit(c,meta,'player');
     const access:Access={id:randomUUID(),token:freshKey('player')};
     const data=PlayerDataSchema.parse({collection:starterCollection,decks:starterDecks});
     const r=await c.query('INSERT INTO df_players(id,token_hash,data,expires_at) VALUES($1,$2,$3,$4) RETURNING *',[access.id,hash(access.token),data,stamp(90)]);
     return {access,player:playerView(r.rows[0])};
    }
    case 'player.get':{
     const rid=parse(id,query.id);return {player:playerView(await this.auth(c,token,'player',rid))};
    }
    case 'player.save':{
     const input=parse(z.object({id,revision:z.number().int().min(1),data:PlayerDataSchema}).strict(),body);
     checkCards(Object.keys(input.data.collection));
     if(Object.keys(input.data.collection).length>cards.length)fail(413,'quota','Collection is too large');
     for(const deck of input.data.decks)checkCards(deck.lines.map(l=>l.cardId));
     await this.auth(c,token,'player',input.id,true);
     const r=await c.query("UPDATE df_players SET data=$1,revision=revision+1,expires_at=now()+interval '90 days' WHERE id=$2 AND revision=$3 RETURNING *",[input.data,input.id,input.revision]);
     if(!r.rows[0])fail(409,'stale_revision','This collection changed. Reload before saving');
     return {player:playerView(r.rows[0])};
    }
    case 'player.rotate':
    case 'shop.rotate':{
     const input=parse(identity,body),role=action==='player.rotate'?'player':'merchant';
     const row=await this.auth(c,token,role,input.id,true),next=freshKey(role);
     await c.query('UPDATE '+(role==='player'?'df_players':'df_shops')+' SET token_hash=$1 WHERE id=$2',[hash(next),row.id]);
     await this.renew(c,row,role);
     return {access:{id:row.id,token:next}};
    }
    case 'shop.create':{
     const input=parse(z.object({name:z.string().trim().min(1).max(80).optional(),sandbox:z.boolean().optional()}).strict(),body);
     await this.creationLimit(c,meta,'merchant');
     const access:Access={id:randomUUID(),token:freshKey('merchant')};
     const sandbox=input.sandbox!==false;
     const data={name:input.name||'My card shop',accent:'#d4f478',domain:null,checkoutMode:'pull',sandbox,inventory:starterInventory};
     const r=await c.query('INSERT INTO df_shops(id,token_hash,data,expires_at) VALUES($1,$2,$3,$4) RETURNING *',[access.id,hash(access.token),data,stamp(sandbox?7:90)]);
     return {access,shop:shopView(r.rows[0])};
    }
    case 'shop.get':{
     const shopId=query.id==='demo'?'demo':parse(id,query.id);
     return {shop:await this.getShop(c,shopId)};
    }
    case 'shop.save':{
     const input=parse(ShopSaveSchema,body);
     checkCards(input.inventory.map(i=>i.cardId));
     const old=await this.auth(c,token,'merchant',input.id,true),shop=shopView(old);
     if(shop.revision!==input.revision)fail(409,'stale_revision','Inventory changed. Reload before saving');
     if(input.checkoutMode==='shopify' && (shop.sandbox || !input.domain))fail(400,'invalid','Shopify requires a real shop and a valid domain');
     if(input.checkoutMode==='shopify' && input.inventory.some(i=>i.quantity>0 && !i.variantId))fail(400,'invalid','Every stocked Shopify SKU requires a variant ID');
     if(input.checkoutMode!==shop.checkoutMode){
      const open=await c.query("SELECT 1 FROM df_requests WHERE shop_id=$1 AND status IN ('requested','accepted') LIMIT 1",[shop.id]);
      if(open.rows[0])fail(409,'invalid','Finish all open requests before changing checkout mode');
     }
     const pending=await c.query("SELECT quote FROM df_requests WHERE shop_id=$1 AND status='accepted'",[shop.id]);
     const next=new Map(input.inventory.map(i=>[i.sku,i]));
     for(const req of pending.rows)for(const line of (req.quote as Quote).lines){
      const item=next.get(line.sku),prior=shop.inventory.find(i=>i.sku===line.sku);
      if(!item || !prior || item.cardId!==prior.cardId || item.condition!==prior.condition || item.language!==prior.language)fail(409,'invalid','Accepted-request SKUs cannot be deleted or remapped before release or fulfilment');
     }
     const data={...old.data,name:input.name,accent:input.accent,domain:input.domain,checkoutMode:input.checkoutMode,inventory:input.inventory};
     const r=await c.query("UPDATE df_shops SET data=$1,revision=revision+1,updated_at=now(),expires_at=CASE WHEN (data->>'sandbox')::boolean THEN expires_at ELSE now()+interval '90 days' END WHERE id=$2 AND revision=$3 RETURNING *",[data,shop.id,input.revision]);
     if(!r.rows[0])fail(409,'stale_revision','Inventory changed. Reload before saving');
     return {shop:shopView(r.rows[0])};
    }
    case 'quote.create':{
     const input=parse(z.object({shopId:id,wants:z.array(DeckLineSchema).min(1).max(60),options:QuoteOptionsSchema}).strict(),body);
     checkCards(input.wants.map(l=>l.cardId));
     if(input.wants.reduce((n,l)=>n+l.quantity,0)>60)fail(400,'invalid','A shopping list cannot exceed 60 cards');
     const player=await this.auth(c,token,'player',undefined,true);
     const shop=await this.getShop(c,input.shopId);
     const envelope=await this.newQuote(c,player.id,shop,input.wants,input.options);
     await this.renew(c,player,'player');
     return envelope;
    }
    case 'request.create':{
     const input=parse(z.object({quoteId:id,idempotencyKey:z.string().min(8).max(80),displayHandle:z.string().trim().max(40).default('')}).strict(),body);
     const player=await this.auth(c,token,'player');
     const qres=await c.query('SELECT * FROM df_quotes WHERE id=$1 AND player_id=$2 FOR UPDATE',[input.quoteId,player.id]);
     const qr=qres.rows[0];if(!qr)fail(404,'not_found','Quote not found');
     const bodyHash=hash(JSON.stringify({quoteId:input.quoteId,displayHandle:input.displayHandle}));
     const shop=await this.getShop(c,qr.shop_id,true);
     const existing=await c.query('SELECT * FROM df_requests WHERE player_id=$1 AND shop_id=$2 AND idem_key=$3',[player.id,qr.shop_id,input.idempotencyKey]);
     if(existing.rows[0]){
      if(existing.rows[0].body_hash!==bodyHash)fail(422,'idempotency_mismatch','This idempotency key was used for a different request');
      return {request:requestView(existing.rows[0])};
     }
     if(new Date(qr.expires_at).getTime()<=Date.now())fail(410,'expired','This quote expired. Refresh the shopping plan');
     if(qr.used)fail(422,'invalid','This quote has already been used');
     if(shop.checkoutMode!=='pull')fail(400,'invalid','This shop uses Shopify checkout instead of pull requests');
     const current=priceWants(qr.input.wants,shop.inventory,qr.input.options,cards);
     if(quoteFingerprint(current)!==quoteFingerprint(qr.quote)){
      const fresh=await this.newQuote(c,player.id,shop,qr.input.wants,qr.input.options);
      await c.query('UPDATE df_quotes SET used=true WHERE id=$1',[qr.id]);
      throw new HttpError(409,'stale_quote','Prices or stock changed. Review the refreshed quote',{...fresh,diff:quoteDiff(qr.quote,current)},true);
     }
     if(current.availableCount===0)fail(400,'invalid','No available cards to request');
     const counts=await c.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE player_id=$2)::int AS own FROM df_requests WHERE shop_id=$1 AND status IN ('requested','accepted')",[shop.id,player.id]);
     if(counts.rows[0].total>=200 || counts.rows[0].own>=3)fail(429,'quota','There are too many open requests');
     await this.rate(c,'requests:'+player.id,30);
     const pickup=await this.pickupCode(c,shop.id);
     const r=await c.query("INSERT INTO df_requests(id,player_id,shop_id,quote_id,idem_key,body_hash,status,pickup_code,display_handle,quote) VALUES($1,$2,$3,$4,$5,$6,'requested',$7,$8,$9) RETURNING *",[randomUUID(),player.id,shop.id,qr.id,input.idempotencyKey,bodyHash,pickup,input.displayHandle,current]);
     await c.query('UPDATE df_quotes SET used=true WHERE id=$1',[qr.id]);
     await this.renew(c,player,'player');
     return {request:requestView(r.rows[0])};
    }
    case 'request.list':{
     if(token.startsWith('dfm_')){
      const merchant=await this.auth(c,token,'merchant',query.shopId||undefined);
      const r=await c.query('SELECT * FROM df_requests WHERE shop_id=$1 ORDER BY created_at DESC LIMIT 200',[merchant.id]);
      return {requests:r.rows.map(requestView)};
     }
     const player=await this.auth(c,token,'player');
     const r=await c.query('SELECT r.* FROM df_requests r JOIN df_shops s ON s.id=r.shop_id AND s.expires_at>now() WHERE r.player_id=$1 ORDER BY r.created_at DESC LIMIT 200',[player.id]);
     return {requests:r.rows.map(requestView)};
    }
    case 'request.transition':{
     const input=parse(z.object({id,status:z.enum(REQUEST_STATUSES)}).strict(),body);
     const actor=token.startsWith('dfm_')?'merchant':'player';
     const owner=await this.auth(c,token,actor);
     const r=await c.query('SELECT * FROM df_requests WHERE id=$1 FOR UPDATE',[input.id]);
     const row=r.rows[0];
     if(!row || (actor==='merchant'?row.shop_id:row.player_id)!==owner.id)fail(404,'not_found','Request not found');
     const allowed=TRANSITIONS.some(t=>t.from===row.status && t.to===input.status && t.actor===actor);
     if(!allowed)fail(409,'invalid','This request cannot make that transition');
     const shop=await this.getShop(c,row.shop_id,true);
     let changedShop:Shop|undefined;
     const deduct=row.status==='requested' && input.status==='accepted';
     const restore=row.status==='accepted' && input.status==='released';
     if(deduct){
      const active=await c.query('SELECT id FROM df_players WHERE id=$1 AND expires_at>now() FOR KEY SHARE',[row.player_id]);
      if(!active.rows[0])fail(409,'expired','The player workspace expired. Reject this request instead');
     }
     if(deduct || restore){
      const inventory=shop.inventory.map(i=>({...i}));
      if(deduct)for(const line of (row.quote as Quote).lines){
       const current=inventory.find(i=>i.sku===line.sku);
       if(!current || current.cardId!==line.cardId || current.condition!==line.condition || current.language!=='EN')fail(409,'insufficient_stock','A quoted SKU was remapped; reject this request and obtain a new quote');
      }
      const amounts=new Map<string,number>();
      for(const l of (row.quote as Quote).lines)amounts.set(l.sku,(amounts.get(l.sku)||0)+l.quantity);
      for(const [sku,quantity]of amounts){
       const item=inventory.find(i=>i.sku===sku);
       if(!item || (deduct && item.quantity<quantity))fail(409,'insufficient_stock','Some quoted cards are no longer in stock');
       item.quantity+=deduct?-quantity:quantity;
       if(item.quantity>9999)fail(409,'invalid','Release would exceed the inventory quantity limit');
      }
      const updated=await c.query('UPDATE df_shops SET data=jsonb_set(data,\'{inventory}\',$1::jsonb),revision=revision+1,updated_at=now() WHERE id=$2 RETURNING *',[JSON.stringify(inventory),shop.id]);
      changedShop=shopView(updated.rows[0]);
     }
     const changed=await c.query('UPDATE df_requests SET status=$1 WHERE id=$2 RETURNING *',[input.status,row.id]);
     await this.renew(c,owner,actor);
     return {request:requestView(changed.rows[0]),...(changedShop?{shop:changedShop}:{})};
    }
    default:fail(404,'not_found','Unknown action');
   }
  });
 }
 private async newQuote(c:PoolClient,playerId:string,shop:Shop,wants:DeckLine[],options:QuoteOptions):Promise<QuoteEnvelope>{
  await this.rate(c,'quote:'+playerId,120);
  await this.rate(c,'global-quotes',10000,86400);
  const quote=priceWants(wants,shop.inventory,options,cards),quoteId=randomUUID(),expiresAt=new Date(Date.now()+15*60000).toISOString();
  const checkoutUrl=shop.checkoutMode==='shopify'?shopifyCartUrl(shop,quote):null;
  if(shop.checkoutMode==='shopify' && !checkoutUrl)fail(400,'invalid','This Shopify plan contains an unmapped variant');
  await c.query('INSERT INTO df_quotes(id,player_id,shop_id,input,quote,expires_at) VALUES($1,$2,$3,$4,$5,$6)',[quoteId,playerId,shop.id,{wants,options},quote,expiresAt]);
  return {quoteId,quote,expiresAt,...(checkoutUrl?{checkoutUrl}:{})};
 }
 private async pickupCode(c:PoolClient,shopId:string):Promise<string>{
  const alphabet='23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  for(let i=0;i<8;i++){
   const bytes=randomBytes(6);let code='';for(const b of bytes)code+=alphabet[b%alphabet.length];
   const found=await c.query('SELECT 1 FROM df_requests WHERE shop_id=$1 AND pickup_code=$2',[shopId,code]);
   if(!found.rows[0])return code;
  }
  fail(503,'unavailable','Unable to allocate a pickup code');
 }
 async purge():Promise<{deleted:number}>{
  return transaction(this.pool,async c=>{
   // Expired shops have no live stock ledger. Delete them first so their requests
   // cannot retain player tombstones unnecessarily.
   const shops=await c.query('DELETE FROM df_shops WHERE expires_at<now()');
   // Serialize expiry cancellation against accept using the same request row.
   // If accept won, UPDATE rechecks status and skips it; the following statement
   // then sees accepted and retains the player's tombstone.
   await c.query(`UPDATE df_requests r SET status='cancelled' FROM df_players p
    WHERE r.player_id=p.id AND p.expires_at<now() AND r.status='requested'`);
   // An accepted request still owns deducted stock in a live shop. Preserve its
   // expired player's FK tombstone until the merchant fulfils or releases it.
   // Private holdings are erased immediately; expired credentials stay unusable.
   await c.query(`UPDATE df_players p SET data='{"collection":{},"decks":[]}'::jsonb,token_hash='expired:'||p.id,revision=revision+1
    WHERE expires_at<now() AND (data<>'{"collection":{},"decks":[]}'::jsonb OR token_hash NOT LIKE 'expired:%')
    AND EXISTS(SELECT 1 FROM df_requests r WHERE r.player_id=p.id AND r.status='accepted')`);
   const players=await c.query(`DELETE FROM df_players p WHERE expires_at<now()
    AND NOT EXISTS(SELECT 1 FROM df_requests r WHERE r.player_id=p.id AND r.status='accepted')`);
   const quotes=await c.query('DELETE FROM df_quotes q WHERE expires_at<now() AND NOT EXISTS(SELECT 1 FROM df_requests r WHERE r.quote_id=q.id)');
   const rates=await c.query('DELETE FROM df_rates WHERE expires_at<now()');
   return {deleted:(quotes.rowCount||0)+(players.rowCount||0)+(shops.rowCount||0)+(rates.rowCount||0)};
  });
 }
}
