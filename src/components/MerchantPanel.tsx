import {useEffect,useMemo,useState} from 'react';
import type {Access,Condition,InventoryItem,PullRequest,RequestStatus,Shop} from '../lib/types';
import {TRANSITIONS} from '../lib/types';
import {cards} from '../lib/seed';
import {exportInventoryCsv,formatMoney,parseInventoryCsv} from '../lib/domain';
import './components.css';

interface MerchantPanelProps {
 shop:Shop;access:Access|null;requests:PullRequest[];
 onCreate:(sandbox?:boolean)=>Promise<void>;
 onSave:(shop:Shop)=>Promise<void>;
 onTransition:(id:string,status:RequestStatus)=>Promise<void>;
 onRotate:()=>Promise<void>;onRefresh:()=>Promise<void>;onNotice:(message:string)=>void;
}
const cardMap=new Map(cards.map(card=>[card.id,card]));
function download(text:string,name:string,type='text/plain'){
 const url=URL.createObjectURL(new Blob([text],{type}));
 const link=document.createElement('a');link.href=url;link.download=name;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function MerchantPanel({shop,access,requests,onCreate,onSave,onTransition,onRotate,onRefresh,onNotice}:MerchantPanelProps){
 const [tab,setTab]=useState<'inventory'|'requests'|'setup'>('inventory');
 const [draft,setDraft]=useState<Shop>(shop);
 const [dirty,setDirty]=useState(false);
 const [search,setSearch]=useState('');
 const [busy,setBusy]=useState('');
 const [error,setError]=useState('');
 const [csv,setCsv]=useState('');
 const [preview,setPreview]=useState<ReturnType<typeof parseInventoryCsv>|null>(null);
 const [showCsv,setShowCsv]=useState(false);
 const [rotateConfirm,setRotateConfirm]=useState(false);
 const [requestFilter,setRequestFilter]=useState('open');
 const canEdit=!!access&&access.id===shop.id&&shop.id!=='demo';
 useEffect(()=>{
  if(draft.id!==shop.id){setDraft(shop);setDirty(false);setPreview(null);setError('');setRotateConfirm(false);setCsv('');setShowCsv(false);setSearch('');setTab('inventory');setRequestFilter('open')}
  else if(!dirty)setDraft(shop);
 },[shop,dirty,draft.id]);
 const stale=dirty&&draft.revision!==shop.revision;
 const visible=useMemo(()=>draft.inventory.filter(item=>{
  const card=cardMap.get(item.cardId);
  return (item.sku+' '+item.cardId+' '+card?.name+' '+card?.setCode+' '+card?.number).toLowerCase().includes(search.toLowerCase());
 }),[draft.inventory,search]);
 const units=draft.inventory.reduce((n,item)=>n+item.quantity,0);
 const stockValue=draft.inventory.reduce((n,item)=>n+item.quantity*item.priceCents,0);
 const pending=requests.filter(request=>request.status==='requested').length;
 const accepted=requests.filter(request=>request.status==='accepted').length;
 const validInventory=draft.inventory.every(item=>Number.isInteger(item.quantity)&&item.quantity>=0&&item.quantity<=9999&&Number.isInteger(item.priceCents)&&item.priceCents>=0&&item.priceCents<=1000000&&(!item.variantId||/^[1-9][0-9]{0,19}$/.test(item.variantId)))&&new Set(draft.inventory.map(item=>item.sku)).size===draft.inventory.length;
 const validShop=!!draft.name.trim()&&draft.name.length<=80&&/^#[0-9a-f]{6}$/i.test(draft.accent)&&validInventory&&(draft.checkoutMode!=='shopify'||(!draft.sandbox&&!!draft.domain&&/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(draft.domain)&&draft.inventory.filter(item=>item.quantity>0).every(item=>!!item.variantId)));
 const localCounts=preview?{
  added:preview.items.filter(item=>!draft.inventory.some(old=>old.sku===item.sku)).length,
  changed:preview.items.filter(item=>{const old=draft.inventory.find(x=>x.sku===item.sku);return !!old&&((['cardId','condition','quantity','priceCents','language'] as const).some(key=>old[key]!==item[key])||(old.variantId??'')!==(item.variantId??''))}).length,
  removed:draft.inventory.filter(old=>!preview.items.some(item=>item.sku===old.sku)).length,
 }:null;
 async function run(key:string,action:()=>Promise<void>){
  if(busy)return;setBusy(key);setError('');
  try{await action()}catch(cause){setError(cause instanceof Error?cause.message:'This action could not finish. Refresh and retry.')}finally{setBusy('')}
 }
 function patch(item:InventoryItem,field:keyof InventoryItem,value:string|number|undefined){
  setDraft(old=>({...old,inventory:old.inventory.map(row=>row.sku===item.sku?{...row,[field]:value}:row)}));setDirty(true);setPreview(null);
 }
 async function save(){try{await onSave({...draft,name:draft.name.trim()});setDirty(false);onNotice('Shop changes saved.')}catch(cause){await onRefresh().catch(()=>{});throw cause}}
 function inspectCsv(){
  if(csv.length>1_000_000){setError('CSV files must be smaller than 1 MB.');return}
  try{setPreview(parseInventoryCsv(csv,cards));setError('')}catch{setError('This CSV could not be parsed. Check the header and quoting.')}
 }
 async function readCsv(file?:File){
  if(!file)return;
  if(file.size>1_000_000){setError('CSV files must be smaller than 1 MB.');return}
  setCsv(await file.text());setPreview(null);
 }
 const appOrigin=typeof window==='undefined'?'':window.location.origin;
 const publicUrl=appOrigin+'/?shop='+encodeURIComponent(shop.id);
 const embedUrl=appOrigin+'/embed?shop='+encodeURIComponent(shop.id);
 const iframe='<iframe src="'+embedUrl+'" title="'+shop.name.replace(/[<>&"]/g,'')+' deck availability" width="100%" height="760" loading="lazy"></iframe>';
 const displayedRequests=requests.filter(request=>requestFilter==='all'||(requestFilter==='open'?['requested','accepted'].includes(request.status):request.status===requestFilter));
 return <section className="mc-panel" aria-labelledby="mc-title">
  <div className="mc-heading"><div><span className="mc-eyebrow">FOR CARD SHOPS</span><h1 id="mc-title">Your shop, connected.</h1><p>Turn missing cards into ready-to-pull requests.</p></div><button type="button" className="mc-button" disabled={!!busy} onClick={()=>void run('refresh',onRefresh)}>{busy==='refresh'?'Refreshing…':'Refresh stock & requests'}</button></div>
  {!canEdit?<div className="mc-callout"><div><strong>Explore the shop console</strong><p>The starter shop is read-only. Create a private sandbox to edit stock and try the complete request workflow. No one else can edit your sandbox.</p></div><div className="mc-actions"><button type="button" className="mc-primary" disabled={!!busy} onClick={()=>void run('create',()=>onCreate(true))}>{busy==='create'?'Creating…':'Create my sandbox'}</button><button type="button" className="mc-button" disabled={!!busy} onClick={()=>void run('real',()=>onCreate(false))}>Create a shop workspace</button></div></div>:<div className="mc-owner-note"><span className="mc-dot"/> {shop.sandbox?'Private sandbox · fictional starter stock':'Your shop workspace · verify starter stock before using'}<span>Expires {new Date(shop.expiresAt).toLocaleDateString()} · Revision {shop.revision}</span></div>}
  <div className="mc-stats"><div><span>Stock on hand</span><strong>{units.toLocaleString()}</strong><small>{draft.inventory.length} printings / SKUs</small></div><div><span>Inventory value</span><strong>{formatMoney(stockValue)}</strong><small>At your listed prices</small></div><div><span>Awaiting review</span><strong>{pending}</strong><small>Requests, not reservations</small></div><div><span>Accepted holds</span><strong>{accepted}</strong><small>Stock already deducted</small></div></div>
  <nav className="mc-tabs" aria-label="Shop console sections">{(['inventory','requests','setup'] as const).map(value=><button type="button" key={value} className={tab===value?'mc-active':''} aria-current={tab===value?'page':undefined} onClick={()=>setTab(value)}>{value==='inventory'?'Inventory':value==='requests'?'Pull requests':'Shop setup & embed'}{value==='requests'&&pending>0&&<span>{pending}<span className="mc-sr"> awaiting review</span></span>}</button>)}</nav>
  {error&&<p className="mc-error" role="alert">{error}</p>}
  {stale&&<div className="mc-warning" role="alert">Stock changed while you were editing. Your draft is still here. Saving this older revision will be rejected. <button type="button" disabled={!!busy} onClick={()=>{setDraft(shop);setDirty(false);setPreview(null)}}>Discard draft and load current stock</button></div>}
  {tab==='inventory'&&<>
   <div className="mc-toolbar"><div><h2>Singles inventory</h2><p>Prices are in USD cents. Starter values are fictional.</p></div><label className="mc-search">Search inventory<input aria-label="Search inventory" placeholder="Card, printing, or SKU…" value={search} onChange={event=>setSearch(event.target.value)}/></label><div className="mc-actions"><button type="button" className="mc-button" disabled={!validInventory} onClick={()=>download(exportInventoryCsv(draft.inventory),'deckfoundry-inventory.csv','text/csv')} >{dirty?'Export draft CSV':'Export CSV'}</button><button type="button" className="mc-button" disabled={!canEdit||!!busy} onClick={()=>setShowCsv(!showCsv)}>{showCsv?'Close import':'Import CSV'}</button></div></div>
   {showCsv&&<div className="mc-import"><h3>Replace inventory from CSV</h3><p>Use an exported file as your template. A validated preview appears before any changes are applied. Accepted holds may prevent deleting a SKU.</p><label className="mc-file">Choose CSV<input type="file" accept=".csv,text/csv" disabled={!!busy} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void readCsv(file).catch(()=>setError('The CSV file could not be read.'))}}/></label><label htmlFor="mc-csv">Or paste CSV</label><textarea id="mc-csv" rows={6} disabled={!!busy} value={csv} maxLength={1_000_001} placeholder="Paste the complete CSV including its header…" onChange={event=>{setCsv(event.target.value);setPreview(null)}}/><button type="button" className="mc-button" onClick={inspectCsv} disabled={!csv}>Validate and preview</button>
   <div className="mc-csv-result" aria-live="polite">{preview&&<><strong>{preview.items.length} valid rows · {preview.errors.length} errors</strong>{localCounts&&<p>{localCounts.added} new · {localCounts.changed} changed · {localCounts.removed} removed SKUs</p>}{preview.errors.length>0&&<ul>{preview.errors.slice(0,50).map((diagnostic,index)=><li key={index}>Row {diagnostic.row??diagnostic.line??'?'}: {diagnostic.message}</li>)}</ul>}{preview.warnings.length>0&&<ul>{preview.warnings.slice(0,15).map((diagnostic,index)=><li key={index}>{diagnostic.message}</li>)}</ul>}<button type="button" className="mc-primary" disabled={preview.errors.length>0||!canEdit||!!busy} onClick={()=>{setDraft(old=>({...old,inventory:preview.items}));setDirty(true);setShowCsv(false);setPreview(null);onNotice('CSV preview applied to your draft. Save to update the shop.')}}>Apply replacement to draft</button></>}</div>
   </div>}
   <div className="mc-table-wrap"><table className="mc-table"><caption className="mc-sr">Shop stock by exact printing, condition, quantity, and price.</caption><thead><tr><th scope="col">Card / SKU</th><th scope="col">Printing</th><th scope="col">Condition</th><th scope="col">Stock</th><th scope="col">Price (cents)</th><th scope="col">Shopify variant</th></tr></thead><tbody>{visible.map(item=>{const card=cardMap.get(item.cardId);return <tr key={item.sku}><td><div className="mc-card-cell">{card?.image&&<img src={card.image} alt="" loading="lazy"/>}<span><strong>{card?.name??item.cardId}</strong><small>{item.sku}</small></span></div></td><td>{card?.setCode} {card?.number}<small>{item.language}</small></td><td><select aria-label={'Condition for '+item.sku} value={item.condition} disabled={!canEdit||!!busy} onChange={event=>patch(item,'condition',event.target.value as Condition)}><option value="NM">Near mint</option><option value="LP">Lightly played</option><option value="MP">Moderately played</option></select></td><td><input aria-label={'Stock for '+item.sku} type="number" step="1" min="0" max="9999" value={Number.isNaN(item.quantity)?'':item.quantity} disabled={!canEdit||!!busy} onChange={event=>patch(item,'quantity',event.target.value===''?NaN:Number(event.target.value))}/></td><td><input aria-label={'Price in cents for '+item.sku} type="number" step="1" min="0" max="1000000" value={Number.isNaN(item.priceCents)?'':item.priceCents} disabled={!canEdit||!!busy} onChange={event=>patch(item,'priceCents',event.target.value===''?NaN:Number(event.target.value))}/></td><td><input className="mc-variant" aria-label={'Shopify variant for '+item.sku} inputMode="numeric" value={item.variantId??''} disabled={!canEdit||!!busy} placeholder="Optional ID" maxLength={20} onChange={event=>patch(item,'variantId',event.target.value||undefined)}/></td></tr>})}</tbody></table>{!visible.length&&<p className="mc-empty">No matching inventory. Try another search.</p>}</div>
  </>}
  {tab==='requests'&&<div className="mc-request-section"><div className="mc-toolbar"><div><h2>Pull request queue</h2><p>Accepting a request deducts its quoted stock. Release returns it exactly once.</p></div><label>Status<select value={requestFilter} onChange={event=>setRequestFilter(event.target.value)}><option value="open">Open requests & holds</option><option value="all">All history</option><option value="fulfilled">Fulfilled</option><option value="released">Released</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></label></div>
   {!canEdit&&<p className="mc-empty">Create a sandbox to see your own request queue.</p>}
   {canEdit&&!displayedRequests.length&&<div className="mc-empty"><strong>Your queue is clear.</strong><p>Open the deck workbench, request missing cards from this shop, then return here to accept the request.</p></div>}
   {canEdit&&displayedRequests.map(request=><article className="mc-request" key={request.id}><header><div><span className={'mc-status mc-status-'+request.status}>{request.status}</span><h3>Pickup {request.pickupCode}</h3><p>{request.displayHandle||'Player'} · {new Date(request.createdAt).toLocaleString()}</p></div><strong>{formatMoney(request.quote.totalCents)}</strong></header><ul>{request.quote.lines.map((line,index)=><li key={line.sku+'-'+index}><span><strong>{line.quantity}× {cardMap.get(line.cardId)?.name??line.cardId}</strong><small>{line.sku} · {line.condition}</small></span><span>{formatMoney(line.priceCents*line.quantity)}</span></li>)}</ul><p className="mc-request-note">{request.status==='requested'?'Not reserved yet. Stock is checked again when you accept.':request.status==='accepted'?'Stock deducted. Fulfil when collected, or release the hold to return stock.':'This request is closed.'}</p><div className="mc-actions">{dirty&&<span className="mc-request-note">Save or discard inventory changes before changing a request.</span>}{TRANSITIONS.filter(transition=>transition.from===request.status&&transition.actor==='merchant').map(transition=><button type="button" key={transition.to} className={transition.to==='accepted'||transition.to==='fulfilled'?'mc-primary':'mc-button'} disabled={!!busy||dirty} title={dirty?'Save or discard inventory changes first':undefined} onClick={()=>void run(request.id+transition.to,()=>onTransition(request.id,transition.to))}>{busy===request.id+transition.to?'Updating…':({accepted:'Accept hold',rejected:'Reject request',released:'Release stock',fulfilled:'Mark fulfilled',requested:'Request',cancelled:'Cancel'} as const)[transition.to]}</button>)}</div></article>)}
  </div>}
  {tab==='setup'&&<div className="mc-setup"><div className="mc-settings"><h2>Make it your shop</h2><label htmlFor="mc-name">Shop name</label><input id="mc-name" value={draft.name} maxLength={80} disabled={!canEdit||!!busy} onChange={event=>{setDraft({...draft,name:event.target.value});setDirty(true)}}/><label htmlFor="mc-accent">Accent colour</label><input id="mc-accent" type="color" value={draft.accent} disabled={!canEdit||!!busy} onChange={event=>{setDraft({...draft,accent:event.target.value});setDirty(true)}}/><label htmlFor="mc-checkout">Checkout workflow</label><select id="mc-checkout" value={draft.checkoutMode} disabled={!canEdit||draft.sandbox||!!busy} onChange={event=>{setDraft({...draft,checkoutMode:event.target.value as Shop['checkoutMode']});setDirty(true)}}><option value="pull">Pull requests / shop pickup</option><option value="shopify">Checkout on Shopify</option></select><p>{draft.sandbox?'Sandboxes use pull requests. Create a shop workspace to configure Shopify.':'Choose one workflow. Shopify checkout does not reserve stock here.'}</p>{draft.checkoutMode==='shopify'&&<><label htmlFor="mc-domain">Shopify domain — ownership unverified</label><input id="mc-domain" placeholder="your-shop.myshopify.com" value={draft.domain??''} disabled={!canEdit||!!busy} maxLength={120} onChange={event=>{setDraft({...draft,domain:event.target.value.trim().toLowerCase()||null});setDirty(true)}}/><p>Map every in-stock SKU to a numeric Shopify variant ID in Inventory. Final prices and availability are rechecked by your Shopify store.</p></>}</div>
   <div className="mc-embed"><h2>Bring the workbench to your store</h2><p>A public link shows your shop’s availability. The read-only embed calculates missing singles without sharing a player’s collection.</p><label htmlFor="mc-public">Public storefront link</label><input id="mc-public" value={publicUrl} readOnly onFocus={event=>event.target.select()}/><a className="mc-button mc-link" href={publicUrl} target="_blank" rel="noopener noreferrer">Open storefront ↗</a><label htmlFor="mc-embed-code">Embed code</label><textarea id="mc-embed-code" value={iframe} rows={4} readOnly onFocus={event=>event.target.select()}/><a className="mc-button mc-link" href={embedUrl} target="_blank" rel="noopener noreferrer">Preview embed ↗</a><p>No access keys are included in these links.</p></div>
   {canEdit&&<div className="mc-key-settings"><h2>Shop access</h2><p>Your private merchant key controls this shop. Keep a recovery backup. Rotating it invalidates the previous key immediately.</p>{!rotateConfirm?<button type="button" className="mc-button" disabled={!!busy} onClick={()=>setRotateConfirm(true)}>Rotate merchant key…</button>:<div className="mc-actions"><button type="button" className="mc-primary" disabled={!!busy} onClick={()=>void run('rotate',async()=>{await onRotate();setRotateConfirm(false);onNotice('Merchant key rotated. Export a new recovery backup.')} )}>Rotate and revoke old key</button><button type="button" className="mc-button" onClick={()=>setRotateConfirm(false)}>Keep current key</button></div>}</div>}
  </div>}
  {canEdit&&<div className="mc-save-bar"><div><strong>{dirty?'You have unsaved changes':'Inventory is up to date'}</strong><span>{dirty?'Changes keep the revision you started editing.':'Stock updated '+new Date(shop.updatedAt).toLocaleString()}</span>{!validShop&&dirty&&<small className="mc-invalid">Check whole-number stock/prices, shop name, and Shopify mappings.</small>}</div><div className="mc-actions"><button type="button" className="mc-button" disabled={!dirty||!!busy} onClick={()=>{setDraft(shop);setDirty(false);setPreview(null)}}>Discard draft</button><button type="button" className="mc-primary" disabled={!dirty||!validShop||stale||!!busy} onClick={()=>void run('save',save)}>{busy==='save'?'Saving…':'Save shop changes'}</button></div></div>}
 </section>
}
