import {createServer} from 'node:http';
import handler from '../server/router';
const server=createServer((req,res)=>{void handler(req,res)});
server.listen(3001,'127.0.0.1',()=>console.log('DeckFoundry API listening on 127.0.0.1:3001'));
