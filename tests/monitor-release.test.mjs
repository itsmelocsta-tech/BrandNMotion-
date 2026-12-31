import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
async function run(broken){
 const server=createServer((req,res)=>{
  if(req.url==='/'){res.end('BrandNMotion');return;}
  res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','private, no-store');
  if(req.url==='/api/session'){res.end(JSON.stringify({configured:true,authenticated:false}));return;}
  res.statusCode=broken&&req.url==='/api/engines'?200:401;res.end(JSON.stringify({error:'Sign in'}));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  return await new Promise((resolve,reject)=>{const p=spawn(process.execPath,['scripts/monitor-release.mjs'],{env:{...process.env,BNM_MONITOR_TEST:'1',BNM_MONITOR_ORIGIN:'http://127.0.0.1:'+server.address().port},stdio:'ignore'});p.on('error',reject);p.on('exit',resolve);});
 }finally{await new Promise(r=>server.close(r));}
}
test('monitor passes secure unauthenticated response contract',async()=>assert.equal(await run(false),0));
test('monitor fails when a protected endpoint becomes public',async()=>assert.notEqual(await run(true),0));
