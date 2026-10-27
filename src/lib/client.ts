import type {Access} from './types';
export class ApiError extends Error {status:number;data:any;constructor(status:number,data:any){super(data?.error?.message||'The request could not be completed.');this.status=status;this.data=data;}}
export async function api<T>(action:string,body?:unknown,access?:Access|null,query:Record<string,string>={}):Promise<T>{
 const params=new URLSearchParams({action,...query});
 const response=await fetch('/api/index?'+params,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(access?{Authorization:'Bearer '+access.token}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 let result:any;try{result=await response.json()}catch{throw new ApiError(response.status,{error:{message:'The service is unavailable. Your local draft is safe.'}})}
 if(!response.ok)throw new ApiError(response.status,result);return result as T;
}
export function download(name:string,text:string,mime='application/json'){const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
