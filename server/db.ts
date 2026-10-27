import {Pool, type PoolClient} from 'pg';
let cached:Pool|undefined;
export function getPool():Pool {
 const connectionString=process.env.APP_DATABASE_URL || process.env.DATABASE_URL;
 if(!connectionString)throw new Error('Database is not configured');
 if(!cached){
  cached=new Pool({connectionString,max:1,idleTimeoutMillis:10000,connectionTimeoutMillis:15000,statement_timeout:15000});
  cached.on('error',()=>{console.error('DeckFoundry database idle connection lost')});
 }
 return cached;
}
export async function transaction<T>(pool:Pool,fn:(client:PoolClient)=>Promise<T>):Promise<T>{
 const c=await pool.connect();
 let releaseError:Error|undefined;
 try {await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result}
 catch(e){
  const persist=!!(e && typeof e==='object' && 'persist' in e && e.persist===true);
  try{
   await c.query(persist?'COMMIT':'ROLLBACK');
  }catch(cleanup){
   releaseError=cleanup instanceof Error?cleanup:new Error('Transaction cleanup failed');
   if(persist)throw releaseError;
  }
  throw e;
 }finally{c.release(releaseError)}
}
