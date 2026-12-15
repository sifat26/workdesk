function Assert-CandidateOutputName([string]$Name) {
    if($Name -cnotin @('browser-candidate-v3-verify.json','browser-candidate-v3-ready.json','browser-candidate-v3-result.json')){throw 'Candidate output name refused'}
}
function Open-CandidateSource([string]$Path,[string]$ExpectedPath,[string]$Sha256,[Collections.Generic.List[IDisposable]]$Leases) {
    if([IO.Path]::GetFullPath($Path) -cne $ExpectedPath){throw 'Candidate source path mismatch'}
    $item=Get-Item -LiteralPath $Path -Force -ErrorAction Stop
    if($item.PSIsContainer -or $item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Candidate source must be a regular file'}
    $lease=[IO.File]::Open($Path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
    try{
        if((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() -cne $Sha256){throw 'Candidate source hash mismatch'}
        $Leases.Add($lease);$lease=$null
    }finally{if($lease){$lease.Dispose()}}
}
function Assert-CandidateControl([string]$Path,[string]$ExpectedPath,[string]$RunId) {
    if([IO.Path]::GetFullPath($Path) -cne $ExpectedPath){throw 'Candidate control path mismatch'}
    $item=Get-Item -LiteralPath $Path -Force -ErrorAction Stop
    if(-not $item.PSIsContainer -or $item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Candidate control directory invalid'}
    if((@(Get-ChildItem -LiteralPath $Path -Force|Sort-Object Name|ForEach-Object Name) -join '|') -cne 'armed.json|completed.json|ownership.json|request.json'){throw 'Candidate control layout mismatch'}
    $marker='{"runId":"'+$RunId+'","purpose":"workdesk-m2-1b-browser-control"}'
    foreach($name in @('ownership.json','request.json','armed.json','completed.json')){
        $p=Join-Path $Path $name;$f=Get-Item -LiteralPath $p -Force
        if($f.PSIsContainer -or $f.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Candidate control entry invalid'}
        if($name -ceq 'ownership.json'){if([IO.File]::ReadAllText($p) -cne $marker){throw 'Candidate control owner mismatch'}}
        elseif($f.Length -ne 0){throw 'Candidate control contains prior operation'}
    }
}
