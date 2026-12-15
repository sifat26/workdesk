# Bounded discriminator: is the port-14795 HTTP timeout environmental/client-side,
# or specific to Host.browser104-v11.mjs? Starts a trivial Node listener on the
# same port and issues the SAME HttpWebRequest HEAD/GET the candidate asserts.
$ErrorActionPreference='Stop'
$brokerHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$node='C:\nvm4w\nodejs\node.exe'
$port=14795
$server=@"
const http=require('http');
const s=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'});res.end('ok');});
s.listen($port,'127.0.0.1',()=>console.log('BASELINE-LISTENING'));
setTimeout(()=>process.exit(0),60000);
"@
$script=Join-Path $env:TEMP ('baseline-'+[guid]::NewGuid().ToString('N').Substring(0,8)+'.cjs')
Set-Content -LiteralPath $script -Value $server -Encoding ASCII
$report=[ordered]@{mode='loopback-baseline-control';port=$port;checks=@();cleanup='NOT RUN';browserStarted=$false}
$p=$null
try{
  $p=Start-Process -FilePath $node -ArgumentList ('"'+$script+'"') -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $env:TEMP 'baseline.out') -RedirectStandardError (Join-Path $env:TEMP 'baseline.err')
  $clock=[Diagnostics.Stopwatch]::StartNew()
  while($clock.ElapsedMilliseconds -lt 10000){
    $t=@(Get-Content (Join-Path $env:TEMP 'baseline.out') -ErrorAction SilentlyContinue)
    if($t -contains 'BASELINE-LISTENING'){break}
    if($p.HasExited){break}
    Start-Sleep -Milliseconds 50
  }
  $report.listenerPublished=(@(Get-Content (Join-Path $env:TEMP 'baseline.out') -ErrorAction SilentlyContinue) -contains 'BASELINE-LISTENING')
  foreach($method in @('HEAD','GET')){
    $sw=[Diagnostics.Stopwatch]::StartNew()
    $req=[Net.HttpWebRequest]::Create("http://127.0.0.1:$port/page.html")
    $req.Proxy=$null;$req.Method=$method;$req.Timeout=2000;$req.ReadWriteTimeout=2000;$req.KeepAlive=$false
    $res=$null
    try{
      $res=$req.GetResponse()
      $report.checks+=,[pscustomobject]@{name="baseline-$method";result='RESPONDED';detail=('status='+[int]$res.StatusCode+' ms='+$sw.ElapsedMilliseconds)}
    }catch{
      $e=$_.Exception;$chain=@();for($d=0;$e -and $d -lt 8;$d++){$chain+=($e.GetType().Name+' :: '+$e.Message);$e=$e.InnerException}
      $report.checks+=,[pscustomobject]@{name="baseline-$method";result='NO-RESPONSE';detail=(($chain -join ' | ')+' ms='+$sw.ElapsedMilliseconds)}
    }finally{if($res){$res.Close()};$req.Abort()}
  }
  $report.outcome=$(if(@($report.checks|Where-Object result -EQ 'RESPONDED').Count -ge 1){'TRANSPORT-WORKS-TIMEOUT-IS-HOST-SPECIFIC'}else{'TRANSPORT-BLOCKED-ENVIRONMENTAL'})
}catch{
  $report.failureType=$_.Exception.GetType().FullName
  $report.outcome='BASELINE-BLOCKED'
}finally{
  if($p -and -not $p.HasExited){try{Stop-Process -Id $p.Id -Force -ErrorAction Stop;Wait-Process -Id $p.Id -Timeout 10 -ErrorAction SilentlyContinue}catch{}}
  Start-Sleep -Milliseconds 300
  $report.listenersAfterCleanup=@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count
  $report.cleanup=$(if($report.listenersAfterCleanup -eq 0){'VERIFIED'}else{'FAILED'})
  Remove-Item -LiteralPath $script -Force -ErrorAction SilentlyContinue
  ($report|ConvertTo-Json -Depth 8) | Set-Content -LiteralPath (Join-Path $brokerHome 'loopback-baseline-v13.json') -Encoding UTF8
}
$report|ConvertTo-Json -Depth 8 -Compress
