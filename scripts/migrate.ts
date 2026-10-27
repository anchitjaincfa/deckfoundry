import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Pool} from 'pg';
export async function migrate(connectionString=process.env.MIGRATION_DATABASE_URL||process.env.DATABASE_URL){
 if(!connectionString)throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL is required');
 const pool=new Pool({connectionString,max:1,connectionTimeoutMillis:15000});
 const c=await pool.connect();
 try{
  await c.query('SELECT pg_advisory_lock(31415926)');
  await c.query('CREATE TABLE IF NOT EXISTS df_schema_migrations(version text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now())');
  const dir=new URL('../migrations/',import.meta.url);
  for(const file of (await readdir(dir)).filter(x=>/^\d+.*\.sql$/.test(x)).sort()){
   const existing=await c.query('SELECT 1 FROM df_schema_migrations WHERE version=$1',[file]);if(existing.rows[0])continue;
   await c.query('BEGIN');
   try{
    await c.query(await readFile(new URL(file,dir),'utf8'));
    await c.query('INSERT INTO df_schema_migrations(version) VALUES($1)',[file]);
    await c.query('COMMIT');
    console.log('Applied migration',file);
   }catch(e){await c.query('ROLLBACK');throw e}
  }
 }finally{await c.query('SELECT pg_advisory_unlock(31415926)');c.release();await pool.end()}
}
if(process.argv[1]===fileURLToPath(import.meta.url))migrate().catch(()=>{console.error('Migration failed; check database permissions and connectivity');process.exitCode=1});
