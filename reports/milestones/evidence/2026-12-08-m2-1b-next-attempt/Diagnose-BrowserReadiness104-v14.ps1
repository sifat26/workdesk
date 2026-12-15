param([string]$HostFile='Host.browser104-v14.mjs',[string]$ResultName='readiness-diagnosis-v14.json',[switch]$Baseline)
# No-Chrome readiness control. Starts only the named owned host on the fixed port,
# replays the candidate's three assertions, and keeps the v14 diagnostic lines.
# The selected session directory is COPIED to a clean temp dir first: the retained
# evidence dir still holds the consumed attempt's stop file, which would make any
# host shut down immediately after publishing its listener frame.
$ErrorActionPreference='Stop'
$brokerHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$node='C:\nvm4w\nodejs\node.exe'
$hostScript=Join-Path $brokerHome $HostFile
$selection=Get-Content (Join-Path $brokerHome 'browser104-v11-selection.json') -Raw|ConvertFrom-Json
$probe=Join-Path (Split-Path -Parent (Split-Path -Parent $selection.profile)) 'probe'
$port=14795
if(-not ('WorkDeskSocketOwnership' -as [type])) {
  Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $brokerHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\SocketOwnership.cs')))
}
$diag=Join-Path $env:TEMP ('workdesk-m2-1b-v14-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$null=New-Item -ItemType Directory -Path $diag
$isolatedSession=Join-Path $diag 'session'
$null=New-Item -ItemType Directory -Path $isolatedSession
# Clean selection clone: same everything, but a session dir with no stop file.
$clone=Get-Content (Join-Path $brokerHome 'browser104-v11-selection.json') -Raw|ConvertFrom-Json
$clone.session=$isolatedSession
$cloneSelection=Join-Path $diag 'browser104-v11-selection.json'
# BOM-free: Node's JSON.parse rejects a leading U+FEFF.
[IO.File]::WriteAllText($cloneSelection, ($clone|ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding($false)))
$hostText=[IO.File]::ReadAllText($hostScript).Replace("join(home,'browser104-v11-selection.json')", ("'"+($cloneSelection -replace '\\','\\')+"'"))
$isolatedHost=Join-Path $brokerHome ('Host.isolated-v14-'+[guid]::NewGuid().ToString('N').Substring(0,6)+'.mjs')
[IO.File]::WriteAllText($isolatedHost,$hostText,(New-Object Text.UTF8Encoding($false)))
$out=Join-Path $diag 'host.out'; $err=Join-Path $diag 'host.err'; $trace=Join-Path $diag 'readiness.trace'
$report=[ordered]@{mode='no-chrome-readiness-diagnosis-v14';hostFile=$HostFile;baseline=[bool]$Baseline;isolatedSession=$true;port=$port;checks=@();hostStarted=$false;cleanup='NOT RUN';browserStarted=$false}
$rng=[Security.Cryptography.RandomNumberGenerator]::Create()
$buf=New-Object byte[] 32
try{$rng.GetBytes($buf)}finally{$rng.Dispose()}
$token=(-join ($buf|ForEach-Object {$_.ToString('x2')}))
[Array]::Clear($buf,0,$buf.Length)
$env:WORKDESK_CONTROL_TOKEN=$token
$env:WORKDESK_READINESS_DIAG=$trace
$p=$null
try {
  if(@([WorkDeskSocketOwnership]::ForPort($port)).Count){throw 'Port already occupied before diagnosis'}
  $p=Start-Process -FilePath $node -ArgumentList ('"'+$isolatedHost+'"') -WorkingDirectory $probe -PassThru -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err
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
  $a=($listener.pid -eq $report.hostPid) -and ($listener.port -eq $port) -and ($listener.host -ceq '127.0.0.1')
  $report.checks+=,[pscustomobject]@{name='A-listener-identity';result=$(if($a){'PASS'}else{'FAIL'});detail=('frame.pid='+$listener.pid+' process.id='+$report.hostPid+' port='+$listener.port+' host='+$listener.host)}
  $listeners=@([WorkDeskSocketOwnership]::ForPort($port))
  $b=($listeners.Count -eq 1) -and ([uint32]$listeners[0].Pid -eq [uint32]$report.hostPid)
  $report.checks+=,[pscustomobject]@{name='B-socket-ownership';result=$(if($b){'PASS'}else{'FAIL'});detail=('count='+$listeners.Count+' pids='+(@($listeners|ForEach-Object {$_.Pid}) -join ',')+' expected='+$report.hostPid)}
  $request=[Net.HttpWebRequest]::Create("http://127.0.0.1:$port/page.html")
  $request.Proxy=$null;$request.Method='HEAD';$request.Timeout=5000;$request.ReadWriteTimeout=5000;$request.KeepAlive=$false
  $response=$null;$status=$null;$ctype=$null;$nosniff=$null;$csp=$null;$contains=$false
  $sw=[Diagnostics.Stopwatch]::StartNew()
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
  $report.checks+=,[pscustomobject]@{name='C-http-head-contract';result=$(if($c){'PASS'}else{'FAIL'});detail=('status='+$status+' ctype='+$ctype+' nosniff='+$nosniff+' cspContains='+$contains+' elapsedMs='+$sw.ElapsedMilliseconds)}
  $report.outcome=$(if(-not ($a -and $b -and $c)){'READINESS-ASSERTION-FAILED'}else{'READINESS-ASSERTIONS-PASS'})
} catch {
  $report.failureType=$_.Exception.GetType().FullName
  if(-not $report.outcome){$report.outcome='DIAGNOSIS-BLOCKED'}
} finally {
  Start-Sleep -Milliseconds 200
  $report.readinessTrace=$(if(Test-Path $trace){Get-Content $trace -Raw}else{''})
  $stderrText=[string](@(Get-Content $err -Raw -ErrorAction SilentlyContinue) -join "`n")
  $report.hostStderr=($stderrText -replace '\s+',' ').Trim()
  if($p -and -not $p.HasExited){try{Stop-Process -Id $p.Id -Force -ErrorAction Stop;Wait-Process -Id $p.Id -Timeout 10 -ErrorAction SilentlyContinue}catch{}}
  Start-Sleep -Milliseconds 300
  $left=@([WorkDeskSocketOwnership]::ForPort($port)).Count
  $report.cleanup=$(if($left -eq 0){'VERIFIED'}else{'FAILED'});$report.listenersAfterCleanup=$left
  $env:WORKDESK_CONTROL_TOKEN=$null
  $env:WORKDESK_READINESS_DIAG=$null
  ($report|ConvertTo-Json -Depth 8) | Set-Content -LiteralPath (Join-Path $brokerHome $ResultName) -Encoding UTF8
  Remove-Item -LiteralPath $diag -Recurse -Force -ErrorAction SilentlyContinue
  # Remove this run's clone and any clone left by an interrupted earlier run.
  Get-ChildItem -LiteralPath $brokerHome -Filter 'Host.isolated-v14-*.mjs' -ErrorAction SilentlyContinue |
    Remove-Item -Force -ErrorAction SilentlyContinue
}
$report|ConvertTo-Json -Depth 8 -Compress
