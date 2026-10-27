# Frozen contract

Single api/index.ts?action=action. ALL mutations POST, reads GET. JSON body <=200KB, Authorization Bearer token (dfp_ player, dfm_ merchant, random32bytes; only hashes DB). Envelope error {error:{code,message}}. 409 stale quote adds quoteId/quote/expiresAt/diff. Response below. Quotas server, zod schemas, card whitelist, duplicate sku reject; save collection keys max5000.
POST player.create {} -> {access,player}
GET player.get ?id with player bearer -> {player}
POST player.save {id,revision,data:PlayerData} with matching player bearer -> {player}
POST player.rotate {id} ->{access}
POST shop.create {name?:string,sandbox?:boolean} creates isolated own shop + seed stock, default sandbox true ->{access,shop}
GET shop.get ?id public ->{shop}; demo immutable reserved; expired=>404
POST shop.save {id,revision,name,accent,domain,checkoutMode,inventory} matching merchant bearer ->{shop}; row lock + revision CAS, EVERY stock mutation bumps shop revision. 409 on any stale save, UI reloads not silently overwrites. sandbox cannot Shopify.
POST shop.rotate {id}-> {access}
POST quote.create {shopId,wants:DeckLine[],options:QuoteOptions} player bearer ->QuoteEnvelope; no holdings received. wants <=60 units, known cards only. quote stored bound player/shop15min, merchant never sees holdings. pull or Shopify exclusively. Shopify URL from all priced lines numeric variant IDs, if any unmapped refuse, sandbox off.
POST request.create {quoteId,idempotencyKey:string(min8,max80),displayHandle:string(max40)} player bearer ->{request:PullRequest}; idempotency key bound player/shop body hash, reuse with different body422. fresh pricing on submission rejects any changed line/price allocation409+new quote. No auto-reserve on request. quotes single use. Max3 open/player/shop, max200/shop. pickupCode unique6chars. No PII.
GET request.list with player bearer ->{requests}; merchant bearer ?shopId ->{requests}. pull request shape has no playerId or collection/gaps.
POST request.transition {id,status:RequestStatus} appropriate token ->{request,shop?}; actor table. Accepted within DB transaction locks shop+request; all SKUs check/deduct atomically; accepted->released restores once; all stock changes bump revision; no second accept/release. cancelled requested by owner player only. Fulfilled terminal.
GET health ->{ok,database:boolean}
GET cleanup cron secret ->{deleted}; optional Github scheduled purge script instead. Resources expiration every query; limit IP hashes creation windows; global counts cap; server no caller-provided x-real-ip trust outside Vercel; IP_HASH_SALT secret. TTL7days sandbox,90days player/real shop idle. application DB role DML only, migrator GitHub secret only.

FINAL ROUND4 AMENDMENTS (binding):
Quote.shortfalls per card; sum available+stockShort+budgetShort=wants total, per-card totals conserved. conditions NM0 LP1 MP2 and eligible rank<=min. Stop cheapest-first allocation when remaining budget cannot afford next eligible unit. validateDeck returns errors only. Deleting accepted SKU forbidden (shop.save must preserve any SKU used by accepted requests); quantity edits allowed under CAS; release always restores existing SKU, so no missing restore silently. Accept uses original quoted prices and SKUs, never reprices after request; insufficient_stock409 leaves requested no changes. Terminal rejected/cancelled/fulfilled/released.
Use pg Pool({max:1}), interactive same-client transactions against Neon pooled URL and CI Postgres. Runtime APP_DATABASE_URL DML only, owner vars removed before deploy, migrator only GitHub secret. Smoke verifies CREATE TABLE denied.
Shop save runtime verifies Shopify only !sandbox && domain and mapping all offered lines; domain always labelled unverified. Unique SKU/refine and catalogue whitelist enforced service. No source of truth schema duplicated; service extends shared schemas as needed. Player collection schema capped at catalogue size, all ids whitelist. Release request's old SKU metadata available from Quote; forbid deleting accepted SKU.

PRICING TIE AMENDMENT after actual domain implementation review: priceCents → exact-printing-first → SKU → requestedCardId. Cheapest-unit primary unchanged; conservation fixture added. No optimality claim.


## Signatures
src/lib/seed.ts exports cards:Card[], starterDecks:Deck[], starterCollection:Collection (42 cards matching first60-card deck), starterInventory:InventoryItem[], demoShop:Shop id='demo', snapshotDate:string.
src/lib/domain.ts exports:
validateDeck(lines:DeckLine[],catalog:Card[]):Diagnostic[]
parseDeck(text:string,catalog:Card[]):{lines:DeckLine[];errors:Diagnostic[];warnings:Diagnostic[]}
exportDeck(lines:DeckLine[],catalog:Card[]):string
computeGap(lines:DeckLine[],collection:Collection,options:QuoteOptions,catalog:Card[]):Gap
priceWants(wants:DeckLine[],inventory:InventoryItem[],options:QuoteOptions,catalog:Card[]):Quote
parseInventoryCsv(text:string,catalog:Card[]):{items:InventoryItem[];errors:Diagnostic[];warnings:Diagnostic[]}
exportInventoryCsv(items:InventoryItem[]):string
parseStrip(text:string):Strip
rankCandidates(strip:Strip,catalog:Card[]):Array<{card:Card;score:number}> (max5)
formatMoney(cents:number):string
shopifyCartUrl(shop:Shop,quote:Quote):string|null
pricing strategy: greedily allocate cheapest eligible stock units sorted priceCents then exact-printing-first then SKU then requestedCardId, globally across wants, integer cents, <=budget. Label Cheapest singles first (not optimum deck). Stock decremented in temporary map. unavailableCount stock-only missing; budgetExcludedCount remaining stock affordable shortage, sums available+unavailable+budgetExcluded=requested.
UI root helper src/lib/client.ts exports api<T>(action:string,body?:unknown,access?:Access,query?:Record<string,string>):Promise<T>; ApiError has status,data. client storage root handles sessions.

## Schemas
```ts
import { z } from 'zod';
export const ConditionSchema=z.enum(['NM','LP','MP']);
export type Condition=z.infer<typeof ConditionSchema>;
export const CardSchema=z.object({id:z.string(),name:z.string(),setCode:z.string(),number:z.string(),category:z.enum(['Pokemon','Trainer','Energy']),image:z.string(),copyKey:z.string(),equivKey:z.string().nullable(),basic:z.boolean().optional(),basicEnergy:z.boolean().optional(),aceSpec:z.boolean().optional(),radiant:z.boolean().optional(),regulation:z.string().optional()});
export type Card=z.infer<typeof CardSchema>;
export const DeckLineSchema=z.object({cardId:z.string().min(1).max(80),quantity:z.number().int().min(1).max(60)});
export type DeckLine=z.infer<typeof DeckLineSchema>;
export const DiagnosticSchema=z.object({code:z.string(),message:z.string(),line:z.number().optional(),row:z.number().optional(),raw:z.string().optional()});
export type Diagnostic=z.infer<typeof DiagnosticSchema>;
export const DeckSchema=z.object({id:z.string().min(1).max(80),name:z.string().min(1).max(80),description:z.string().max(500),lines:z.array(DeckLineSchema).max(60),tags:z.array(z.string().max(40)).max(8),color:z.string().regex(/^#[0-9a-fA-F]{6}$/),unresolved:z.array(DiagnosticSchema).max(120).default([])});
export type Deck=z.infer<typeof DeckSchema>;
export const CollectionSchema=z.record(z.string().regex(/^[-a-zA-Z0-9.]{1,80}$/),z.number().int().min(0).max(999)).refine(c=>Object.keys(c).length<=5000,{message:'Collection is too large'});
export type Collection=z.infer<typeof CollectionSchema>;
export const InventoryItemSchema=z.object({sku:z.string().min(1).max(80),cardId:z.string().min(1).max(80),quantity:z.number().int().min(0).max(9999),priceCents:z.number().int().min(0).max(1000000),condition:ConditionSchema,language:z.literal('EN'),variantId:z.string().regex(/^[1-9][0-9]{0,18}$/).optional()});
export type InventoryItem=z.infer<typeof InventoryItemSchema>;
export const ShopSchema=z.object({id:z.string(),name:z.string().min(1).max(80),accent:z.string().regex(/^#[0-9a-fA-F]{6}$/),domain:z.string().regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/).nullable(),checkoutMode:z.enum(['pull','shopify']),sandbox:z.boolean(),inventory:z.array(InventoryItemSchema).max(2000),revision:z.number().int().min(1),updatedAt:z.string(),expiresAt:z.string()});
export type Shop=z.infer<typeof ShopSchema>;
export const QuoteOptionsSchema=z.object({allowBasicEnergyEquivalents:z.boolean(),minCondition:ConditionSchema,budgetCents:z.number().int().min(0).max(10000000).nullable()});
export type QuoteOptions=z.infer<typeof QuoteOptionsSchema>;
export interface GapLine {cardId:string;required:number;owned:number;missing:number}
export interface Gap {lines:GapLine[];ownedCount:number;missingCount:number;requiredCount:number}
export interface QuoteLine {sku:string;cardId:string;requestedCardId:string;quantity:number;priceCents:number;condition:Condition;variantId?:string}
export interface Quote {lines:QuoteLine[];totalCents:number;requestedCount:number;availableCount:number;unavailableCount:number;budgetExcludedCount:number;shortfalls:Array<{cardId:string;unavailable:number;budgetExcluded:number}>}
export interface QuoteEnvelope {quoteId:string;quote:Quote;expiresAt:string;checkoutUrl?:string}
export const PlayerDataSchema=z.object({collection:CollectionSchema,decks:z.array(DeckSchema).max(50)});
export type PlayerData=z.infer<typeof PlayerDataSchema>;
export interface Access {id:string;token:string}
export interface Player {id:string;revision:number;data:PlayerData;expiresAt:string}
export type RequestStatus='requested'|'accepted'|'rejected'|'fulfilled'|'cancelled'|'released';
export interface PullRequest {id:string;shopId:string;status:RequestStatus;quote:Quote;createdAt:string;displayHandle:string;pickupCode:string}
export const TRANSITIONS:ReadonlyArray<{from:RequestStatus;to:RequestStatus;actor:'player'|'merchant'}>=[
{from:'requested',to:'accepted',actor:'merchant'},{from:'requested',to:'rejected',actor:'merchant'},{from:'requested',to:'cancelled',actor:'player'},{from:'accepted',to:'released',actor:'merchant'},{from:'accepted',to:'fulfilled',actor:'merchant'}];
export interface Strip {text:string;setCode?:string;number?:string;total?:string;regulation?:string}
export const DEFAULT_OPTIONS:QuoteOptions={allowBasicEnergyEquivalents:false,minCondition:'LP',budgetCents:null};

export const CONDITION_RANK:Record<Condition,number>={NM:0,LP:1,MP:2};
export const ERROR_CODES=['stale_revision','stale_quote','quota','not_found','forbidden','invalid','idempotency_mismatch','insufficient_stock','expired','unavailable','internal'] as const;
export interface ApiErrorBody {error:{code:typeof ERROR_CODES[number];message:string;details?:unknown}}
export interface LineDiff {cardId:string;before:{quantity:number;totalCents:number};after:{quantity:number;totalCents:number}}
export type StaleQuoteBody=ApiErrorBody & QuoteEnvelope & {diff:LineDiff[]};
export const ShopSaveSchema=z.object({id:z.string(),revision:z.number().int().min(1),name:z.string().min(1).max(80),accent:z.string().regex(/^#[0-9a-fA-F]{6}$/),domain:z.string().regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/).nullable(),checkoutMode:z.enum(['pull','shopify']),inventory:z.array(InventoryItemSchema).max(2000)}).strict().refine(s=>new Set(s.inventory.map(i=>i.sku)).size===s.inventory.length,{message:'Duplicate SKU',path:['inventory']}).refine(s=>s.checkoutMode!=='shopify'||!!s.domain&&s.inventory.every(i=>i.quantity===0||!!i.variantId),{message:'Shopify requires a domain and variant mapping for every in-stock SKU'});

```
