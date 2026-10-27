import type {ApiErrorBody} from '../src/lib/types.js';
export class HttpError extends Error {
 public status:number;
 public code:ApiErrorBody['error']['code'];
 public extra:Record<string,unknown>;
 public persist:boolean;
 constructor(status:number,code:ApiErrorBody['error']['code'],message:string,extra:Record<string,unknown>={},persist=false){
  super(message);this.status=status;this.code=code;this.extra=extra;this.persist=persist;
 }
 body():ApiErrorBody & Record<string,unknown>{
  const {details,...extra}=this.extra;
  return {error:{code:this.code,message:this.message,...(details===undefined?{}:{details})},...extra};
 }
}
export function fail(status:number,code:ApiErrorBody['error']['code'],message:string):never{throw new HttpError(status,code,message)}
