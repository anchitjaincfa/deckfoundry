import type {IncomingMessage,ServerResponse} from 'node:http';
import {Service} from './service.js';
import {getPool} from './db.js';
import {HttpError} from './errors.js';
export interface ApiRequest extends IncomingMessage {body?:unknown}
const READ=new Set(['health','shop.get','player.get','request.list','cleanup']);
const WRITE=new Set(['player.create','player.save','player.rotate','shop.create','shop.save','shop.rotate','quote.create','request.create','request.transition']);
const MAX=200*1024;
async function readBody(req:ApiRequest):Promise<unknown>{
 if(Number(req.headers['content-length']||0)>MAX)throw new HttpError(413,'quota','Request body exceeds 200 KB');
 let supplied:unknown;
 try{supplied=req.body}catch{throw new HttpError(400,'invalid','Invalid JSON body')}
 if(supplied!==undefined){
  const raw=typeof supplied==='string'?supplied:JSON.stringify(supplied);
  if(Buffer.byteLength(raw)>MAX)throw new HttpError(413,'quota','Request body exceeds 200 KB');
  if(typeof supplied==='string'){try{return JSON.parse(raw)}catch{throw new HttpError(400,'invalid','Invalid JSON body')}}
  return supplied;
 }
 let size=0;const chunks:Buffer[]=[];
 for await(const piece of req){const b=Buffer.isBuffer(piece)?piece:Buffer.from(piece);size+=b.length;if(size>MAX)throw new HttpError(413,'quota','Request body exceeds 200 KB');chunks.push(b)}
 const text=Buffer.concat(chunks).toString('utf8');
 if(!text)return {};
 try{return JSON.parse(text)}catch{throw new HttpError(400,'invalid','Invalid JSON body')}
}
export function createHandler(service:Service){
 return async function handler(req:ApiRequest,res:ServerResponse){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const url=new URL(req.url||'/','https://deckfoundry.invalid'),action=url.searchParams.get('action')||'';
  const send=(status:number,value:unknown)=>{res.statusCode=status;res.end(JSON.stringify(value))};
  try{
   if(!READ.has(action)&&!WRITE.has(action))throw new HttpError(404,'not_found','Unknown action');
   if((READ.has(action)&&req.method!=='GET')||(WRITE.has(action)&&req.method!=='POST')){res.setHeader('Allow',READ.has(action)?'GET':'POST');throw new HttpError(405,'invalid','Incorrect HTTP method')}
   if(req.method==='POST'&&!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw new HttpError(415,'invalid','Use application/json');
   const header=req.headers.authorization||'';
   const token=header.startsWith('Bearer ')?header.slice(7):'';
   const query=Object.fromEntries(url.searchParams.entries());
   const body=req.method==='POST'?await readBody(req):undefined;
   const forwarded=process.env.VERCEL?req.headers['x-real-ip']:undefined;
   const ip=typeof forwarded==='string'?forwarded:req.socket.remoteAddress||'unknown';
   const result=await service.execute(action,body,token,query,{ip});
   if(action==='shop.get'){
    const etag='"'+result.shop.id+'-'+result.shop.revision+'-'+Date.parse(result.shop.expiresAt)+'"';
    res.setHeader('ETag',etag);
    res.setHeader('Cache-Control','public,max-age=0,s-maxage=10,stale-while-revalidate=20');
    if(req.headers['if-none-match']===etag){res.statusCode=304;res.end();return}
   }
   send(200,result);
  }catch(error){
   if(error instanceof HttpError){send(error.status,error.body());return}
   const code=error&&typeof error==='object'&&'code'in error?String(error.code):'unknown';
   console.error('DeckFoundry API failure',{action,code});
   send(503,{error:{code:'unavailable',message:'The service is temporarily unavailable. Please try again'}});
  }
 };
}
let current:ReturnType<typeof createHandler>|undefined;
export default async function handler(req:ApiRequest,res:ServerResponse){
 try{current??=createHandler(new Service(getPool()));await current(req,res)}
 catch{res.statusCode=503;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify({error:{code:'unavailable',message:'The service is not configured'}}))}
}
