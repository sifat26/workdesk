$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$p=New-Object 'Collections.Generic.Dictionary[string,long]'
foreach($v in @('normal','no-rng','no-wasm')) {
    foreach($entry in @(@('manifest.json',4096),@('mv3.html',2048),@('page.js',24576),@('service-worker.js',600000),@('style.css',1024))) {
        $p.Add(('probe\extension-broker104-'+$v+'\'+$entry[0]),[long]$entry[1])
    }
}
$p.Add('evidence\fixtures104-v10.json',16384);$p.Add('evidence\fixtures104-stop-v10.json',1024)
$b=[WorkDeskBrokerV5]::new($root,$p,1912640L,'evidence\fixtures104-stop-v10.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try {
    $b.RequireFullReservation()
    $transport=[IO.File]::ReadAllText((Join-Path $here 'BrowserControl-v8.mjs'))
    $records=@()
    foreach($v in @('normal','no-rng','no-wasm')) {
        $original=Join-Path $root ('probe\extension-'+$v)
        $target=Join-Path $root ('probe\extension-broker104-'+$v)
        if(Test-Path $target){throw 'Versioned fixture exists; never replay or overwrite'}
        if([WorkDeskRawV5]::Measure()+5242880+1912640 -gt 109051904){throw 'Fixture allowance exhausted'}
        $null=New-Item -ItemType Directory -Path $target
        $source=[IO.File]::ReadAllText((Join-Path $here ('controller-mv3-'+$v+'-budget-v6.js')))
        $page=Convert-ControllerV8 $source $transport
        $manifest=Get-Content (Join-Path $original 'manifest.json') -Raw|ConvertFrom-Json
        if(-not $manifest.content_security_policy.extension_pages.Contains("connect-src 'none'")){throw 'Original CSP changed'}
        $manifest.content_security_policy.extension_pages=$manifest.content_security_policy.extension_pages.Replace("connect-src 'none'","connect-src http://127.0.0.1:*")
        foreach($name in @('manifest.json','mv3.html','page.js','service-worker.js','style.css')) {
            $path=Join-Path $original $name
            if((Get-Item $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Fixture source reparse refused'}
            $hash=(Get-FileHash $path).Hash.ToLowerInvariant()
            $bytes=switch($name) {
                'manifest.json' {[Text.Encoding]::UTF8.GetBytes(($manifest|ConvertTo-Json -Depth 6 -Compress)+"`n")}
                'page.js' {[Text.Encoding]::UTF8.GetBytes($page)}
                default {[IO.File]::ReadAllBytes($path)}
            }
            $b.Write(('probe\extension-broker104-'+$v+'\'+$name),$bytes)
            if((Get-FileHash $path).Hash.ToLowerInvariant() -cne $hash){throw 'Original fixture changed during preparation'}
            $records+=,[pscustomobject]@{variant=$v;name=$name;originalSha256=$hash;newSha256=(Get-FileHash (Join-Path $target $name)).Hash.ToLowerInvariant();bytes=$bytes.Length}
        }
    }
    $b.WriteUtf8('evidence\fixtures104-v10.json',(([ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';files=$records;cap=109051904;reserve=5242880;browserStarted=$false;pid15348Cause='UNRESOLVED'}|ConvertTo-Json -Depth 5 -Compress)+"`n"))
    [pscustomobject]@{files=$records.Count;bytes=($records|Measure-Object bytes -Sum).Sum;raw=[WorkDeskRawV5]::Measure()}|ConvertTo-Json -Compress
} finally {$b.Dispose()}
