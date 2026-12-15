$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$inventory=Get-Content (Join-Path $root 'evidence\fixtures104-v10.json') -Raw|ConvertFrom-Json
$policy=New-Object 'Collections.Generic.Dictionary[string,long]'
foreach($v in @('normal','no-rng','no-wasm')){foreach($pair in @(@('controller104-v11.js',27000),@('controller104-v11.html',4096))){$policy.Add(('probe\extension-broker104-'+$v+'\'+$pair[0]),[long]$pair[1])}}
$policy.Add('evidence\browser104-prepare-stop-v11.json',1024)
$broker=[WorkDeskBrokerV5]::new($root,$policy,94312L,'evidence\browser104-prepare-stop-v11.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
$selection=[ordered]@{runId=$inventory.runId;profile=(Join-Path $root 'profile\browser104-v11');session=(Join-Path $here 'browser104-v11');fixtures=[ordered]@{};sidecars=@()}
try {
 $broker.RequireFullReservation()
 $binding=[IO.File]::ReadAllText((Join-Path $here 'ControllerBootstrap104-v11.txt')).Trim()
 foreach($v in @('normal','no-rng','no-wasm')) {
  $directory=Join-Path $root ('probe\extension-broker104-'+$v)
  $files=@()
  foreach($f in @($inventory.files|Where-Object variant -CEQ $v)) {
   $path=Join-Path $directory $f.name
   if((Get-FileHash $path).Hash.ToLowerInvariant() -cne $f.newSha256){throw 'Selected fixture changed'}
   $files+=,[ordered]@{name=$f.name;bytes=$f.bytes;sha256=$f.newSha256}
  }
  $source=[IO.File]::ReadAllText((Join-Path $directory 'page.js'))
  $start=$source.IndexOf('const connection = new URLSearchParams(location.hash.slice(1));')
  $last="history.replaceState(null, '', location.pathname);"
  $end=$source.IndexOf($last,$start)
  if($start -lt 0 -or $end -le $start){throw 'Selected binding boundary changed'}
  $source=$source.Substring(0,$start)+$binding+$source.Substring($end+$last.Length)
  $html=[IO.File]::ReadAllText((Join-Path $directory 'mv3.html')).Replace('./page.js','./controller104-v11.js')
  $csp="default-src 'none'; script-src 'self'; object-src 'none'; worker-src 'self'; connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/; style-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'"
  $html=$html.Replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+$csp+'">')
  foreach($pair in @(@('controller104-v11.js',$source),@('controller104-v11.html',$html))) {
   $relative='probe\extension-broker104-'+$v+'\'+$pair[0]
   $broker.WriteUtf8($relative,$pair[1])
   $path=Join-Path $directory $pair[0]
   $file=[ordered]@{name=$pair[0];bytes=(Get-Item $path).Length;sha256=(Get-FileHash $path).Hash.ToLowerInvariant()}
   $files+=,$file;$selection.sidecars+=,[ordered]@{path=$relative;bytes=$file.bytes;sha256=$file.sha256}
  }
  $selection.fixtures[$v]=[ordered]@{path=$directory;manifest=(Get-Content (Join-Path $directory 'manifest.json') -Raw|ConvertFrom-Json);files=$files}
 }
} finally {$broker.Dispose()}
$p=New-Object 'Collections.Generic.Dictionary[string,long]';$p.Add('browser104-v11-selection.json',16384);$p.Add('browser104-selection-stop-v11.json',1024)
$b=[WorkDeskBrokerV5]::new($here,$p,17408L,'browser104-selection-stop-v11.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try{$b.RequireFullReservation();$b.WriteUtf8('browser104-v11-selection.json',($selection|ConvertTo-Json -Depth 12 -Compress))}finally{$b.Dispose()}
[pscustomobject]@{sidecarFiles=$selection.sidecars.Count;bytes=($selection.sidecars|ForEach-Object {$_['bytes']}|Measure-Object -Sum).Sum;browserStarted=$false}|ConvertTo-Json -Compress
