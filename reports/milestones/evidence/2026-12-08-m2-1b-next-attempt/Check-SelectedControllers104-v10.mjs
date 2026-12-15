import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import vm from 'node:vm';

const endpoint=process.env.WORKDESK_TEST_ENDPOINT;
const token=process.env.WORKDESK_CONTROL_TOKEN;
const runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';
const root=`C:\\Users\\sifat\\AppData\\Local\\Temp\\workdesk-m2-1b-browser-${runId}\\probe`;
const origin=new URL(endpoint).origin;
let checks=0;
const page=await fetch(new URL('page.html',endpoint));
assert.equal(page.status,200);
assert.match(page.headers.get('content-security-policy'),/connect-src 'self';/);checks++;
const target=await fetch(new URL('no-wasm.html',endpoint));
assert.match(target.headers.get('content-security-policy'),/connect-src 'none';/);
assert.ok(!target.headers.get('content-security-policy').includes('wasm-unsafe-eval'));checks++;
const ordinary=await (await fetch(new URL('page.js',endpoint))).text();
for(const variant of ['ordinary','normal','no-rng','no-wasm']) {
  const extension=variant!=='ordinary';
  const source=extension?await readFile(join(root,`extension-broker104-${variant}`,'page.js'),'utf8'):ordinary;
  assert.doesNotMatch(source,/createWritable|createSyncAccessHandle|\.truncate\(/);checks++;
  if(extension) {
    const manifest=JSON.parse(await readFile(join(root,`extension-broker104-${variant}`,'manifest.json'),'utf8'));
    assert.match(manifest.content_security_policy.extension_pages,/connect-src http:\/\/127\.0\.0\.1:\*;/);
    assert.equal(manifest.content_security_policy.extension_pages.includes('wasm-unsafe-eval'),variant!=='no-wasm');checks++;
  }
  const boundary=source.indexOf('// dist-page/shared/protocol.js');
  assert.ok(boundary>0);
  const currentOrigin=extension?'chrome-extension:'+'/'+'/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa':origin;
  const context=vm.createContext({TextEncoder,URL,URLSearchParams,AbortSignal,performance,setTimeout,
    location:{hash:'#'+new URLSearchParams({broker:endpoint,capability:token}),pathname:'/page.html'},
    history:{replaceState(){}},fetch:(url,options)=>fetch(url,{...options,headers:{...options.headers,Origin:currentOrigin}})});
  vm.runInContext(source.slice(0,boundary)+'\nglobalThis.clientType=ControllerBrokerV5;',context);
  const client=new context.clientType({}, {version:5,runId,controlBytes:2048,transientBytes:2048,totalMaximum:3054596,funded:true},runId);
  await client.writeControl('request.json',{version:1,runId,sequence:1,kind:'operation',caseId:'bridge-handshake',status:'request'});
  await client.writeControl('completed.json',{version:1,runId,sequence:1,kind:'operation',caseId:'bridge-handshake',status:'pass'});
  checks+=2;
}
const refused=await fetch(new URL('broker-control/request.json',endpoint),{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Workdesk-Control':'0'.repeat(64),'X-Workdesk-Run':runId},body:'not accepted'});
assert.equal(refused.status,403);checks++;
console.log(JSON.stringify({outcome:'PASS',checks,controllerSources:4,browserStarted:false}));
