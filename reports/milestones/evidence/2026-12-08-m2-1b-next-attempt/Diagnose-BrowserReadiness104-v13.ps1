param([switch]$KeepTemp)
# Bounded, no-Chrome diagnosis of the three pre-browser readiness assertions in
# Browser104-v11.ps1 (listener identity, native socket ownership, HTTP contract).
# Starts ONLY the same owned loopback host, on the same fixed port, then stops it.
$ErrorActionPreference='Stop'
$brokerHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$node='C:\nvm4w\nodejs\node.exe'
$hostScript=Join-Path $brokerHome 'Host.browser104-v11.mjs'
$selection=Get-Content (Join-Path $brokerHome 'browser104-v11-selection.json') -Raw|ConvertFrom-Json
$probe=Join-Path (Split-Path -Parent (Split-Path -Parent $selection.profile)) 'probe'
$port=14795
if(-not ('WorkDeskSocketOwnership' -as [type])) {
  Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $brokerHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\SocketOwnership.cs')))
}
$diag=Join-Path $env:TEMP ('workdesk-m2-1b-diag-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$null=New-Item -ItemType Directory -Path $diag
$out=Join-Path $diag 'host.out'; $err=Join-Path $diag 'host.err'
$report=[ordered]@{mode='no-chrome-readiness-diagnosis';port=$port;checks=@();hostStarted=$false;hostPid=$null;cleanup='NOT RUN';browserStarted=$false}
$rng=[Security.Cryptography.RandomNumberGenerator]::Create()
$buf=New-Object byte[] 32
try{$rng.GetBytes($buf)}finally{$rng.Dispose()}
$token=(-join ($buf|ForEach-Object {$_.ToString('x2')}))
[Array]::Clear($buf,0,$buf.Length)
$env:WORKDESK_CONTROL_TOKEN=$token
$p=$null
try {
  if(@([WorkDeskSocketOwnership]::ForPort($port)).Count){throw 'Port already occupied before diagnosis'}
  $p=Start-Process -FilePath $node -ArgumentList ('"'+$hostScript+'"') -WorkingDirectory $probe -PassThru -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err
  $report.hostPid=[uint32]$p.Id
  $listener=$null; $clock=[Diagnostics.Stopwatch]::StartNew()
  while($clock.ElapsedMilliseconds -lt 15000){
    if($p.HasExited){break}
    if((Test-Path $out) -and (Get-Item $out).Length -gt 0){
      foreach($line in @(Get-Content $out -ErrorAction SilentlyContinue)){
        if($line -like '*evidenceVersion*'){
          $f=$line|ConvertFrom-Json
          if($f.name -ceq 'host-budget-v5-listener.json'){$listener=$f.text|ConvertFrom-Json}
        }
      }
      if($listener){break}
    }
    Start-Sleep -Milliseconds 25
  }
  $report.hostStarted=[bool]$listener
  if(-not $listener){
    $report.checks+=,[pscustomobject]@{name='host-listener-frame';result='FAIL';detail='no listener frame within 15s';stderr=((Get-Content $err -Raw -ErrorAction SilentlyContinue) -replace '\s+',' ').Trim()}
    throw 'Host did not publish a listener frame'
  }
  # A: listener identity, exactly as the candidate compares it.
  $a=($listener.pid -eq $report.hostPid) -and ($listener.port -eq $port) -and ($listener.host -ceq '127.0.0.1')
  $report.checks+=,[pscustomobject]@{name='A-listener-identity';result=$(if($a){'PASS'}else{'FAIL'});detail=('frame.pid='+$listener.pid+' process.id='+$report.hostPid+' port='+$listener.port+' host='+$listener.host)}
  # B: native socket ownership, exactly as the candidate compares it.
  $listeners=@([WorkDeskSocketOwnership]::ForPort($port))
  $b=($listeners.Count -eq 1) -and ([uint32]$listeners[0].Pid -eq [uint32]$report.hostPid)
  $report.checks+=,[pscustomobject]@{name='B-socket-ownership';result=$(if($b){'PASS'}else{'FAIL'});detail=('count='+$listeners.Count+' pids='+(@($listeners|ForEach-Object {$_.Pid}) -join ',')+' expected='+$report.hostPid)}
  # C: loopback HTTP HEAD contract, exactly as the candidate asserts it.
  $request=[Net.HttpWebRequest]::Create("http://127.0.0.1:$port/page.html")
  $request.Proxy=$null;$request.Method='HEAD';$request.Timeout=1000;$request.ReadWriteTimeout=1000;$request.KeepAlive=$false
  $response=$null;$status=$null;$ctype=$null;$nosniff=$null;$csp=$null;$contains=$false
  try{
    $response=$request.GetResponse()
    $status=[int]$response.StatusCode
    $ctype=$response.ContentType
    $nosniff=$response.Headers['X-Content-Type-Options']
    $csp=$response.Headers['Content-Security-Policy']
    $contains=$csp.Contains('connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/')
  }catch{
    $status='EXCEPTION';$ctype=$_.Exception.GetType().Name
    $inner=$_.Exception; $chain=@()
    for($d=0; $inner -and $d -lt 8; $d++){ $chain+=($inner.GetType().FullName+' :: '+$inner.Message); $inner=$inner.InnerException }
    $report.checks+=,[pscustomobject]@{name='C-exception-chain';result='INFO';detail=($chain -join '  |  ')}
  }finally{if($response){$response.Close()};$request.Abort()}
  $c=($status -eq 200) -and ($ctype -ceq 'text/html; charset=utf-8') -and ($nosniff -ceq 'nosniff') -and $contains
  $report.checks+=,[pscustomobject]@{name='C-http-head-contract';result=$(if($c){'PASS'}else{'FAIL'});detail=('status='+$status+' ctype='+$ctype+' nosniff='+$nosniff+' cspContains='+$contains+' csp='+$csp)}
  # Isolate transport vs handler: a plain GET through the same client stack.
  try{
    $g=[Net.HttpWebRequest]::Create("http://127.0.0.1:$port/page.html");$g.Proxy=$null;$g.Method='GET';$g.Timeout=1000;$g.ReadWriteTimeout=1000;$g.KeepAlive=$false
    $gr=$g.GetResponse()
    $report.checks+=,[pscustomobject]@{name='D-plain-GET';result='INFO';detail=('status='+[int]$gr.StatusCode+' ctype='+$gr.ContentType)}
    $gr.Close();$g.Abort()
  }catch{
    $gi=$_.Exception;$gchain=@();for($d=0;$gi -and $d -lt 8;$d++){$gchain+=($gi.GetType().FullName+' :: '+$gi.Message);$gi=$gi.InnerException}
    $report.checks+=,[pscustomobject]@{name='D-plain-GET';result='INFO';detail=($gchain -join '  |  ')}
  }
  $report.outcome=$(if(-not ($a -and $b -and $c)){'READINESS-ASSERTION-FAILED'}else{'READINESS-ASSERTIONS-PASS'})
} catch {
  $report.failureType=$_.Exception.GetType().FullName
  if(-not $report.outcome){$report.outcome='DIAGNOSIS-BLOCKED'}
} finally {
  if($p -and -not $p.HasExited){try{Stop-Process -Id $p.Id -Force -ErrorAction Stop;Wait-Process -Id $p.Id -Timeout 10 -ErrorAction SilentlyContinue}catch{}}
  Start-Sleep -Milliseconds 300
  $left=@([WorkDeskSocketOwnership]::ForPort($port)).Count
  $report.cleanup=$(if($left -eq 0 -and ($p.HasExited)){'VERIFIED'}else{'FAILED'});$report.listenersAfterCleanup=$left
  $env:WORKDESK_CONTROL_TOKEN=$null
  $report.tempDirectory=$diag
  $report.tempRetained=[bool]$KeepTemp
  ($report|ConvertTo-Json -Depth 8) | Set-Content -LiteralPath (Join-Path $brokerHome 'readiness-diagnosis-v13.json') -Encoding UTF8
  if(-not $KeepTemp){Remove-Item -LiteralPath $diag -Recurse -Force -ErrorAction SilentlyContinue}
}
$report|ConvertTo-Json -Depth 8 -Compress
