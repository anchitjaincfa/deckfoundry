import {useEffect,useMemo,useRef,useState} from 'react';
import type {Worker} from 'tesseract.js';
import {cards} from '../lib/seed';
import {parseStrip,rankCandidates} from '../lib/domain';
import type {Card} from '../lib/types';
import './components.css';

interface ScannerProps {onConfirm:(cardId:string,quantity:number)=>void;onClose:()=>void}
export default function Scanner({onConfirm,onClose}:ScannerProps){
 const dialog=useRef<HTMLDialogElement>(null);
 const searchInput=useRef<HTMLInputElement>(null);
 const workerRef=useRef<Worker|null>(null);
 const generation=useRef(0);
 const mounted=useRef(true);
 const previewRef=useRef<string|null>(null);
 const [file,setFile]=useState<File|null>(null);
 const [preview,setPreview]=useState('');
 const [search,setSearch]=useState('');
 const [selected,setSelected]=useState<Card|null>(null);
 const [quantity,setQuantity]=useState(1);
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState(0);
 const [status,setStatus]=useState('');
 const [error,setError]=useState('');
 const [region,setRegion]=useState<'strip'|'full'>('strip');
 useEffect(()=>{
  mounted.current=true;
  const node=dialog.current;
  if(node&&!node.open)node.showModal();
  searchInput.current?.focus();
  return ()=>{
   mounted.current=false;generation.current++;
   if(node?.open)node.close();
   void workerRef.current?.terminate();workerRef.current=null;
   if(previewRef.current)URL.revokeObjectURL(previewRef.current);
  };
 },[]);
 const candidates=useMemo(()=>{
  if(!search.trim())return [] as Card[];
  const ranked=rankCandidates(parseStrip(search.slice(0,4000)),cards).map(x=>x.card);
  const text=search.toLowerCase().trim();
  const direct=cards.filter(c=>c.name.toLowerCase().includes(text)||(c.setCode+' '+c.number).toLowerCase().includes(text)||c.number.replace(/^0+/,'')===text.replace(/^0+/, ''));
  return [...new Map([...direct,...ranked].map(c=>[c.id,c])).values()].slice(0,5);
 },[search]);
 async function pickFile(next?:File){
  setError('');setSelected(null);
  if(!next)return;
  if(!['image/jpeg','image/png','image/webp'].includes(next.type)){setError('Choose a JPEG, PNG, or WebP photo.');return}
  if(next.size>10*1024*1024){setError('Choose an image smaller than 10 MB.');return}
  try{
   const image=await createImageBitmap(next);
   const tooLarge=image.width*image.height>20_000_000;
   const tooSmall=image.width<80||image.height<80;
   image.close();
   if(tooLarge||tooSmall){setError(tooLarge?'Choose a photo below 20 megapixels.':'This photo is too small to read.');return}
   if(!mounted.current)return;
   if(previewRef.current)URL.revokeObjectURL(previewRef.current);
   const url=URL.createObjectURL(next);previewRef.current=url;
   setFile(next);setPreview(url);setStatus('');
  }catch{if(mounted.current)setError('This image could not be opened. Try another photo or search below.')}
 }
 function cancelScan(){
  generation.current++;void workerRef.current?.terminate();workerRef.current=null;
  setBusy(false);setStatus('Scan stopped. You can search manually.');setProgress(0);
 }
 async function recognize(){
  if(!file||busy)return;
  const current=++generation.current;
  const live=()=>mounted.current&&generation.current===current;
  setBusy(true);setError('');setSelected(null);setProgress(0);setStatus('Loading the private, on-device reader…');
  let worker:Worker|null=null;
  let image:ImageBitmap|null=null;
  let timeout:ReturnType<typeof setTimeout>|undefined;
  try{
   image=await createImageBitmap(file);
   if(!live())return;
   if(image.width*image.height>20_000_000)throw new Error('Image is too large.');
   const top=region==='strip'?Math.floor(image.height*.7):0;
   const cropHeight=image.height-top;
   const scale=Math.min(2,2000/image.width,1500/cropHeight);
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(cropHeight*scale));
   const context=canvas.getContext('2d');
   if(!context)throw new Error('Image processing is unavailable in this browser.');
   context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
   context.drawImage(image,0,top,image.width,cropHeight,0,0,canvas.width,canvas.height);
   image.close();image=null;
   const {createWorker,PSM}=await import('tesseract.js');
   if(!live())return;
   timeout=setTimeout(()=>{
    if(live()){generation.current++;void workerRef.current?.terminate();workerRef.current=null;setBusy(false);setError('The reader timed out. Try a clearer photo or search manually.')}
   },90000);
   worker=await createWorker('eng',1,{
    workerPath:'/ocr/worker.min.js',corePath:'/ocr/core',langPath:'/ocr/lang',workerBlobURL:false,cacheMethod:'none',
    logger:message=>{if(live()){setStatus(message.status==='recognizing text'?'Reading card text…':message.status);setProgress(Math.round(message.progress*100))}},
   });
   if(!live()){await worker.terminate();worker=null;return}
   workerRef.current=worker;
   await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
   const result=await worker.recognize(canvas);
   if(!live())return;
   const text=result.data.text.trim().slice(0,4000);
   setSearch(text);setStatus(text?'Review the suggestions below. Nothing has been added yet.':'No text found. Try full-card mode, a clearer photo, or manual search.');
   if(!text)setError('No readable text found. Type the card name or collector number below.');
  }catch(cause){
   if(live())setError(cause instanceof Error?cause.message:'The reader could not finish. Try manual search.');
  }finally{
   if(timeout)clearTimeout(timeout);
   image?.close();
   if(worker){await worker.terminate();if(workerRef.current===worker)workerRef.current=null}
   if(live())setBusy(false);
  }
 }
 function confirm(){
  if(!selected||busy||!Number.isInteger(quantity)||quantity<1||quantity>60)return;
  onConfirm(selected.id,quantity);
  onClose();
 }
 return <dialog ref={dialog} className="sc-dialog" aria-labelledby="sc-title" onCancel={event=>{event.preventDefault();onClose()}}>
  <div className="sc-heading"><div><span className="sc-eyebrow">COLLECTION READER · EXPERIMENTAL</span><h2 id="sc-title">Find your card.</h2></div><button type="button" className="sc-close" aria-label="Close card scanner" onClick={onClose}>×</button></div>
  <p className="sc-intro">Photograph one card on a plain surface. Keep the bottom collector number sharp and avoid glare. Photos stay in your browser.</p>
  <div className="sc-upload"><label htmlFor="sc-photo"><strong>{preview?'Choose another card photo':'Take or choose a card photo'}</strong><span>JPEG, PNG, WebP · up to 10 MB and 20 MP</span></label><input id="sc-photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={busy} onChange={event=>void pickFile(event.target.files?.[0])}/></div>
  {preview&&<div className="sc-photo-area"><img className="sc-preview" src={preview} alt="Your selected card photo"/><div><fieldset className="sc-region"><legend>Read area</legend><label><input type="radio" name="sc-region" checked={region==='strip'} disabled={busy} onChange={()=>setRegion('strip')}/>Bottom collector strip</label><label><input type="radio" name="sc-region" checked={region==='full'} disabled={busy} onChange={()=>setRegion('full')}/>Full card text</label></fieldset><button type="button" className="sc-primary" disabled={busy} onClick={()=>void recognize()}>Read this photo</button>{busy&&<button type="button" className="sc-secondary" onClick={cancelScan}>Stop reading</button>}</div></div>}
  {busy&&<progress className="sc-progress" max="100" value={progress} aria-label="Card recognition progress"/>}
  {status&&<p className="sc-status" role="status">{status}</p>}
  {error&&<p className="sc-error" role="alert">{error}</p>}
  <div className="sc-manual"><label htmlFor="sc-search">Search by name, set code, or collector number</label><input ref={searchInput} id="sc-search" value={search} disabled={busy} placeholder="e.g. Dragapult or TWM 130" maxLength={4000} onChange={event=>{setSearch(event.target.value);setSelected(null)}}/><p>Suggestions cover this app’s curated catalogue. OCR can misread printings; confirm the name, set, and number.</p></div>
  <div className="sc-candidates" aria-label="Card suggestions">{candidates.map(card=><button type="button" className={'sc-candidate'+(selected?.id===card.id?' sc-selected':'')} key={card.id} aria-pressed={selected?.id===card.id} disabled={busy} onClick={()=>setSelected(card)}>{card.image?<img src={card.image} alt="" loading="lazy"/>:<span className="sc-energy" aria-hidden="true">ϟ</span>}<span><strong>{card.name}</strong><small>{card.setCode} · {card.number}</small></span><span className="sc-check" aria-hidden="true">{selected?.id===card.id?'✓':'+'}</span></button>)}</div>
  {search&&!candidates.length&&<p className="sc-empty">No catalogue match. Try just the card name or its set code and number.</p>}
  <div className="sc-confirm"><label htmlFor="sc-quantity">Copies<input id="sc-quantity" type="number" min="1" max="60" step="1" value={quantity} onChange={event=>setQuantity(Number(event.target.value))}/></label><button type="button" className="sc-primary" disabled={!selected||busy||!Number.isInteger(quantity)||quantity<1||quantity>60} onClick={confirm}>{selected?'Confirm '+selected.name:'Select a card to confirm'}</button></div>
  <p className="sc-footnote">Recognition is a suggestion, not a verified identification. No card enters your collection until you confirm.</p>
 </dialog>
}
