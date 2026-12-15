$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'WriterRuntime-v6.ps1')
$p=New-Object 'Collections.Generic.Dictionary[string,long]'
foreach($x in @(@('ControlTransport-v9.mjs',8192),@('Test-ControlHttp-v9.mjs',4096),@('Test-ControlRouting-v9.ps1',12288),@('control-prepare-stop-v9.json',1024))){$p.Add($x[0],[long]$x[1])}
$b=[WorkDeskBrokerV5]::new($here,$p,25600L,'control-prepare-stop-v9.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try {
    $b.RequireFullReservation()
    $text=[IO.File]::ReadAllText((Join-Path $here 'ControlTransport-v8.mjs'))
    $text=$text.Replace('  let active = 0;','  let active = 0; let queue = Promise.resolve();')
    $text=$text.Replace('      await sendControl(pipeName, name, Buffer.concat(chunks, length));',@'
      const task = queue.then(() => sendControl(pipeName, name, Buffer.concat(chunks, length)));
      queue = task.catch(() => {});
      await task;
'@)
    $b.WriteUtf8('ControlTransport-v9.mjs',$text)
    $text=[IO.File]::ReadAllText((Join-Path $here 'Test-ControlHttp-v8.mjs')).Replace('./ControlTransport-v8.mjs','./ControlTransport-v9.mjs').Replace('control-http-v8-','control-http-v9-')
    $b.WriteUtf8('Test-ControlHttp-v9.mjs',$text)
    $text=[IO.File]::ReadAllText((Join-Path $here 'Test-ControlRouting-v8.ps1')).Replace('ControlTestV8','ControlTestV9').Replace('control-routing-checks-v8','control-routing-checks-v9').Replace('control-routing-checks-stop-v8','control-routing-checks-stop-v9').Replace('control-http-v8-','control-http-v9-').Replace('control-stale-v8-','control-stale-v9-').Replace('control-over-v8-','control-over-v9-').Replace('control-race-v8-','control-race-v9-').Replace('Test-ControlHttp-v8.mjs','Test-ControlHttp-v9.mjs')
    $text=$text.Replace('    $result.http=$stdout|ConvertFrom-Json',@'
    $result.childOutput=$outputs|Select-Object Name,Text,Bytes,Eof,Closed,ReaderError
    if(-not $stdout){throw ('HTTP child failed: '+(($outputs|Where-Object Name -like 'stderr-*').Text))}
    $result.http=$stdout|ConvertFrom-Json
'@)
    $b.WriteUtf8('Test-ControlRouting-v9.ps1',$text)
} finally {$b.Dispose()}
