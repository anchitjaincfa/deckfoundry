import {useEffect,useMemo,useRef,useState} from 'react';
import type {Worker} from 'tesseract.js';
import tesseractPackage from 'tesseract.js/package.json';
import {cards} from '../lib/seed';
import {parseStrip,rankCandidates} from '../lib/domain';
import type {Card} from '../lib/types';
import './components.css';

export function imageDimensions(bytes:Uint8Array):{width:number;height:number}{
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const word=(at:number)=>String.fromCharCode(...bytes.subarray(at,at+4));
 function readOrientation(start:number,length:number){
  const end=Math.min(bytes.length,start+length);
  let base=start;
  if(word(base)==='Exif'&&bytes[base+4]===0&&bytes[base+5]===0)base+=6;
  try{
   if(base+8>end)return 1;
   const little=bytes[base]===73&&bytes[base+1]===73;
   if(!little&&!(bytes[base]===77&&bytes[base+1]===77))return 1;
   if(view.getUint16(base+2,little)!==42)return 1;
   const ifd=base+view.getUint32(base+4,little);
   if(ifd<base+8||ifd+2>end)return 1;
   const count=Math.min(view.getUint16(ifd,little),256);
   for(let index=0;index<count;index++){
    const entry=ifd+2+index*12;
    if(entry+12>end)return 1;
    if(view.getUint16(entry,little)===0x0112&&view.getUint16(entry+2,little)===3&&view.getUint32(entry+4,little)===1){
     const orientation=view.getUint16(entry+8,little);
     return orientation>=1&&orientation<=8?orientation:1;
    }
   }
  }catch{}
  return 1;
 }
 let width=0,height=0,orientation=1;
 if(bytes.length>=24&&view.getUint32(0)===0x89504e47&&word(12)==='IHDR'){
  width=view.getUint32(16);height=view.getUint32(20);
  let at=8;
  while(at+12<=bytes.length){
   const length=view.getUint32(at),data=at+8;
   if(data+length+4>bytes.length)break;
   if(word(at+4)==='eXIf')orientation=readOrientation(data,length);
   at=data+length+4;
  }
 }else if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216){
  let at=2;
  while(at+3<bytes.length){
   if(bytes[at++]!==255)continue;
   while(bytes[at]===255)at++;
   const marker=bytes[at++];
   if(marker===217||marker===218)break;
   if(marker===0||marker===1||(marker>=208&&marker<=215))continue;
   if(at+2>bytes.length)break;
   const length=view.getUint16(at);
   if(length<2||at+length>bytes.length)break;
   if(marker===225)orientation=readOrientation(at+2,length-2);
   if(!width&&[192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&length>=7){height=view.getUint16(at+3);width=view.getUint16(at+5)}
   at+=length;
  }
 }else if(bytes.length>=30&&word(0)==='RIFF'&&word(8)==='WEBP'){
  let at=12;
  while(at+8<=bytes.length){
   const kind=word(at),size=view.getUint32(at+4,true),data=at+8;
   if(data+size>bytes.length)break;
   if(kind==='EXIF')orientation=readOrientation(data,size);
   if(kind==='VP8X'&&size>=10){width=Math.max(width,1+bytes[data+4]+(bytes[data+5]<<8)+(bytes[data+6]<<16));height=Math.max(height,1+bytes[data+7]+(bytes[data+8]<<8)+(bytes[data+9]<<16))}
   if(kind==='VP8 '&&size>=10&&bytes[data+3]===157&&bytes[data+4]===1&&bytes[data+5]===42){width=Math.max(width,view.getUint16(data+6,true)&16383);height=Math.max(height,view.getUint16(data+8,true)&16383)}
   if(kind==='VP8L'&&size>=5&&bytes[data]===47){const bits=view.getUint32(data+1,true);width=Math.max(width,1+(bits&16383));height=Math.max(height,1+((bits>>>14)&16383))}
   at=data+size+(size%2);
  }
 }
 if(!width||!height)throw new Error('This photo has an unsupported or damaged image header.');
 if(width*height>20_000_000)throw new Error('Choose a photo below 20 megapixels.');
 return orientation>=5?{width:height,height:width}:{width,height};
}

interface ScannerProps {onConfirm:(cardId:string,quantity:number)=>void;onClose:()=>void}
export default function Scanner({onConfirm,onClose}:ScannerProps){
 const dialog=useRef<HTMLDialogElement>(null);
 const searchInput=useRef<HTMLInputElement>(null);
 const workerRef=useRef<Worker|null>(null);
 const generation=useRef(0);
 const pickSeq=useRef(0);
 const abortRef=useRef<(()=>void)|null>(null);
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
   mounted.current=false;generation.current++;pickSeq.current++;abortRef.current?.();abortRef.current=null;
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
  if(busy)return;
  const picked=++pickSeq.current;
  setError('');setSelected(null);setFile(null);setPreview('');
  if(previewRef.current){URL.revokeObjectURL(previewRef.current);previewRef.current=null}
  if(!next)return;
  if(!['image/jpeg','image/png','image/webp'].includes(next.type)){setError('Choose a JPEG, PNG, or WebP photo.');return}
  if(next.size>10*1024*1024){setError('Choose an image smaller than 10 MB.');return}
  try{
   const dimensions=imageDimensions(new Uint8Array(await next.arrayBuffer()));
   if(!mounted.current||pickSeq.current!==picked)return;
   if(dimensions.width<80||dimensions.height<80){setError('This photo is too small to read.');return}
   if(previewRef.current)URL.revokeObjectURL(previewRef.current);
   const url=URL.createObjectURL(next);previewRef.current=url;
   setFile(next);setPreview(url);setStatus('');
  }catch(cause){if(mounted.current&&pickSeq.current===picked)setError(cause instanceof Error?cause.message:'This image could not be opened. Try another photo or search below.')}
 }
 function cancelScan(){
  generation.current++;abortRef.current?.();abortRef.current=null;void workerRef.current?.terminate();workerRef.current=null;
  setBusy(false);setStatus('Scan stopped. You can search manually.');setProgress(0);
 }
 async function recognize(){
  if(!file||busy)return;
  pickSeq.current++;
  const current=++generation.current;
  const live=()=>mounted.current&&generation.current===current;
  setBusy(true);setError('');setSelected(null);setProgress(0);setStatus('Loading the private, on-device reader…');
  let worker:Worker|null=null;
  let image:ImageBitmap|null=null;
  let canvas:HTMLCanvasElement|null=null;
  const abort=new Promise<never>((_,reject)=>{abortRef.current=()=>reject(new Error('Scan stopped.'))});
  void abort.catch(()=>{});
  let timeout:ReturnType<typeof setTimeout>|undefined;
  try{
   const dimensions=imageDimensions(new Uint8Array(await file.arrayBuffer()));
   const decodeScale=Math.min(1,2000/dimensions.width,3000/dimensions.height);
   image=await createImageBitmap(file,{imageOrientation:'from-image',resizeWidth:Math.max(1,Math.round(dimensions.width*decodeScale)),resizeHeight:Math.max(1,Math.round(dimensions.height*decodeScale)),resizeQuality:'high'});
   if(!live())return;
   if(image.width*image.height>20_000_000)throw new Error('Image is too large.');
   const top=region==='strip'?Math.floor(image.height*.7):0;
   const cropHeight=image.height-top;
   const scale=Math.min(2,2000/image.width,1500/cropHeight);
   canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(cropHeight*scale));
   const context=canvas.getContext('2d');
   if(!context)throw new Error('Image processing is unavailable in this browser.');
   context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
   context.drawImage(image,0,top,image.width,cropHeight,0,0,canvas.width,canvas.height);
   image.close();image=null;
   const {createWorker,PSM}=await import('tesseract.js');
   if(!live())return;
   timeout=setTimeout(()=>{
    if(live()){generation.current++;abortRef.current?.();abortRef.current=null;void workerRef.current?.terminate();workerRef.current=null;setBusy(false);setStatus('Scan stopped. You can search manually.');setProgress(0);setError('The reader timed out. Try a clearer photo or search manually.')}
   },90000);
   const loading=createWorker('eng',1,{
    workerPath:'/ocr/'+tesseractPackage.version+'/worker.min.js',corePath:'/ocr/'+tesseractPackage.version+'/core',langPath:'/ocr/'+tesseractPackage.version+'/lang',workerBlobURL:false,cacheMethod:'none',
    logger:message=>{if(live()){setStatus(message.status==='recognizing text'?'Reading card text…':message.status);setProgress(Math.round(message.progress*100))}},
   });
   void loading.then(value=>{if(!live())void value.terminate()}).catch(()=>{});
   worker=await Promise.race([loading,abort]);
   if(!live()){await worker.terminate();worker=null;return}
   workerRef.current=worker;
   await Promise.race([worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT}),abort]);
   const result=await Promise.race([worker.recognize(canvas),abort]);
   if(!live())return;
   const text=result.data.text.trim().slice(0,4000);
   setSearch(text);setStatus(text?'Review the suggestions below. Nothing has been added yet.':'No text found. Try full-card mode, a clearer photo, or manual search.');
   if(!text)setError('No readable text found. Type the card name or collector number below.');
  }catch(cause){
   if(live())setError(cause instanceof Error?cause.message:'The reader could not finish. Try manual search.');
  }finally{
   if(timeout)clearTimeout(timeout);
   image?.close();
   if(canvas){canvas.width=0;canvas.height=0}
   if(live())abortRef.current=null;
   if(worker){await worker.terminate();if(workerRef.current===worker)workerRef.current=null}
   if(live())setBusy(false);
  }
 }
 function confirm(){
  if(!selected||busy||!Number.isInteger(quantity)||quantity<1||quantity>60)return;
  onConfirm(selected.id,quantity);
  onClose();
 }
 return <dialog ref={dialog} className="sc-dialog" aria-labelledby="sc-title" onClose={()=>{if(mounted.current&&!dialog.current?.open)onClose()}}>
  <div className="sc-heading"><div><span className="sc-eyebrow">COLLECTION READER · EXPERIMENTAL</span><h2 id="sc-title">Find your card.</h2></div><button type="button" className="sc-close" aria-label="Close card scanner" onClick={onClose}>×</button></div>
  <p className="sc-intro">Photograph one card on a plain surface. Keep the bottom collector number sharp and avoid glare. Photos stay in your browser.</p>
  <div className="sc-upload"><label htmlFor="sc-photo"><strong>{preview?'Choose another card photo':'Take or choose a card photo'}</strong><span>JPEG, PNG, WebP · up to 10 MB and 20 MP</span></label><input id="sc-photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{const next=event.currentTarget.files?.[0];event.currentTarget.value='';void pickFile(next)}}/></div>
  {preview&&<div className="sc-photo-area"><img className="sc-preview" src={preview} alt="Your selected card photo"/><div><fieldset className="sc-region"><legend>Read area</legend><label><input type="radio" name="sc-region" checked={region==='strip'} disabled={busy} onChange={()=>setRegion('strip')}/>Bottom collector strip</label><label><input type="radio" name="sc-region" checked={region==='full'} disabled={busy} onChange={()=>setRegion('full')}/>Full card text</label></fieldset><button type="button" className="sc-primary" disabled={busy} onClick={()=>void recognize()}>Read this photo</button>{busy&&<button type="button" className="sc-secondary" onClick={cancelScan}>Stop reading</button>}</div></div>}
  {busy&&<progress className="sc-progress" max="100" value={progress} aria-label="Card recognition progress"/>}
  <p className={status?'sc-status':'sc-sr'} role="status">{status}</p>
  {error&&<p className="sc-error" role="alert">{error}</p>}
  <div className="sc-manual"><label htmlFor="sc-search">Search by name, set code, or collector number</label><input ref={searchInput} id="sc-search" value={search} disabled={busy} placeholder="e.g. Dragapult or TWM 130" maxLength={4000} onChange={event=>{setSearch(event.target.value);setSelected(null)}}/><p>Suggestions cover this app’s curated catalogue. OCR can misread printings; confirm the name, set, and number.</p></div>
  <div className="sc-candidates" role="group" aria-label="Card suggestions">{candidates.map(card=><button type="button" className={'sc-candidate'+(selected?.id===card.id?' sc-selected':'')} key={card.id} aria-pressed={selected?.id===card.id} disabled={busy} onClick={()=>setSelected(card)}>{card.image?<img src={card.image} alt="" loading="lazy"/>:<span className="sc-energy" aria-hidden="true">ϟ</span>}<span><strong>{card.name}</strong><small>{card.setCode} · {card.number}</small></span><span className="sc-check" aria-hidden="true">{selected?.id===card.id?'✓':'+'}</span></button>)}</div>
  {search&&!candidates.length&&<p className="sc-empty">No catalogue match. Try just the card name or its set code and number.</p>}
  <div className="sc-confirm"><label htmlFor="sc-quantity">Copies<input id="sc-quantity" disabled={busy} type="number" min="1" max="60" step="1" value={quantity} onChange={event=>setQuantity(Number(event.target.value))}/></label><button type="button" className="sc-primary" disabled={!selected||busy||!Number.isInteger(quantity)||quantity<1||quantity>60} onClick={confirm}>{selected?'Confirm '+selected.name:'Select a card to confirm'}</button></div>
  <p className="sc-footnote">Recognition is a suggestion, not a verified identification. No card enters your collection until you confirm.</p>
 </dialog>
}
