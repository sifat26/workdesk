import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyIdentity, bootstrapRoute, endpoint, controllerCsp } from './BrowserIdentity104-v11.mjs';
import { installControlTransport } from './BrowserControl-v8.mjs';
const home=dirname(fileURLToPath(import.meta.url));
const id='a'.repeat(32), origin='chrome-extension://'+id;
const fixtures={normal:{path:'C:\\owned\\extension-broker104-normal',manifest:{manifest_version:3,version:'0.0.1'}}};
const entry={path:fixtures.normal.path,state:1,location:4,manifest:{version:'0.0.1',manifest_version:3}};
const doc=e=>({extensions:{settings:{[id]:e}}});
let checks=0, files=0;
function check(fn){fn();checks++;}
const verify=(e=entry,o=origin,v='normal',callback=()=>files++)=>verifyIdentity(o,v,[doc(e)],fixtures,callback);
check(()=>assert.equal(verify().extensionId,id));
check(()=>assert.equal(files,1));
for(const e of [{...entry,path:'C:\\other'}, {...entry,state:0},{...entry,location:1},
 {...entry,disable_reasons:[1]},{...entry,manifest:{manifest_version:2}}])check(()=>assert.throws(()=>verify(e)));
check(()=>assert.throws(()=>verify(entry,'chrome-extension://'+'q'.repeat(32))));
check(()=>assert.throws(()=>verify(entry,origin,'no-wasm')));
check(()=>assert.throws(()=>verify(entry,origin,'normal',()=>{throw new Error('changed bytes')})));
check(()=>assert.throws(()=>verifyIdentity(origin,'normal',[],fixtures,()=>{})));
check(()=>assert.throws(()=>verifyIdentity(origin,'normal',[{extensions:{settings:{[id]:entry,['b'.repeat(32)]:entry}}}],fixtures,()=>{})));
const token=process.env.WORKDESK_CONTROL_TOKEN ?? '1'.repeat(64);delete process.env.WORKDESK_CONTROL_TOKEN;
const origins=[],records=[];
const route=bootstrapRoute({token,origins,identity:(o,v)=>verifyIdentity(o,v,[doc(entry)],fixtures,()=>{}),record:v=>records.push(v)});
function request(o=origin,path='/broker-bootstrap/normal',extra={}) {
 let status,body='';const headers={};
 const response={setHeader:(k,v)=>headers[k]=v,writeHead:v=>status=v,end:v=>body=v??''};
 route({url:path,method:'POST',headers:{origin:o,host:'127.0.0.1:14795','content-length':'0'},socket:{localPort:14795,remoteAddress:'127.0.0.1'},...extra},response);
 return {status,body,headers};
}
check(()=>assert.equal(request('https://untrusted.example').status,403));
check(()=>assert.equal(request(origin,'/broker-bootstrap/normal?extra=1').status,403));
check(()=>assert.equal(request(origin,undefined,{socket:{localPort:14796,remoteAddress:'127.0.0.1'}}).status,403));
check(()=>{const result=request();assert.equal(result.status,200);assert.equal(JSON.parse(result.body).token,token);assert.equal(result.headers['Cache-Control'],'no-store')});
check(()=>assert.equal(request().status,409));
check(()=>assert.equal(origins[0],origin));
check(()=>assert.ok(!JSON.stringify(records).includes(token)));
check(()=>assert.ok(controllerCsp.includes('14795/broker-control/')&&!controllerCsp.includes(':*')));
check(()=>assert.ok(!readFileSync(join(home,'ControllerBootstrap104-v11.txt'),'utf8').includes('location.hash')));

if(process.env.WORKDESK_TEST_HOST==='1') {
 // Real selected host -> native pipe -> the same broker -> native deadline.
 const head=await fetch(endpoint+'page.html',{method:'HEAD'});
 check(()=>assert.equal(head.status,200));
 check(()=>assert.ok(head.headers.get('Content-Security-Policy').includes('14795/broker-control/')));
 const boot=await fetch(endpoint+'broker-bootstrap/ordinary',{method:'POST',headers:{Origin:endpoint.slice(0,-1)}});
 check(()=>assert.equal(boot.status,200));
 const connection=await boot.json();
 class Controller{constructor(){this.busy=false;this.stopped=false;}}
 installControlTransport(Controller,connection.endpoint,connection.token,connection.runId);connection.token=null;
 const controller=new Controller();
 const originalFetch=globalThis.fetch;
 globalThis.fetch=(url,options)=>originalFetch(url,{...options,headers:{...options.headers,Origin:endpoint.slice(0,-1)}});
 const control=process.env.WORKDESK_TEST_CONTROL;
 const wait=async (seq,status)=>{
  const start=Date.now();
  while(Date.now()-start<2000){try{const ack=JSON.parse(readFileSync(join(control,'armed.json'),'utf8'));if(ack.sequence===seq&&ack.status===status)return}catch{}
   await new Promise(resolve=>setTimeout(resolve,5));}
  throw new Error('native-test-ack-timeout');
 };
 for(const [index,caseId] of ['bridge-handshake','mv3-natural-begin','mv3-natural-wake','mv3-natural-kat'].entries()){
  const record={version:1,runId:connection.runId,sequence:index+1,kind:'operation',caseId,status:'request'};
  await controller.commit('request.json',new TextEncoder().encode(JSON.stringify(record)));
  await wait(index+1,'armed');record.status='pass';
  await controller.commit('completed.json',new TextEncoder().encode(JSON.stringify(record)));
  await wait(index+1,'accepted');checks++;
 }
 globalThis.fetch=originalFetch;
}
process.stdout.write(JSON.stringify({outcome:'PASS',assertions:checks,identity:'SYNTHETIC VERIFICATION ONLY',realIdentity:'PENDING BROWSER',extensionLoading:'PENDING BROWSER',lifecycleAcceptance:'PENDING BROWSER'}),()=>process.exit(0));
