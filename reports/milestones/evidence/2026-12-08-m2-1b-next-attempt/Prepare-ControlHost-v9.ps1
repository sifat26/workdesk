$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'ControlRouting-v8.ps1')
$p=New-Object 'Collections.Generic.Dictionary[string,long]'
$p.Add('Host.control-v9.mjs',12288);$p.Add('control-host-sources-v9.json',8192);$p.Add('control-host-prepare-stop-v9.json',1024)
$store=[WorkDeskBrokerV5]::new($here,$p,21504L,'control-host-prepare-stop-v9.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
function Once([string]$Text,[string]$Old,[string]$New){if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw 'Host source boundary changed'};$Text.Replace($Old,$New)}
try {
    $store.RequireFullReservation()
    $text=[IO.File]::ReadAllText((Join-Path $here 'Host.budget-v6.mjs'))
    $text=Once $text "import { createServer } from 'node:http';" @'
import { createServer } from 'node:http';
import { controlRoute } from './ControlTransport-v9.mjs';
const controlToken=process.env.WORKDESK_CONTROL_TOKEN;
const controlOrigins=JSON.parse(process.env.WORKDESK_CONTROL_ORIGINS ?? 'null');
if (!Array.isArray(controlOrigins) || controlOrigins.some(origin=>!/^chrome-extension:\/\/[a-p]{32}$/.test(origin))) throw new Error('exact-extension-origins-required');
const handleControl=controlRoute({pipeName:'workdesk-control-0af24d4f-v8',token:controlToken,origins:controlOrigins,runId:'0af24d4f-aa30-4657-bfc1-134a9784efbf'});
delete process.env.WORKDESK_CONTROL_TOKEN;
delete process.env.WORKDESK_CONTROL_ORIGINS;
'@
    $text=Once $text "    if (name === 'page.js') bytes = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'controller-ordinary-budget-v6.js'));" @'
    if (name === 'page.js') {
        const home=dirname(fileURLToPath(import.meta.url));
        let source=readFileSync(join(home,'controller-ordinary-budget-v6.js'),'utf8');
        const start=source.indexOf('  async commit(name, bytes) {');
        const end=source.indexOf('  async exportResult(kind, value) {',start);
        if(start<0 || end<=start) throw new Error('controller-source-boundary');
        source=source.slice(0,start)+source.slice(end);
        const transport=readFileSync(join(home,'BrowserControl-v8.mjs'),'utf8').replace('export function','function');
        const binding="\nconst connection=new URLSearchParams(location.hash.slice(1));\ninstallControlTransport(ControllerBrokerV5,connection.get('broker'),connection.get('capability'),'0af24d4f-aa30-4657-bfc1-134a9784efbf');\nhistory.replaceState(null,'',location.pathname);\n";
        if(source.split('var evidenceLease;').length!==2) throw new Error('controller-init-boundary');
        source=source.replace('var evidenceLease;',transport+binding+'var evidenceLease;');
        if(/createWritable|createSyncAccessHandle|\.truncate\(/.test(source)) throw new Error('browser-writer-bypass');
        bytes=Buffer.from(source);
    }
'@
    $text=Once $text 'const server = createServer((request, response) => {' @'
const server = createServer(async (request, response) => {
    if (request.url?.startsWith('/broker-control/')) {
        try {await handleControl(request,response);}
        catch {if(!response.headersSent){response.writeHead(500);response.end();}else response.destroy();}
        return;
    }
'@
    $text=Once $text "response.setHeader('Content-Security-Policy', asset?.csp ?? policy);" @'
response.setHeader('Content-Security-Policy', path==='/page.html' ? asset.csp.replace("connect-src 'none'", "connect-src 'self'") : (asset?.csp ?? policy));
'@
    $store.WriteUtf8('Host.control-v9.mjs',$text)
    $sources=@()
    foreach($n in @('Host.control-v9.mjs','ControlTransport-v9.mjs','BrowserControl-v8.mjs','ControlRouting-v8.ps1','Test-ControlRouting-v9.ps1','Test-ControlHttp-v9.mjs')){
        $sources+=,[pscustomobject]@{name=$n;bytes=(Get-Item (Join-Path $here $n)).Length;sha256=(Get-FileHash (Join-Path $here $n)).Hash.ToLowerInvariant()}
    }
    $store.WriteUtf8('control-host-sources-v9.json',(([ordered]@{sources=$sources;runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';controllerFilesCopied=$false;runtimeSelected=$false;extensionManifestChanged=$false;browserStarted=$false}|ConvertTo-Json -Depth 5 -Compress)+"`n"))
} finally {$store.Dispose()}
