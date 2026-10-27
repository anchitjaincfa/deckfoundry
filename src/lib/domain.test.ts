import {describe,it,expect} from 'vitest';
import fc from 'fast-check';
import {cards,starterDecks,starterCollection,starterInventory,demoShop} from './seed';
import {DEFAULT_OPTIONS} from './types';
import type {Card,DeckLine,InventoryItem,QuoteOptions} from './types';
import {computeGap,exportDeck,exportInventoryCsv,formatMoney,parseDeck,parseInventoryCsv,parseStrip,priceWants,rankCandidates,shopifyCartUrl,validateDeck} from './domain';

const opts:QuoteOptions={...DEFAULT_OPTIONS,minCondition:'LP'};
const card=(id:string)=>cards.find(c=>c.id===id)!;
const stock=(id:string,n:number,cents:number,sku=id,condition:'NM'|'LP'|'MP'='NM'):InventoryItem=>({sku,cardId:id,quantity:n,priceCents:cents,condition,language:'EN'});
describe('curated data and construction checks',()=>{
 it('every example has 60 cards, Basic Pokémon, and a consistent catalog',()=>{
  expect(new Set(cards.map(c=>c.id)).size).toBe(cards.length);
  for(const deck of starterDecks){expect(deck.lines.reduce((s,l)=>s+l.quantity,0)).toBe(60);expect(validateDeck(deck.lines,cards)).toEqual([]);}
  for(const item of starterInventory)expect(card(item.cardId)).toBeDefined();
  expect(cards.filter(c=>c.equivKey!==null).every(c=>c.basicEnergy)).toBe(true);
 });
 it('the first example has exactly 42 owned and 18 missing',()=>{
  expect(Object.values(starterCollection).reduce((s,n)=>s+n,0)).toBe(42);
  const gap=computeGap(starterDecks[0].lines,starterCollection,opts,cards);
  expect(gap).toMatchObject({requiredCount:60,ownedCount:42,missingCount:18});
  const quote=priceWants(gap.lines.filter(l=>l.missing).map(l=>({cardId:l.cardId,quantity:l.missing})),starterInventory,opts,cards);
  expect(quote).toMatchObject({requestedCount:18,availableCount:16,unavailableCount:2,budgetExcludedCount:0});
  expect(quote.shortfalls).toEqual([{cardId:'sv01-196',unavailable:1,budgetExcluded:0},{cardId:'sv05-157',unavailable:1,budgetExcluded:0}]);
 });
 it('rejects 59 and 61 cards instead of silently padding',()=>{
  const base=structuredClone(starterDecks[0].lines);
  for(const quantity of [6,8]){
   const changed=base.map(l=>l.cardId==='sve-002'?{...l,quantity}:l);
   expect(validateDeck(changed,cards).some(e=>e.code==='deck_size')).toBe(true);
  }
 });
 it('aggregates Professor Research copy limits across printings, but not ownership',()=>{
  const lines:DeckLine[]=[{cardId:'sv01-189',quantity:3},{cardId:'sv01-190',quantity:2},{cardId:'sv06-128',quantity:1},{cardId:'sve-002',quantity:54}];
  expect(validateDeck(lines,cards).some(e=>e.code==='copy_limit')).toBe(true);
  expect(computeGap([{cardId:'sv01-189',quantity:2}],{'sv01-190':2},opts,cards).missingCount).toBe(2);
 });
 it('allows more than four basic Energy while requiring a Basic Pokémon',()=>{
  expect(validateDeck([{cardId:'sv06-128',quantity:4},{cardId:'sve-002',quantity:56}],cards)).toEqual([]);
  expect(validateDeck([{cardId:'sve-002',quantity:60}],cards).map(e=>e.code)).toContain('basic_required');
 });
 it('enforces global ACE SPEC and Radiant limits',()=>{
  expect(validateDeck([{cardId:'sv05-157',quantity:1},{cardId:'sv06-162',quantity:1},{cardId:'sv06-128',quantity:4},{cardId:'sve-002',quantity:54}],cards).map(e=>e.code)).toContain('ace_spec_limit');
  const synthetic:Card={...card('sv06-128'),id:'fixture-radiant',name:'Fixture Radiant',copyKey:'fixture radiant',radiant:true};
  expect(validateDeck([{cardId:synthetic.id,quantity:2},{cardId:'sve-002',quantity:58}],[...cards,synthetic]).map(e=>e.code)).toContain('radiant_limit');
 });
 it('reports quantity and unknown-card errors',()=>{
  expect(validateDeck([{cardId:'unknown',quantity:60}],cards).map(e=>e.code)).toContain('unknown_card');
  expect(validateDeck([{cardId:'sv06-128',quantity:1.5}],cards).map(e=>e.code)).toContain('quantity');
 });
});
describe('PTCG Live deck import/export',()=>{
 it('round-trips every example to a canonical printing-specific deck',()=>{
  for(const d of starterDecks){
   const text=exportDeck(d.lines,cards),parsed=parseDeck(text,cards);
   expect(parsed.errors).toEqual([]);expect(parsed.lines).toEqual(d.lines);expect(exportDeck(parsed.lines,cards)).toBe(text);
  }
 });
 it('handles CRLF, section headers, set aliases and duplicate lines',()=>{
  const p=parseDeck('Pokémon: 2\r\n2 Dreepy TWM 128\r\n1 Dreepy SV06 128\r\nEnergy Cards - 20\r\n20 Basic {P} Energy SVE 5\r\nTotal Cards: 23',cards);
  expect(p.errors).toEqual([]);expect(p.lines).toEqual([{cardId:'sv06-128',quantity:3},{cardId:'sve-005',quantity:20}]);
  expect(p.warnings[0]).toMatchObject({code:'duplicate_line',line:3});
 });
 it('surfaces unresolved names, unknown set, and quantities with line numbers',()=>{
  const p=parseDeck('4 Dreepy XYZ 128\n3 Drakloak TWM 130\n0 Dreepy TWM 128\nwhat is this',cards);
  expect(p.errors.map(e=>[e.code,e.line])).toEqual([['unknown_set',1],['name_mismatch',2],['quantity',3],['unresolved_line',4]]);
  expect(p.lines).toEqual([]);
 });
 it('bounds pathological whitespace, normalizes Unicode headers, and diagnoses starred card lines',()=>{
  const p=parseDeck('1 a'+' '.repeat(99000)+'b',cards);
  expect(p.errors[0].code).toBe('unresolved_line');
  expect(parseDeck('Poke\u0301mon: 4\n4 SV06-128',cards).errors).toEqual([]);
  expect(parseDeck('* 4 Dreepy TWM 128',cards).errors[0].code).toBe('unresolved_line');
 });
 it('does not silently discard an excessive merged quantity',()=>{
  const p=parseDeck('40 Fire Energy SVE 2\n30 Fire Energy SVE 2',cards);
  expect(p.lines[0].quantity).toBe(70);expect(p.errors.map(e=>e.code)).toContain('quantity');
 });
});
describe('owned-card conservation',()=>{
 it('merges duplicate requirements and spends an owned card only once',()=>{
  const gap=computeGap([{cardId:'sv06-128',quantity:2},{cardId:'sv06-128',quantity:2}],{'sv06-128':3},opts,cards);
  expect(gap.lines).toEqual([{cardId:'sv06-128',required:4,owned:3,missing:1}]);
 });
 it('allows only explicitly enabled basic Energy equivalence, preserving exact matches first',()=>{
  const lines=[{cardId:'sve-005',quantity:3},{cardId:'sve-013',quantity:2}],owned={'sve-013':4};
  expect(computeGap(lines,owned,opts,cards).missingCount).toBe(3);
  const g=computeGap(lines,owned,{...opts,allowBasicEnergyEquivalents:true},cards);
  expect(g).toMatchObject({ownedCount:4,missingCount:1});
  expect(g.lines.find(l=>l.cardId==='sve-013')?.owned).toBe(2);
  expect(computeGap([{cardId:'sv02-057',quantity:2}],{'sv02-058':2},opts,[...cards,{...card('sv02-057'),id:'sv02-058'}]).missingCount).toBe(2);
 });
 it('conserves required = owned + missing across randomized duplicate demands',()=>{
  fc.assert(fc.property(fc.array(fc.integer({min:1,max:8}),{minLength:1,maxLength:5}),fc.integer({min:0,max:30}),(qs,owned)=>{
   const required=qs.reduce((a,b)=>a+b,0),g=computeGap(qs.map(quantity=>({cardId:'sv06-128',quantity})),{'sv06-128':owned},opts,cards);
   expect(g.requiredCount).toBe(required);expect(g.ownedCount).toBe(Math.min(required,owned));expect(g.ownedCount+g.missingCount).toBe(required);
  }),{numRuns:120});
 });
});
describe('priced stock plan',()=>{
 it('uses cents, condition floor, deterministic cheapest order, and a real zero budget',()=>{
  const inv=[stock('sv06-128',3,100,'z'),stock('sv06-128',2,40,'a','LP'),stock('sv06-128',2,0,'b','MP')];
  const q=priceWants([{cardId:'sv06-128',quantity:4}],inv,{...opts,budgetCents:150},cards);
  expect(q.lines.map(l=>[l.sku,l.quantity])).toEqual([['a',2]]);
  expect(q).toMatchObject({totalCents:80,availableCount:2,budgetExcludedCount:2,unavailableCount:0});
  expect(priceWants([{cardId:'sv06-128',quantity:4}],inv,{...opts,minCondition:'NM'},cards).availableCount).toBe(3);
  expect(priceWants([{cardId:'sv06-128',quantity:4}],inv,{...opts,minCondition:'MP',budgetCents:0},cards)).toMatchObject({totalCents:0,availableCount:2,budgetExcludedCount:2});
 });
 it('does not double spend a SKU when two equivalent printings ask for it',()=>{
  const q=priceWants([{cardId:'sve-005',quantity:3},{cardId:'sve-013',quantity:3}],[stock('sve-013',4,10,'energy')],{...opts,allowBasicEnergyEquivalents:true},cards);
  expect(q.lines.find(l=>l.requestedCardId==='sve-013')?.quantity).toBe(3);
  expect(q.availableCount).toBe(4);expect(q.lines.reduce((s,l)=>s+l.quantity,0)).toBe(4);expect(q.unavailableCount).toBe(2);
 });
 it('rejects invalid inventory and unknown wants instead of issuing plausible prices',()=>{
  expect(()=>priceWants([{cardId:'unknown',quantity:1}],[],opts,cards)).toThrow();
  expect(()=>priceWants([{cardId:'sv06-128',quantity:1}],[stock('sv06-128',2,1.5)],opts,cards)).toThrow();
  expect(()=>priceWants([{cardId:'sv06-128',quantity:1}],[stock('sv06-128',2,10),stock('sv06-128',2,10)],opts,cards)).toThrow('Duplicate SKU');
 });
 it('conserves quantities and integer totals, respects stock/budgets, and is repeatable',()=>{
  fc.assert(fc.property(fc.integer({min:1,max:12}),fc.integer({min:0,max:12}),fc.integer({min:0,max:250}),fc.integer({min:0,max:1500}),(need,qty,cents,budget)=>{
   const wants=[{cardId:'sv06-128',quantity:need}],inv=[stock('sv06-128',qty,cents)];
   const q=priceWants(wants,inv,{...opts,budgetCents:budget},cards);
   expect(q.availableCount+q.unavailableCount+q.budgetExcludedCount).toBe(need);
   expect(q.availableCount).toBeLessThanOrEqual(qty);expect(q.totalCents).toBeLessThanOrEqual(budget);
   expect(q.totalCents).toBe(q.lines.reduce((s,l)=>s+l.quantity*l.priceCents,0));
   expect(q.shortfalls.reduce((s,l)=>s+l.unavailable,0)).toBe(q.unavailableCount);
   expect(q.shortfalls.reduce((s,l)=>s+l.budgetExcluded,0)).toBe(q.budgetExcludedCount);
   expect(priceWants(wants,inv,{...opts,budgetCents:budget+100},cards).availableCount).toBeGreaterThanOrEqual(q.availableCount);
   expect(q).toEqual(priceWants(wants,inv,{...opts,budgetCents:budget},cards));
  }),{numRuns:150});
 });
});
describe('inventory CSV',()=>{
 it('round-trips every seeded row with quoted SKU support',()=>{
  const items=[...starterInventory,stock('sv06-128',2,99,'drawer,"A"')];
  const parsed=parseInventoryCsv(exportInventoryCsv(items),cards);
  expect(parsed.errors).toEqual([]);expect(parsed.items).toEqual(items);
 });
 it('rejects fractional cents, negative quantities, unknown cards and duplicate SKUs by row',()=>{
  const text='sku,cardId,quantity,priceCents,condition,language\nbad,sv06-128,1,1.999,NM,EN\nnegative,sv06-128,-1,100,NM,EN\nmissing,not-in-catalog,1,100,NM,EN\ndupe,sv06-128,1,100,NM,EN\ndupe,sv06-128,1,100,NM,EN';
  const parsed=parseInventoryCsv(text,cards);
  expect(parsed.items).toEqual([]);expect(parsed.errors.map(e=>e.row)).toEqual([2,3,4,6]);
 });
 it('rejects bad headers, malformed quotes and oversized imports',()=>{
  expect(parseInventoryCsv('price,card\n1,a',cards).errors[0].code).toBe('csv_header');
  expect(parseInventoryCsv('sku,cardId,quantity,priceCents,condition,language\n"broken',cards).errors[0].code).toBe('csv_quotes');
  expect(parseInventoryCsv('x'.repeat(1000001),cards).errors[0].code).toBe('input_size');
 });
 it('bounds import diagnostics and total rows',()=>{
  const header='sku,cardId,quantity,priceCents,condition,language\n';
  const row='bad,sv06-128,-1,100,NM,EN\n';
  const result=parseInventoryCsv(header+row.repeat(300),cards);
  expect(result.errors).toHaveLength(101);expect(result.errors.at(-1)?.code).toBe('csv_truncated');
  expect(parseInventoryCsv(header+row.repeat(2001),cards).errors[0].code).toBe('csv_limit');
 });
 it('round-trips formula-leading, apostrophe-leading and spaced SKU identities',()=>{
  const items=['=X',"'=X",'-A1',' a1 '].map((sku,i)=>stock('sv06-128',i+1,100,sku));
  expect(parseInventoryCsv(exportInventoryCsv(items),cards).items).toEqual(items);
 });
 it('neutralizes spreadsheet formulas in exported string cells',()=>{
  const text=exportInventoryCsv([stock('sv06-128',1,100,'=DANGEROUS()')]);
  expect(text.split('\r\n')[1].startsWith("'=DANGEROUS()")).toBe(true);
 });
});
describe('collector strip and cart boundaries',()=>{
 it('parses the collector strip and ranks a known printing without pretending confirmation',()=>{
  const strip=parseStrip('TWM H 130/167');
  expect(strip).toMatchObject({setCode:'TWM',number:'130',total:'167',regulation:'H'});
  expect(rankCandidates(strip,cards)[0].card.id).toBe('sv06-130');
  expect(rankCandidates(parseStrip('Iono'),cards)[0].card.name).toBe('Iono');
  expect(rankCandidates(parseStrip('999/999'),cards)).toEqual([]);
  expect(rankCandidates(parseStrip('Energy'),cards).length).toBeLessThanOrEqual(5);
 });
 it('constructs only exclusive, non-sandbox, mapped Shopify cart permalinks',()=>{
  const q=priceWants([{cardId:'sv06-128',quantity:2}],[{...stock('sv06-128',3,100),variantId:'123'}],opts,cards);
  const shop={...demoShop,sandbox:false,checkoutMode:'shopify' as const,domain:'evergreen.myshopify.com'};
  expect(shopifyCartUrl(shop,q)).toBe('https://evergreen.myshopify.com/cart/123:2');
  expect(shopifyCartUrl({...shop,sandbox:true},q)).toBeNull();
  expect(shopifyCartUrl({...shop,checkoutMode:'pull'},q)).toBeNull();
  expect(shopifyCartUrl({...shop,domain:'evergreen.myshopify.com.attacker.test'},q)).toBeNull();
  expect(shopifyCartUrl(shop,{...q,lines:q.lines.map(l=>({...l,variantId:undefined}))})).toBeNull();
  expect(formatMoney(1234)).toBe('$12.34');
 });
});
