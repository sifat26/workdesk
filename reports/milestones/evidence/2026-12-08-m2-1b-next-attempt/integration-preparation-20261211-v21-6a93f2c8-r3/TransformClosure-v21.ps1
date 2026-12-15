# Pure finite text transformations. Generated JavaScript/native/candidate code is never evaluated.
function Convert-JsLiteral21([string]$Text) {
 $sb=New-Object Text.StringBuilder;$null=$sb.Append('"')
 foreach($ch in $Text.ToCharArray()) {
  switch([int]$ch) {
   34 {$null=$sb.Append('\"');break};92 {$null=$sb.Append('\\');break}
   8 {$null=$sb.Append('\b');break};9 {$null=$sb.Append('\t');break};10 {$null=$sb.Append('\n');break}
   12 {$null=$sb.Append('\f');break};13 {$null=$sb.Append('\r');break}
   default {if([int]$ch -lt 32){$null=$sb.Append(('\u{0:x4}' -f [int]$ch))}else{$null=$sb.Append($ch)}}
  }
 }
 $null=$sb.Append('"');$sb.ToString()
}
function Set-UniqueText21([ref]$Text,[string]$Before,[string]$After) {
 if([regex]::Matches($Text.Value,[regex]::Escape($Before)).Count -ne 1){throw 'closure-transform-boundary'}
 $Text.Value=$Text.Value.Replace($Before,$After)
}
function Assert-TransformProof21($Expected,[string]$Evidence,[string]$Preparation) {
 $actual=Get-TransformClosure21 $Evidence $Preparation
 if(($actual|ConvertTo-Json -Depth 12 -Compress) -cne ($Expected|ConvertTo-Json -Depth 12 -Compress)){throw 'transformation-proof-mismatch'}
}
function Get-TransformClosure21([string]$Evidence,[string]$Preparation) {
 $utf8=New-Object Text.UTF8Encoding($false,$true);$rows=New-Object Collections.ArrayList
 function Read21([string]$Name,[bool]$Fresh=$false) {
  $root=if($Fresh){$Preparation}else{$Evidence};[IO.File]::ReadAllText((Join-Path $root $Name))
 }
 function Record21([string]$Name,[string]$Text,[string[]]$Inputs,[string]$Consumer) {
  $bytes=$utf8.GetBytes($Text)
  $null=$rows.Add([ordered]@{output=$Name;bytes=$bytes.Length;sha256=Get-IntegrationHash21 $bytes;inputs=$Inputs;consumer=$Consumer;encoding='UTF8-no-BOM';evaluated=$false})
 }
 $broker=Read21 'OutputBroker-integrated-v6.cs'
 Set-UniqueText21 ([ref]$broker) 'public const long Cap=100663296, Reserve=5242880, Maximum=3054596;' 'public const long Cap=109051904, Reserve=5242880, Maximum=3054596;'
 Record21 'broker104-compiled-text' $broker @('OutputBroker-integrated-v6.cs','Runtime104-v21.ps1') 'Runtime104-v21.ps1'
 $pipe=Read21 'CapturePipe-v5.cs'
 $pipe=$pipe.Replace('WorkDeskCapturePipeV5','WorkDeskControlPipeV8').Replace('262144','2048')
 Set-UniqueText21 ([ref]$pipe) 'GetMethod("Write").Invoke(broker,new object[]{name,bytes})' 'GetMethod("WriteControl").Invoke(broker,new object[]{"control-budget-v5\\"+name,bytes})'
 Record21 'control-pipe-compiled-text' $pipe @('CapturePipe-v5.cs','ControlRouting-v21.ps1') 'Initialize-ControlPipeV8'
 $deadline=Read21 'Deadline.integrated-v5.cs'
 $gate=@'
if(caseId!="bridge-handshake" && !events.Exists(e=>e.CaseId=="bridge-handshake" && e.Name=="completion-before-deadline"))
throw new IOException("Real native browser handshake required before dispatch");
int bound = Bound(kind);
'@
 Set-UniqueText21 ([ref]$deadline) 'int bound = Bound(kind);' $gate
 Record21 'deadline104-transformed-text' $deadline @('Deadline.integrated-v5.cs','Deadline104-v21.ps1') 'Get-DeadlineSource104'
 $runner='runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
 $native=Read21 ($runner+'\Job.error5-diagnostic-v1.cs');$operator=Read21 ($runner+'\Operator.cs');$socket=Read21 ($runner+'\SocketOwnership.cs')
 $strip='(?m)^using [A-Za-z0-9_.]+;'
 $combined="using System.Web.Script.Serialization;using System.Windows.Forms;`n"+$native+"`n"+($deadline -replace $strip,'')+"`n"+($operator -replace $strip,'')+"`n"+($socket -replace $strip,'')
 Record21 'candidate-native-compiled-text' $combined @(($runner+'\Job.error5-diagnostic-v1.cs'),'Deadline.integrated-v5.cs',($runner+'\Operator.cs'),($runner+'\SocketOwnership.cs'),'Browser104-v21.pending.txt','Deadline104-v21.ps1') 'candidate dormant Add-Type'
 $pre=Read21 'Preflight-Browser104-v21.ps1' $true;$verifier=Read21 'Verify-Workspace-v21.pending.txt' $true
 $verifier=$verifier.Replace('$here=Split-Path -Parent $MyInvocation.MyCommand.Path',('$here='''+(Join-Path $Evidence $runner)+''''))
 $verifier=$verifier.Replace('$session=New-Object WorkDeskReadOnlyProcess+Session(5000)', '$processSnapshot=@(Get-CimInstance Win32_Process -Property ProcessId,CreationDate,CommandLine,ExecutablePath -OperationTimeoutSec 3 -ErrorAction Stop);$session=New-Object WorkDeskReadOnlyProcess+Session(5000)')
 $verifier=$verifier.Replace("@(Get-CimInstance Win32_Process -Filter ('ProcessId = '+[uint32]`$identity.pid) -Property ProcessId,CreationDate -OperationTimeoutSec 3 -ErrorAction Stop)",'@($processSnapshot | Where-Object ProcessId -EQ ([uint32]$identity.pid))')
 $opening='$extend=@'+"'`n";$start=$pre.IndexOf($opening)
 if($start -lt 0){throw 'preflight-extension-boundary'};$start+=$opening.Length;$end=$pre.IndexOf("`n'@",$start)
 if($end -lt $start){throw 'preflight-extension-end'};$extend=$pre.Substring($start,$end-$start)
 $needle='    if($m.runId -cne $run';$position=$verifier.IndexOf($needle)
 if($position -lt 0){throw 'preflight-insertion-boundary'};$verifier=$verifier.Insert($position,$extend+"`n")
 Record21 'native-preflight-evaluated-text' $verifier @('Verify-Workspace-v21.pending.txt','Preflight-Browser104-v21.ps1','browser104-v21-selection.json') 'preflight dormant ScriptBlock'
 # Exact finite port of the inspected wrapper; record static equivalence, not runtime validation.
 $hostText=Read21 'Host.control-v9.mjs'
 Set-UniqueText21 ([ref]$hostText) "const controlOrigins=JSON.parse(process.env.WORKDESK_CONTROL_ORIGINS ?? 'null');" 'const controlOrigins=[];'
 $transportUri=([uri](Join-Path $Evidence 'ControlTransport-v9.mjs')).AbsoluteUri
 $identityUri=([uri](Join-Path $Evidence 'BrowserIdentity104-v11.mjs')).AbsoluteUri
 $selectionPath=Join-Path $Preparation 'browser104-v21-selection.json'
 $imports='import { controlRoute } from '+(Convert-JsLiteral21 $transportUri)+";`n"+'import { ownedIdentityReader, bootstrapRoute } from '+(Convert-JsLiteral21 $identityUri)+";`n"+'const selection=JSON.parse(readFileSync('+(Convert-JsLiteral21 $selectionPath)+",'utf8'));`n"+"const publicIdentities=[];`nconst identity=ownedIdentityReader(selection.profile,selection.fixtures);`n"
 Set-UniqueText21 ([ref]$hostText) "import { controlRoute } from './ControlTransport-v9.mjs';" $imports
 Set-UniqueText21 ([ref]$hostText) 'delete process.env.WORKDESK_CONTROL_ORIGINS;' "delete process.env.WORKDESK_CONTROL_ORIGINS;`nconst bootstrap=bootstrapRoute({token:controlToken,origins:controlOrigins,identity,record:value=>publicIdentities.push(value)});"
 Set-UniqueText21 ([ref]$hostText) "    if (request.url?.startsWith('/broker-control/')) {" "    if (bootstrap(request,response)) return;`n    if (request.url?.startsWith('/broker-control/')) {"
 $bootstrap=(Read21 'ControllerBootstrap104-v11.txt').Trim()
 $start=$hostText.IndexOf('const connection=new URLSearchParams(location.hash.slice(1));')
 $endText="history.replaceState(null,'',location.pathname);";$end=$hostText.IndexOf($endText,$start)
 if($start -lt 0 -or $end -lt $start){throw 'host-controller-boundary'}
 $escaped=$bootstrap.Replace('\','\\').Replace('"','\"').Replace("`n",'\n')
 $hostText=$hostText.Substring(0,$start)+$escaped+$hostText.Substring($end+$endText.Length)
 Set-UniqueText21 ([ref]$hostText) 'server.listen(0,' 'server.listen(14795,'
 Set-UniqueText21 ([ref]$hostText) 'const evidence = dirname(fileURLToPath(import.meta.url));' 'const evidence = selection.session;'
 Set-UniqueText21 ([ref]$hostText) '{ pid: process.pid, closed: !error, requests }' '{ pid: process.pid, closed: !error, requests, identities:publicIdentities }'
 $beforeCsp=@'
path==='/page.html' ? asset.csp.replace("connect-src 'none'", "connect-src 'self'")
'@
 $afterCsp=@'
path==='/page.html' ? asset.csp.replace("connect-src 'none'", "connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/")
'@
 Set-UniqueText21 ([ref]$hostText) $beforeCsp $afterCsp
 $hostText=$hostText.Replace('dirname(fileURLToPath(import.meta.url))',(Convert-JsLiteral21 $Evidence))
 Set-UniqueText21 ([ref]$hostText) 'requests.push({ method, path:' "requests.push({ method: ['GET','HEAD'].includes(method) ? method : 'rejected-method', path:"
 $hostText=$hostText.Replace('import.meta.url',(Convert-JsLiteral21 (([uri](Join-Path $Preparation 'Host.browser104-v21.mjs')).AbsoluteUri)))
 Record21 'host-data-url-module-text' $hostText @('Host.control-v9.mjs','Host.browser104-v21.mjs','ControllerBootstrap104-v11.txt','browser104-v21-selection.json') 'host dormant data URL import'
 $controller=Read21 'controller-ordinary-budget-v6.js';$transport=Read21 'BrowserControl-v8.mjs'
 $start=$controller.IndexOf('  async commit(name, bytes) {');$end=$controller.IndexOf('  async exportResult(kind, value) {',$start)
 if($start -lt 0 -or $end -le $start){throw 'controller-writer-boundary'}
 $controller=$controller.Substring(0,$start)+$controller.Substring($end)
 if([regex]::Matches($transport,'export function').Count -ne 1){throw 'transport-export-boundary'}
 $transport=$transport.Replace('export function','function')
 $hostController=$controller
 Set-UniqueText21 ([ref]$hostController) 'var evidenceLease;' ($transport+"`n"+$bootstrap+"`nvar evidenceLease;")
 if($hostController -match 'createWritable|createSyncAccessHandle|\.truncate\('){throw 'browser-write-bypass'}
 Record21 'host-served-page-controller-text' $hostController @('controller-ordinary-budget-v6.js','BrowserControl-v8.mjs','ControllerBootstrap104-v11.txt','Host.control-v9.mjs','Host.browser104-v21.mjs') 'host page.js response'
 $binding=@'
const connection = new URLSearchParams(location.hash.slice(1));
installControlTransport(ControllerBrokerV5, connection.get('broker'), connection.get('capability'), '0af24d4f-aa30-4657-bfc1-134a9784efbf');
history.replaceState(null, '', location.pathname);
'@
 Set-UniqueText21 ([ref]$controller) 'var evidenceLease;' ($transport+"`n"+$binding+"`nvar evidenceLease;")
 Record21 'optional-controller-control-v8-text' $controller @('controller-ordinary-budget-v6.js','BrowserControl-v8.mjs','ControlRouting-v21.ps1') 'Convert-ControllerV8 conditional helper'
 $retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
 foreach($variant in @('normal','no-rng','no-wasm')){
  $path='probe\extension-'+$variant+'\mv3.html';$html=[IO.File]::ReadAllText((Join-Path $retained $path))
  $html=$html.Replace('src="./page.js"','src="./page-budget-v5.js"').Replace('Display sanitized evidence for manual save','Save evidence through broker')
  Record21 ('optional-sidecar-html-'+$variant) $html @($path,'WriterRuntime-v21.ps1') 'Install-ControllerSidecarsV5 conditional helper'
 }
 [ordered]@{version=21;transformations=@($rows.ToArray());method='reviewed finite static ports; no generated code evaluated';runtimeValidated=$false;hostGeneratedSourceRoot=$Evidence;mutableRuntimeData=@('profile/Default/Preferences','profile/Default/Secure Preferences','control messages','operator/capture frames');platformDependencies=@('PowerShell 5.1/.NET framework','Node builtin modules (not executed)','Windows native APIs (not invoked)');remainingSemanticClosure='Typed evaluation/read/import/compile/fallback graph audit is still required; transformation rows do not establish that audit.'}
}
