import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { controlRoute } from './ControlTransport-v9.mjs';
import { installControlTransport } from './BrowserControl-v8.mjs';

const runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';
const token=randomBytes(32).toString('hex');
const route=controlRoute({pipeName:'workdesk-control-0af24d4f-v8',token,origins:[],runId});
const server=createServer((req,res)=>{void route(req,res).then(handled=>{if(!handled){res.writeHead(404);res.end();}}).catch(()=>{res.destroy();});});
server.requestTimeout=5000;server.headersTimeout=5000;server.maxConnections=4;
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const endpoint=`http://127.0.0.1:${server.address().port}/`;
const originalFetch=globalThis.fetch;
let calls=0;
globalThis.fetch=(url,options)=>{calls++;return originalFetch(url,{...options,headers:{...options.headers,Origin:endpoint.slice(0,-1)}});};
class Controller {stopped=false;busy=false;}
try {
  installControlTransport(Controller,endpoint,token,runId);
  const first=new Controller();
  await first.commit('request.json',new TextEncoder().encode('{"sequence":1}'));
  const file=new URL('./control-http-v9-control-budget-v5--request.json',import.meta.url);
  assert.equal(await readFile(file,'utf8'),'{"sequence":1}');
  const a=new Controller(),b=new Controller();
  await Promise.all([a.commit('request.json',new TextEncoder().encode('a'.repeat(2048))),b.commit('completed.json',new TextEncoder().encode('b'.repeat(2048)))]);
  assert.equal((await readFile(file)).length,2048);
  const before=await readFile(file);
  await assert.rejects(first.commit('request.json',new Uint8Array(2049)));
  assert.deepEqual(await readFile(file),before);
  const count=calls;
  await assert.rejects(first.commit('request.json',new Uint8Array(1)));
  assert.equal(calls,count);
  const response=await originalFetch(new URL('broker-control/request.json',endpoint),{method:'POST',headers:{Origin:endpoint.slice(0,-1),'Content-Type':'application/json','X-Workdesk-Run':runId,'X-Workdesk-Control':'0'.repeat(64)},body:'bad'});
  assert.equal(response.status,403);assert.deepEqual(await readFile(file),before);
  console.log(JSON.stringify({outcome:'PASS',checks:7,diskWritesInBrowser:0}));
} finally {
  globalThis.fetch=originalFetch;
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
}
