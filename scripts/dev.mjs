import {spawn} from 'node:child_process';
const processes=[spawn('npx',['tsx','scripts/serve-api.ts'],{stdio:'inherit'}),spawn('npx',['vite','--host','0.0.0.0'],{stdio:'inherit'})];
for(const p of processes)p.on('exit',code=>{for(const other of processes)if(other!==p)other.kill();process.exit(code||0)});
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{for(const p of processes)p.kill();process.exit(0)});
