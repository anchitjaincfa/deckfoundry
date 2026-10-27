import pg from 'pg';
const pool=new pg.Pool({connectionString:process.env.APP_DATABASE_URL,max:1});
try{await pool.query('SELECT 1');let denied=false;try{await pool.query('CREATE TABLE public.df_runtime_privilege_probe(id integer)')}catch(e:any){if(e.code==='42501')denied=true;else throw e}if(!denied){await pool.query('DROP TABLE IF EXISTS public.df_runtime_privilege_probe');throw new Error('Runtime role unexpectedly has DDL permission')}console.log('Runtime DML role connects, public CREATE TABLE correctly denied.')}finally{await pool.end()}
