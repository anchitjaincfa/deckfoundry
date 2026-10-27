import pg from 'pg';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
try{await pool.query("CREATE ROLE df_ci_app LOGIN PASSWORD 'ci-runtime-isolated'");await pool.query('GRANT USAGE ON SCHEMA public TO df_ci_app');await pool.query('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO df_ci_app');await pool.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO df_ci_app');await pool.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');console.log('Isolated CI runtime DML role prepared.')}finally{await pool.end()}
