import { CONDITION_RANK, DeckLineSchema, InventoryItemSchema, QuoteOptionsSchema } from './types.js';
import type {Card,Collection,DeckLine,Diagnostic,Gap,InventoryItem,Quote,QuoteLine,QuoteOptions,Shop,Strip} from './types.js';

const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const numberKey=(s:string)=>/^\d+$/.test(s)?String(Number(s)):s.toUpperCase();
const ALIASES:Readonly<Record<string,string>>={SVI:'SVI',SV01:'SVI',PAL:'PAL',SV02:'PAL',OBF:'OBF',SV03:'OBF',PAR:'PAR',SV04:'PAR',TEF:'TEF',SV05:'TEF',TWM:'TWM',SV06:'TWM',SVE:'SVE'};
const TOTALS:Readonly<Record<string,string>>={SVI:'198',PAL:'193',OBF:'197',PAR:'182',TEF:'162',TWM:'167',SVE:'24'};
const ENERGY_SYMBOL:Readonly<Record<string,string>>={G:'grass',R:'fire',W:'water',L:'lightning',P:'psychic',F:'fighting',D:'darkness',M:'metal'};
const error=(code:string,message:string,extra:Partial<Diagnostic>={}):Diagnostic=>({code,message,...extra});
function catalogMap(catalog:Card[]):Map<string,Card>{return new Map(catalog.map(c=>[c.id,c]));}
function aggregate(lines:DeckLine[],catalog:Card[]):DeckLine[]{
 const known=catalogMap(catalog),merged=new Map<string,number>();
 for(const raw of lines){
  const parsed=DeckLineSchema.safeParse(raw);
  if(!parsed.success||!known.has(raw.cardId))throw new Error('Invalid card demand');
  merged.set(raw.cardId,(merged.get(raw.cardId)||0)+raw.quantity);
 }
 return [...merged].map(([cardId,quantity])=>({cardId,quantity}));
}
function equivalent(a:Card,b:Card,allow:boolean):boolean{
 return a.id===b.id||!!(allow&&a.basicEnergy&&b.basicEnergy&&a.equivKey&&a.equivKey===b.equivKey);
}

/** Construction checks only; tournament format legality is deliberately not inferred. */
export function validateDeck(lines:DeckLine[],catalog:Card[]):Diagnostic[]{
 const byId=catalogMap(catalog),errors:Diagnostic[]=[],counts=new Map<string,number>();
 let total=0,basic=0,ace=0,radiant=0;
 for(const [index,line] of lines.entries()){
  if(!DeckLineSchema.safeParse(line).success){errors.push(error('quantity','Card quantities must be whole numbers from 1 to 60.',{line:index+1}));continue;}
  total+=line.quantity;
  const card=byId.get(line.cardId);
  if(!card){errors.push(error('unknown_card','Card is outside the catalog snapshot.',{line:index+1,raw:line.cardId}));continue;}
  if(card.basic&&card.category==='Pokemon')basic+=line.quantity;
  if(card.aceSpec)ace+=line.quantity;
  if(card.radiant)radiant+=line.quantity;
  if(!card.basicEnergy)counts.set(card.copyKey,(counts.get(card.copyKey)||0)+line.quantity);
 }
 if(total!==60)errors.push(error('deck_size','A deck must contain exactly 60 cards; this deck has '+total+'.'));
 for(const [key,count] of counts)if(count>4)errors.push(error('copy_limit','At most 4 copies of '+key+' are allowed; found '+count+'.'));
 if(!basic)errors.push(error('basic_required','Include at least one Basic Pokémon.'));
 if(ace>1)errors.push(error('ace_spec_limit','At most one ACE SPEC card is allowed in a deck.'));
 if(radiant>1)errors.push(error('radiant_limit','At most one Radiant Pokémon is allowed in a deck.'));
 return errors;
}
function energyNameMatches(raw:string,card:Card):boolean{
 if(!card.basicEnergy)return false;
 const n=normalize(raw).replace(/^basic\s+/,'');
 if(n===normalize(card.name))return true;
 const symbol=n.match(/^\{([a-z])\}\s+energy$/);
 return !!(symbol&&ENERGY_SYMBOL[symbol[1].toUpperCase()]===normalize(card.name).replace(/\s+energy$/,''));
}
export function parseDeck(text:string,catalog:Card[]):{lines:DeckLine[];errors:Diagnostic[];warnings:Diagnostic[]}{
 const errors:Diagnostic[]=[],warnings:Diagnostic[]=[],merged=new Map<string,number>(),byId=catalogMap(catalog);
 if(text.length>100000)return {lines:[],errors:[error('input_size','Deck text exceeds 100 KB.')],warnings};
 for(const [idx,raw] of text.replace(/\r\n?/g,'\n').split('\n').entries()){
  const line=raw.trim().normalize('NFC').replace(/\s+/g,' '),loc={line:idx+1,raw};
  if(line.length>240){errors.push(error('unresolved_line','Deck line exceeds 240 characters.',loc));continue;}
  if(!line||line.startsWith('#')||/^(?:\*+|\*{3,}.*(?:deck list|decklist).*\*{3,})$/i.test(line)||/^(?:pok[eé]mon|trainer(?: cards)?|energy(?: cards)?)\s*[:\-]\s*\d+/i.test(line)||/^total(?: cards)?\s*[:\-]?\s*\d+/i.test(line))continue;
  const short=line.match(/^(\d+)\s+([a-z0-9]+-[a-z0-9]+)$/i);
  const full=line.match(/^(\d+)\s+(.+?)\s+([a-z0-9-]+)\s+([a-z0-9]+)$/i);
  let quantity:number,card:Card|undefined;
  if(short){quantity=Number(short[1]);card=byId.get(short[2].toLowerCase());}
  else if(full){
   quantity=Number(full[1]);
   const code=ALIASES[full[3].toUpperCase()];
   if(!code){errors.push(error('unknown_set','Unknown set code '+full[3]+'. Use a printing in this snapshot.',loc));continue;}
   card=catalog.find(c=>c.setCode===code&&numberKey(c.number)===numberKey(full[4]));
   if(card&&normalize(full[2])!==normalize(card.name)&&!energyNameMatches(full[2],card)){
    errors.push(error('name_mismatch','Name does not match '+card.name+' '+code+' '+card.number+'.',loc));continue;
   }
  }else{errors.push(error('unresolved_line','Use quantity, card name, set code and collector number (for example: 4 Dreepy TWM 128).',loc));continue;}
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>60){errors.push(error('quantity','Quantity must be a whole number from 1 to 60.',loc));continue;}
  if(!card){errors.push(error('unknown_card','Printing is outside this catalog snapshot. Resolve it before requesting cards.',loc));continue;}
  if(merged.has(card.id))warnings.push(error('duplicate_line','Duplicate printing merged with its earlier line.',loc));
  merged.set(card.id,(merged.get(card.id)||0)+quantity);
 }
 const lines=[...merged].map(([cardId,quantity])=>({cardId,quantity}));
 for(const line of lines)if(line.quantity>60)errors.push(error('quantity','Merged quantity exceeds 60 for '+line.cardId+'.',{raw:line.cardId}));
 return {lines,errors,warnings};
}
export function exportDeck(lines:DeckLine[],catalog:Card[]):string{
 const byId=catalogMap(catalog);
 return aggregate(lines,catalog).map(l=>{const c=byId.get(l.cardId)!;return l.quantity+' '+c.name+' '+c.setCode+' '+numberKey(c.number);}).join('\n')+'\n';
}
export function computeGap(lines:DeckLine[],collection:Collection,options:QuoteOptions,catalog:Card[]):Gap{
 QuoteOptionsSchema.parse(options);
 const wants=aggregate(lines,catalog),byId=catalogMap(catalog),remaining=new Map<string,number>();
 for(const [id,n] of Object.entries(collection)){
  if(!Number.isSafeInteger(n)||n<0||n>999||!byId.has(id))throw new Error('Invalid collection entry');
  remaining.set(id,n);
 }
 const result=wants.map(l=>({cardId:l.cardId,required:l.quantity,owned:0,missing:l.quantity}));
 // Spend exact owned printings first, so alternate Energy never steals an exact match.
 for(const l of result){
  l.owned=Math.min(l.required,remaining.get(l.cardId)||0);l.missing-=l.owned;
  remaining.set(l.cardId,(remaining.get(l.cardId)||0)-l.owned);
 }
 if(options.allowBasicEnergyEquivalents)for(const l of result){
  if(!l.missing)continue;
  const target=byId.get(l.cardId)!;
  for(const id of [...remaining.keys()].sort(compare)){
   const card=byId.get(id)!;
   if(id===l.cardId||!equivalent(target,card,true))continue;
   const n=Math.min(l.missing,remaining.get(id)||0);l.owned+=n;l.missing-=n;remaining.set(id,(remaining.get(id)||0)-n);
   if(!l.missing)break;
  }
 }
 const requiredCount=result.reduce((s,l)=>s+l.required,0),ownedCount=result.reduce((s,l)=>s+l.owned,0);
 return {lines:result,requiredCount,ownedCount,missingCount:requiredCount-ownedCount};
}
export function priceWants(wants:DeckLine[],inventory:InventoryItem[],options:QuoteOptions,catalog:Card[]):Quote{
 QuoteOptionsSchema.parse(options);
 const demand=aggregate(wants,catalog),byId=catalogMap(catalog),seen=new Set<string>();
 for(const item of inventory){
  InventoryItemSchema.parse(item);
  if(seen.has(item.sku))throw new Error('Duplicate SKU');
  if(!byId.has(item.cardId))throw new Error('Unknown stock printing');
  seen.add(item.sku);
 }
 const need=new Map(demand.map(l=>[l.cardId,l.quantity])),stock=new Map(inventory.map(i=>[i.sku,i.quantity]));
 const edges:Array<{item:InventoryItem;requestedCardId:string}>=[];
 for(const l of demand)for(const item of inventory){
  if(item.language==='EN'&&CONDITION_RANK[item.condition]<=CONDITION_RANK[options.minCondition]&&equivalent(byId.get(l.cardId)!,byId.get(item.cardId)!,options.allowBasicEnergyEquivalents))edges.push({item,requestedCardId:l.cardId});
 }
 edges.sort((a,b)=>a.item.priceCents-b.item.priceCents||Number(a.item.cardId!==a.requestedCardId)-Number(b.item.cardId!==b.requestedCardId)||compare(a.item.sku,b.item.sku)||compare(a.requestedCardId,b.requestedCardId));
 const stockPlan:QuoteLine[]=[];
 for(const {item,requestedCardId} of edges){
  const n=Math.min(need.get(requestedCardId)||0,stock.get(item.sku)||0);
  if(!n)continue;
  stockPlan.push({sku:item.sku,cardId:item.cardId,requestedCardId,quantity:n,priceCents:item.priceCents,condition:item.condition,...(item.variantId?{variantId:item.variantId}:{})});
  need.set(requestedCardId,(need.get(requestedCardId)||0)-n);stock.set(item.sku,(stock.get(item.sku)||0)-n);
 }
 let budget=options.budgetCents??Number.MAX_SAFE_INTEGER,totalCents=0;
 const lines:QuoteLine[]=[],affordable=new Map<string,number>(),stockAvailable=new Map<string,number>();
 for(const l of stockPlan)stockAvailable.set(l.requestedCardId,(stockAvailable.get(l.requestedCardId)||0)+l.quantity);
 for(const l of stockPlan){
  const n=l.priceCents===0?l.quantity:Math.min(l.quantity,Math.floor(budget/l.priceCents));
  if(n){lines.push({...l,quantity:n});const cost=n*l.priceCents;budget-=cost;totalCents+=cost;affordable.set(l.requestedCardId,(affordable.get(l.requestedCardId)||0)+n);}
  if(n<l.quantity)break; // Later units cost at least as much; cheapest-first stops here.
 }
 const shortfalls=demand.map(l=>({cardId:l.cardId,unavailable:l.quantity-(stockAvailable.get(l.cardId)||0),budgetExcluded:(stockAvailable.get(l.cardId)||0)-(affordable.get(l.cardId)||0)})).filter(l=>l.unavailable||l.budgetExcluded).sort((a,b)=>compare(a.cardId,b.cardId));
 return {lines,totalCents,requestedCount:demand.reduce((s,l)=>s+l.quantity,0),availableCount:lines.reduce((s,l)=>s+l.quantity,0),unavailableCount:shortfalls.reduce((s,l)=>s+l.unavailable,0),budgetExcludedCount:shortfalls.reduce((s,l)=>s+l.budgetExcluded,0),shortfalls};
}
type CsvRow={cells:string[];row:number};
function readCsv(text:string):{rows:CsvRow[];error?:Diagnostic}{
 const rows:CsvRow[]=[],cells:string[]=[];let cell='',quoted=false,afterQuote=false,row=1,start=1;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;afterQuote=true;}}
   else{cell+=c;if(c==='\n')row++;}
  }else if(c==='"'){
   if(cell.length||afterQuote)return {rows,error:error('csv_quotes','Unexpected quote in unquoted field.',{row})};
   quoted=true;
  }else if(c===','||c==='\n'||c==='\r'){
   cells.push(cell);cell='';afterQuote=false;
   if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;rows.push({cells:[...cells],row:start});cells.length=0;row++;start=row;}
  }else{
   if(afterQuote&&c!==' '&&c!=='\t')return {rows,error:error('csv_quotes','Unexpected characters after closing quote.',{row})};
   if(!afterQuote)cell+=c;
  }
 }
 if(quoted)return {rows,error:error('csv_quotes','Unclosed quoted field.',{row:start})};
 if(cell.length||cells.length||afterQuote){cells.push(cell);rows.push({cells:[...cells],row:start});}
 return {rows};
}
export function parseInventoryCsv(text:string,catalog:Card[]):{items:InventoryItem[];errors:Diagnostic[];warnings:Diagnostic[]}{
 const errors:Diagnostic[]=[],warnings:Diagnostic[]=[],items:InventoryItem[]=[];
 if(new TextEncoder().encode(text).length>1000000)return {items,errors:[error('input_size','Inventory CSV exceeds 1 MB.')],warnings};
 const parsed=readCsv(text.replace(/^\uFEFF/,''));
 if(parsed.error)return {items,errors:[parsed.error],warnings};
 const rows=parsed.rows.filter(r=>r.cells.some(s=>s.trim()));
 if(!rows.length)return {items,errors:[error('csv_header','CSV is empty.',{row:1})],warnings};
 const header=rows[0].cells.map(c=>c.trim()),required=['sku','cardId','quantity','priceCents','condition','language'],allowed=[...required,'variantId'];
 if(new Set(header).size!==header.length||required.some(k=>!header.includes(k))||header.some(k=>!allowed.includes(k)))return {items,errors:[error('csv_header','Use sku,cardId,quantity,priceCents,condition,language and optional variantId headers.',{row:rows[0].row})],warnings};
 if(rows.length-1>2000)return {items,errors:[error('csv_limit','At most 2000 inventory rows are allowed.')],warnings};
 const byId=catalogMap(catalog),seen=new Set<string>();
 for(const r of rows.slice(1)){
  if(errors.length>=100){errors.push(error('csv_truncated','Only the first 100 row errors are shown.',{row:r.row}));break;}
  if(r.cells.length!==header.length){errors.push(error('csv_columns','Column count differs from header.',{row:r.row}));continue;}
  const fields=Object.fromEntries(header.map((k,i)=>[k,k==='sku'?r.cells[i]:r.cells[i].trim()]));
  // Invert our spreadsheet-safe prefix, including an escaped literal apostrophe.
  if(/^'(?:[=+\-@\t\r']|\s+[=+\-@])/.test(fields.sku))fields.sku=fields.sku.slice(1);
  if(!fields.sku.trim()){errors.push(error('csv_value','SKU cannot be blank.',{row:r.row}));continue;}
  const raw=JSON.stringify(fields),loc={row:r.row,raw};
  if(!/^\d+$/.test(fields.quantity)||!/^\d+$/.test(fields.priceCents)){errors.push(error('csv_integer','Quantity and priceCents must be non-negative whole numbers, in cents.',loc));continue;}
  const check=InventoryItemSchema.safeParse({...fields,quantity:Number(fields.quantity),priceCents:Number(fields.priceCents),variantId:fields.variantId||undefined});
  if(!check.success){errors.push(error('csv_value',check.error.issues.map(i=>i.message).join('; '),loc));continue;}
  if(!byId.has(check.data.cardId)){errors.push(error('unknown_card','Unknown catalog cardId.',loc));continue;}
  if(seen.has(check.data.sku)){errors.push(error('duplicate_sku','Duplicate SKU; rows are not silently merged.',loc));continue;}
  seen.add(check.data.sku);items.push(check.data);
 }
 if(items.length>2000)errors.push(error('csv_limit','At most 2000 inventory rows are allowed.'));
 if(errors.length)return {items:[],errors,warnings}; // An invalid import can never partially replace stock.
 return {items,errors,warnings};
}
export function exportInventoryCsv(items:InventoryItem[]):string{
 const cell=(value:string)=>{const safe=/^[=+\-@\t\r']|^\s+[=+\-@]/.test(value)?"'"+value:value;return /[",\r\n]/.test(safe)?'"'+safe.replace(/"/g,'""')+'"':safe;};
 const header=['sku','cardId','quantity','priceCents','condition','language','variantId'];
 return [header.join(','),...items.map(i=>[i.sku,i.cardId,String(i.quantity),String(i.priceCents),i.condition,i.language,i.variantId||''].map(cell).join(','))].join('\r\n')+'\r\n';
}
export function parseStrip(text:string):Strip{
 const normalized=text.normalize('NFKC').replace(/[|]/g,'/'),pair=normalized.match(/\b(\d{1,3})\s*\/\s*(\d{1,3})\b/),words=normalized.toUpperCase().match(/\b[A-Z][A-Z0-9]{2,4}\b/g)||[];
 const set=words.find(w=>Object.hasOwn(ALIASES,w));
 const standalone=pair?undefined:normalized.match(/^\s*(\d{1,3})\s*$/);
 return {text,...(pair?{number:numberKey(pair[1]),total:numberKey(pair[2])}:standalone?{number:numberKey(standalone[1])}:{}),...(set?{setCode:ALIASES[set]}:{}),...(normalized.match(/(?:^|\s)([G-L])(?:\s|$)/)?.[1]?{regulation:normalized.match(/(?:^|\s)([G-L])(?:\s|$)/)![1]}:{})};
}
export function rankCandidates(strip:Strip,catalog:Card[]):Array<{card:Card;score:number}>{
 const text=normalize(strip.text),tokens=text.split(/[^a-z0-9]+/).filter(t=>t.length>=3&&!Object.hasOwn(ALIASES,t.toUpperCase()));
 return catalog.map(card=>{
  let score=0;
  if(strip.number){if(numberKey(card.number)===numberKey(strip.number))score+=60;else return {card,score:0};}
  if(strip.setCode){if(card.setCode===strip.setCode)score+=35;else if(strip.number)return {card,score:0};}
  if(strip.total&&TOTALS[card.setCode]===numberKey(strip.total))score+=20;
  if(strip.regulation&&card.regulation===strip.regulation)score+=3;
  const name=normalize(card.name);if(text.includes(name))score+=40;
  else score+=tokens.filter(t=>name.includes(t)).length*8;
  return {card,score};
 }).filter(x=>x.score>=8).sort((a,b)=>b.score-a.score||compare(a.card.id,b.card.id)).slice(0,5);
}
export function formatMoney(cents:number):string{
 if(!Number.isSafeInteger(cents))throw new Error('Price must be integer cents');
 return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
}
export function shopifyCartUrl(shop:Shop,quote:Quote):string|null{
 if(shop.checkoutMode!=='shopify'||shop.sandbox||!shop.domain||!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop.domain)||!quote.lines.length)return null;
 const quantities=new Map<string,number>();
 for(const line of quote.lines){
  if(!line.variantId||!/^[1-9][0-9]{0,19}$/.test(line.variantId)||!Number.isSafeInteger(line.quantity)||line.quantity<1)return null;
  quantities.set(line.variantId,(quantities.get(line.variantId)||0)+line.quantity);
 }
 return 'https://'+shop.domain+'/cart/'+[...quantities].sort(([a],[b])=>compare(a,b)).map(([id,n])=>id+':'+n).join(',');
}
