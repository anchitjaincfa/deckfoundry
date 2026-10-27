import {getPool} from '../server/db';
import {Service} from '../server/service';
const pool=getPool();
try{console.log(await new Service(pool).purge())}finally{await pool.end()}
