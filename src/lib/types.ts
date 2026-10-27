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
