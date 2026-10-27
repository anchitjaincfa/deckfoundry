import {beforeAll,beforeEach,afterAll,afterEach,describe,it,expect,vi} from 'vitest';
import {Pool} from 'pg';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {createHandler} from '../server/router';
import {migrate} from '../scripts/migrate';
import {Service} from '../server/service';
import {HttpError} from '../server/errors';
import {cards} from '../src/lib/seed';
import {DEFAULT_OPTIONS,type Shop,type Access,type QuoteEnvelope} from '../src/lib/types';

const connectionString=process.env.DATABASE_URL||process.env.MIGRATION_DATABASE_URL;
describe.skipIf(!connectionString)('PostgreSQL service integrity',()=>{
 const pool=new Pool({connectionString,max:1}),pool2=new Pool({connectionString,max:1});
 const service=new Service(pool),other=new Service(pool2);
 let player:Access,merchant:Access,shop:Shop;
 const saveBody=(s:Shop)=>({id:s.id,revision:s.revision,name:s.name,accent:s.accent,domain:s.domain,checkoutMode:s.checkoutMode,inventory:s.inventory});
 async function quote(access=player):Promise<QuoteEnvelope>{return service.execute('quote.create',{shopId:shop.id,wants:[{cardId:cards[0].id,quantity:1}],options:DEFAULT_OPTIONS},access.token)}
 async function request(access=player,key=randomUUID()){
  const q=await quote(access);
  return (await service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:key,displayHandle:'Tester'},access.token)).request;
 }
 beforeAll(async()=>{await migrate(connectionString)},30000);
 beforeEach(async()=>{
  const current=Date.now();vi.spyOn(Date,'now').mockReturnValue(current);
  await pool.query('TRUNCATE df_requests,df_quotes,df_shops,df_players,df_rates CASCADE');
  player=(await service.execute('player.create',{})).access;
  const m=await service.execute('shop.create',{name:'Integrity test'});
  merchant=m.access;shop=m.shop;
  shop=(await service.execute('shop.save',{...saveBody(shop),inventory:[{sku:'last-copy',cardId:cards[0].id,quantity:1,priceCents:100,condition:'NM',language:'EN'}]},merchant.token)).shop;
 });
 afterEach(()=>vi.restoreAllMocks());
 afterAll(async()=>{await pool.end();await pool2.end()});
 it('separates player workspaces and merchant roles; rotates and revokes keys',async()=>{
  const b=(await service.execute('player.create',{})).access;
  await expect(service.execute('player.get',undefined,player.token,{id:b.id})).rejects.toMatchObject({status:404});
  await expect(service.execute('shop.save',saveBody(shop),player.token)).rejects.toMatchObject({status:403});
  const rotated=await service.execute('player.rotate',{id:player.id},player.token);
  await expect(service.execute('player.get',undefined,player.token,{id:player.id})).rejects.toMatchObject({status:404});
  expect((await service.execute('player.get',undefined,rotated.access.token,{id:player.id})).player.id).toBe(player.id);
 });
 it('two concurrent accepts for the final copy yield exactly one deduction',async()=>{
  const b=(await service.execute('player.create',{})).access;
  const aRequest=await request(),bRequest=await request(b);
  const results=await Promise.allSettled([
   service.execute('request.transition',{id:aRequest.id,status:'accepted'},merchant.token),
   other.execute('request.transition',{id:bRequest.id,status:'accepted'},merchant.token)
  ]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  const rejected=results.find(r=>r.status==='rejected') as PromiseRejectedResult;
  expect(rejected.reason).toMatchObject({status:409,code:'insufficient_stock'});
  const actual=(await service.execute('shop.get',undefined,'',{id:shop.id})).shop;
  expect(actual.inventory[0].quantity).toBe(0);
  const rows=await pool.query('SELECT status FROM df_requests ORDER BY status');
  expect(rows.rows.filter(r=>r.status==='accepted')).toHaveLength(1);
  expect(rows.rows.filter(r=>r.status==='requested')).toHaveLength(1);
 });
 it('release restores exactly once and stale editors cannot resurrect sold stock',async()=>{
  const r=await request();
  await service.execute('request.transition',{id:r.id,status:'accepted'},merchant.token);
  await expect(service.execute('shop.save',saveBody(shop),merchant.token)).rejects.toMatchObject({status:409,code:'stale_revision'});
  expect((await service.execute('shop.get',undefined,'',{id:shop.id})).shop.inventory[0].quantity).toBe(0);
  await service.execute('request.transition',{id:r.id,status:'released'},merchant.token);
  await expect(service.execute('request.transition',{id:r.id,status:'released'},merchant.token)).rejects.toMatchObject({status:409});
  expect((await service.execute('shop.get',undefined,'',{id:shop.id})).shop.inventory[0].quantity).toBe(1);
 });
 it('idempotent replay returns the original request and mismatched bodies fail',async()=>{
  const q=await quote(),key=randomUUID();
  const body={quoteId:q.quoteId,idempotencyKey:key,displayHandle:'A'};
  const a=await service.execute('request.create',body,player.token);
  const b=await service.execute('request.create',body,player.token);
  expect(a.request.id).toBe(b.request.id);
  await expect(service.execute('request.create',{...body,displayHandle:'B'},player.token)).rejects.toMatchObject({status:422,code:'idempotency_mismatch'});
  expect((await pool.query('SELECT count(*)::int AS n FROM df_requests')).rows[0].n).toBe(1);
 });
 it('persists refreshed quotes on stale prices; requires explicit reconfirmation',async()=>{
  const q=await quote();
  shop=(await service.execute('shop.save',{...saveBody(shop),inventory:shop.inventory.map(i=>({...i,priceCents:250}))},merchant.token)).shop;
  let error:HttpError|undefined;
  try{await service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:randomUUID(),displayHandle:''},player.token)}catch(e){error=e as HttpError}
  expect(error).toMatchObject({status:409,code:'stale_quote'});
  const freshId=error!.extra.quoteId as string;
  expect(freshId).not.toBe(q.quoteId);
  expect((await pool.query('SELECT 1 FROM df_quotes WHERE id=$1',[freshId])).rowCount).toBe(1);
  const confirmed=await service.execute('request.create',{quoteId:freshId,idempotencyKey:randomUUID(),displayHandle:''},player.token);
  expect(confirmed.request.quote.totalCents).toBe(250);
 });
 it('does not reveal ownership or player ids to merchants and enforces actors',async()=>{
  const r=await request();
  const response=await service.execute('request.list',undefined,merchant.token,{shopId:shop.id});
  const serialized=JSON.stringify(response);
  expect(serialized).not.toContain('playerId');
  expect(serialized).not.toContain('collection');
  expect(response.requests[0]).not.toHaveProperty('playerId');
  expect(response.requests[0].quote).not.toHaveProperty('gaps');
  expect(response.requests[0].pickupCode).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
  await expect(service.execute('request.transition',{id:r.id,status:'accepted'},player.token)).rejects.toMatchObject({status:409});
  await service.execute('request.transition',{id:r.id,status:'cancelled'},player.token);
  expect((await service.execute('shop.get',undefined,'',{id:shop.id})).shop.inventory[0].quantity).toBe(1);
 });
 it('locks accepted SKU identity and honours quoted prices after merchant edits',async()=>{
  const r=await request();
  shop=(await service.execute('shop.save',{...saveBody(shop),inventory:shop.inventory.map(i=>({...i,priceCents:999}))},merchant.token)).shop;
  const accepted=await service.execute('request.transition',{id:r.id,status:'accepted'},merchant.token);
  expect(accepted.request.quote.totalCents).toBe(100);
  shop=accepted.shop;
  await expect(service.execute('shop.save',{...saveBody(shop),inventory:[]},merchant.token)).rejects.toMatchObject({status:409});
  await service.execute('request.transition',{id:r.id,status:'fulfilled'},merchant.token);
  await expect(service.execute('request.transition',{id:r.id,status:'released'},merchant.token)).rejects.toMatchObject({status:409});
 });
 it('fails closed for expired capabilities and protects the immutable seed',async()=>{
  await pool.query("UPDATE df_players SET expires_at=now()-interval '1 second' WHERE id=$1",[player.id]);
  await expect(service.execute('player.get',undefined,player.token,{id:player.id})).rejects.toMatchObject({status:404});
  const seed=await service.execute('shop.get',undefined,'',{id:'demo'});
  expect(seed.shop.id).toBe('demo');
  await expect(service.execute('shop.save',{...saveBody(seed.shop)},merchant.token)).rejects.toMatchObject({status:404});
 });
 it('checks quote ownership, quantities, unknown ids and sandbox Shopify restrictions',async()=>{
  const q=await quote(),b=(await service.execute('player.create',{})).access;
  await expect(service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:randomUUID(),displayHandle:''},b.token)).rejects.toMatchObject({status:404});
  await expect(service.execute('quote.create',{shopId:shop.id,wants:[{cardId:'unknown',quantity:1}],options:DEFAULT_OPTIONS},player.token)).rejects.toMatchObject({status:400});
  await expect(service.execute('quote.create',{shopId:shop.id,wants:[{cardId:cards[0].id,quantity:61}],options:DEFAULT_OPTIONS},player.token)).rejects.toMatchObject({status:400});
  await expect(service.execute('shop.save',{...saveBody(shop),checkoutMode:'shopify',domain:'example.myshopify.com'},merchant.token)).rejects.toMatchObject({status:400});
 });
 it('enforces queue and durable creation rate limits',async()=>{
  await request();await request();await request();
  await expect(request()).rejects.toMatchObject({status:429});
  for(let n=0;n<19;n++)await service.execute('player.create',{});
  await expect(service.execute('player.create',{})).rejects.toMatchObject({status:429});
 });
 it('rejects accept-time SKU remapping instead of deducting the wrong card',async()=>{
  const r=await request();
  shop=(await service.execute('shop.save',{...saveBody(shop),inventory:shop.inventory.map(i=>({...i,cardId:cards[1].id}))},merchant.token)).shop;
  await expect(service.execute('request.transition',{id:r.id,status:'accepted'},merchant.token)).rejects.toMatchObject({status:409,code:'insufficient_stock'});
  expect((await service.execute('shop.get',undefined,'',{id:shop.id})).shop.inventory[0].quantity).toBe(1);
  expect((await pool.query('SELECT status FROM df_requests WHERE id=$1',[r.id])).rows[0].status).toBe('requested');
 });
 it('serializes concurrent idempotency keys across different quote rows',async()=>{
  const a=await quote(),b=await quote(),key=randomUUID();
  const results=await Promise.allSettled([
   service.execute('request.create',{quoteId:a.quoteId,idempotencyKey:key,displayHandle:''},player.token),
   other.execute('request.create',{quoteId:b.quoteId,idempotencyKey:key,displayHandle:''},player.token)
  ]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect((results.find(r=>r.status==='rejected') as PromiseRejectedResult).reason).toMatchObject({status:422,code:'idempotency_mismatch'});
 });
 it('stale quote refreshes obey the same durable quote quota',async()=>{
  const q=await quote();
  shop=(await service.execute('shop.save',{...saveBody(shop),inventory:shop.inventory.map(i=>({...i,priceCents:999}))},merchant.token)).shop;
  await pool.query('UPDATE df_rates SET count=120 WHERE bucket LIKE $1',['quote:'+player.id+':%']);
  await expect(service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:randomUUID(),displayHandle:''},player.token)).rejects.toMatchObject({status:429});
  expect((await pool.query('SELECT count(*)::int AS n FROM df_quotes')).rows[0].n).toBe(1);
 });
 it('avoids FK/rate deadlocks between fresh quotes and stale request refreshes',async()=>{
  const q=await quote();
  shop=(await service.execute('shop.save',{...saveBody(shop),inventory:shop.inventory.map(i=>({...i,priceCents:111}))},merchant.token)).shop;
  const b=(await service.execute('player.create',{})).access;
  const results=await Promise.allSettled([
   service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:randomUUID(),displayHandle:''},player.token),
   other.execute('quote.create',{shopId:shop.id,wants:[{cardId:cards[0].id,quantity:1}],options:DEFAULT_OPTIONS},b.token)
  ]);
  expect(results[0].status).toBe('rejected');
  expect((results[0] as PromiseRejectedResult).reason).toMatchObject({status:409,code:'stale_quote'});
  expect(results[1].status).toBe('fulfilled');
  const renewed=(results[0] as PromiseRejectedResult).reason.extra as QuoteEnvelope;
  shop=(await service.execute('shop.save',{...saveBody(shop),inventory:shop.inventory.map(i=>({...i,priceCents:122}))},merchant.token)).shop;
  const same=await Promise.allSettled([
   service.execute('quote.create',{shopId:shop.id,wants:[{cardId:cards[0].id,quantity:1}],options:DEFAULT_OPTIONS},player.token),
   other.execute('request.create',{quoteId:renewed.quoteId,idempotencyKey:randomUUID(),displayHandle:''},player.token)
  ]);
  expect(same[0].status).toBe('fulfilled');
  expect(same[1].status).toBe('rejected');
  expect((same[1] as PromiseRejectedResult).reason).toMatchObject({status:409,code:'stale_quote'});
 },15000);
 it('permits mapped Shopify only for real shops and keeps pull requests exclusive',async()=>{
  const real=await service.execute('shop.create',{sandbox:false,name:'Real test store'});
  const saved=await service.execute('shop.save',{...saveBody(real.shop),domain:'fixture.myshopify.com',checkoutMode:'shopify',inventory:[{sku:'mapped',cardId:cards[0].id,quantity:2,priceCents:100,condition:'NM',language:'EN',variantId:'123456'}]},real.access.token);
  const q=await service.execute('quote.create',{shopId:saved.shop.id,wants:[{cardId:cards[0].id,quantity:1}],options:DEFAULT_OPTIONS},player.token);
  expect(q.checkoutUrl).toContain('https://fixture.myshopify.com/cart/');
  await expect(service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:randomUUID(),displayHandle:''},player.token)).rejects.toMatchObject({status:400});
 });
 it('router rejects bad methods, content types, oversized bodies and invalid JSON',async()=>{
  const server=createServer(createHandler(service));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  try{
   expect((await fetch(origin+'/?action=health',{method:'POST'})).status).toBe(405);
   expect((await fetch(origin+'/?action=player.create',{method:'POST',body:'{}'})).status).toBe(415);
   expect((await fetch(origin+'/?action=player.create',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'})).status).toBe(400);
   expect((await fetch(origin+'/?action=player.create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({large:'x'.repeat(201*1024)})})).status).toBe(413);
   expect((await fetch(origin+'/?action=unknown')).status).toBe(404);
  }finally{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()))}
 });
 it('accepts an unchanged quote after PostgreSQL JSONB key-order normalization',async()=>{
  const q=await quote();
  const persisted=(await pool.query('SELECT quote FROM df_quotes WHERE id=$1',[q.quoteId])).rows[0].quote;
  expect(persisted).toEqual(q.quote);
  const result=await service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:randomUUID(),displayHandle:''},player.token);
  expect(result.request.quote.totalCents).toBe(q.quote.totalCents);
 });
 it('expires pending requests before deleting player rows and rejects expired-player accepts',async()=>{
  const r=await request();
  await pool.query("UPDATE df_players SET expires_at=now()-interval '1 second' WHERE id=$1",[player.id]);
  await expect(service.execute('request.transition',{id:r.id,status:'accepted'},merchant.token)).rejects.toMatchObject({status:409,code:'expired'});
  await service.purge();
  expect((await pool.query('SELECT 1 FROM df_players WHERE id=$1',[player.id])).rowCount).toBe(0);
  expect((await service.execute('shop.get',undefined,'',{id:shop.id})).shop.inventory[0].quantity).toBe(1);
 });
 it('retains accepted stock obligations after player expiry, without retaining private holdings',async()=>{
  const r=await request();
  await service.execute('request.transition',{id:r.id,status:'accepted'},merchant.token);
  await pool.query("UPDATE df_players SET expires_at=now()-interval '1 second' WHERE id=$1",[player.id]);
  await service.purge();
  await expect(service.execute('player.get',undefined,player.token,{id:player.id})).rejects.toMatchObject({status:404});
  const tombstone=(await pool.query('SELECT data FROM df_players WHERE id=$1',[player.id])).rows[0];
  expect(tombstone.data).toEqual({collection:{},decks:[]});
  expect((await service.execute('request.list',undefined,merchant.token,{shopId:shop.id})).requests[0].id).toBe(r.id);
  expect((await service.execute('shop.get',undefined,'',{id:shop.id})).shop.inventory[0].quantity).toBe(0);
  await service.execute('request.transition',{id:r.id,status:'released'},merchant.token);
  expect((await service.execute('shop.get',undefined,'',{id:shop.id})).shop.inventory[0].quantity).toBe(1);
  await service.purge();
  expect((await pool.query('SELECT 1 FROM df_players WHERE id=$1',[player.id])).rowCount).toBe(0);
 });
 it('expires quotes and purges expired resources without partial writes',async()=>{
  const q=await quote();
  await pool.query("UPDATE df_quotes SET expires_at=now()-interval '1 second' WHERE id=$1",[q.quoteId]);
  await expect(service.execute('request.create',{quoteId:q.quoteId,idempotencyKey:randomUUID(),displayHandle:''},player.token)).rejects.toMatchObject({status:410});
  await pool.query("UPDATE df_shops SET expires_at=now()-interval '1 second' WHERE id=$1",[shop.id]);
  await expect(service.execute('shop.get',undefined,'',{id:shop.id})).rejects.toMatchObject({status:404});
  const purged=await service.purge();expect(purged.deleted).toBeGreaterThan(0);
  expect((await pool.query('SELECT count(*)::int AS n FROM df_quotes')).rows[0].n).toBe(0);
 });
});
