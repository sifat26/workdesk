# Pure projections: no arbitrary text is retained, including exception type names.
Set-StrictMode -Version 2.0
function Get-DiagnosticValue21($Value,[string]$Name) {
    if($null -eq $Value) { return $null }
    if($Value -is [Collections.IDictionary]) { if($Value.Contains($Name)) { return $Value[$Name] }; return $null }
    $p=$Value.PSObject.Properties[$Name]; if($p) { return $p.Value }; return $null
}
function Get-DiagnosticInteger21($Value) {
    if($Value -is [byte] -or $Value -is [int16] -or $Value -is [uint16] -or
       $Value -is [int32] -or $Value -is [uint32] -or $Value -is [int64]) {
        return [long][Math]::Max(-2147483648L,[Math]::Min(1090519040L,[long]$Value))
    }
    return 0L
}
function Get-DiagnosticBoolean21($Value) { return ($Value -is [bool] -and $Value) }
function Get-DiagnosticEnum21($Value,[string[]]$Allowed,[string]$Fallback='unknown') {
    if($Value -is [string] -and $Value -cin $Allowed) { return $Value }; return $Fallback
}
function Convert-DiagnosticMember21($Value) {
    [ordered]@{
        pid=Get-DiagnosticInteger21 (Get-DiagnosticValue21 $Value 'pid')
        parentPid=Get-DiagnosticInteger21 (Get-DiagnosticValue21 $Value 'parentPid')
        flagCount=Get-DiagnosticInteger21 (Get-DiagnosticValue21 $Value 'flagCount')
        assignedBeforeResume=Get-DiagnosticBoolean21 (Get-DiagnosticValue21 $Value 'assignedBeforeResume')
        parentOwned=Get-DiagnosticBoolean21 (Get-DiagnosticValue21 $Value 'parentOwned')
        nativeErrorCode=Get-DiagnosticInteger21 (Get-DiagnosticValue21 $Value 'nativeErrorCode')
        signatureValid=Get-DiagnosticBoolean21 (Get-DiagnosticValue21 $Value 'signatureValid')
        diagnosticCategory='owned-member-observation'
    }
}
function Convert-DiagnosticCollection21($Value,[int]$Limit=128) {
    # Enumerate boundedly; never materialize an unbounded pipeline or serialize arbitrary objects.
    $items=New-Object Collections.ArrayList
    foreach($item in $Value) {
        if($items.Count -ge $Limit) { break }
        $null=$items.Add((Convert-DiagnosticMember21 $item))
    }
    return ,@($items.ToArray())
}
function Convert-IntegrationResult21($Value) {
    $out=[ordered]@{
        version=21
        outcome=Get-DiagnosticEnum21 (Get-DiagnosticValue21 $Value 'outcome') @('BLOCKED','PASS') 'BLOCKED'
        acceptance='PENDING BROWSER'
        runtimeAuthorized=$false
        failure=$null
        failureClass=$null
        cleanup=Get-DiagnosticEnum21 (Get-DiagnosticValue21 $Value 'cleanup') @('VERIFIED','NO RUNTIME STARTED','FAILED / RETAIN EXACT ROOT') 'FAILED / RETAIN EXACT ROOT'
        handlesClosed=Get-DiagnosticBoolean21 (Get-DiagnosticValue21 $Value 'handlesClosed')
        browserStarted=Get-DiagnosticBoolean21 (Get-DiagnosticValue21 $Value 'browserStarted')
        normalCases=Get-DiagnosticInteger21 (Get-DiagnosticValue21 $Value 'normalCases')
        failureCases=Get-DiagnosticInteger21 (Get-DiagnosticValue21 $Value 'failureCases')
        pid15348Cause='UNRESOLVED'
        secondaryFailures=@()
        preflight=[ordered]@{outcome='BLOCKED';reuseEligible=$false;rootReferences=0L;exclusiveProof=$false;failure=$null;referenceIdentities=@()}
    }
    if(Get-DiagnosticValue21 $Value 'failure') { $out.failure='primary-failure';$out.failureClass='runtime-or-prerequisite';$out.outcome='BLOCKED' }
    $secondary=Get-DiagnosticValue21 $Value 'secondaryFailures'
    foreach($item in $secondary) {if($out.secondaryFailures.Count -ge 16){break};$out.secondaryFailures+=,'secondary-failure';$out.outcome='BLOCKED'}
    $preflight=Get-DiagnosticValue21 $Value 'preflight'
    if($null -ne $preflight) {
        $out.preflight.outcome=Get-DiagnosticEnum21 (Get-DiagnosticValue21 $preflight 'outcome') @('PASS','BLOCKED') 'BLOCKED'
        $out.preflight.reuseEligible=Get-DiagnosticBoolean21 (Get-DiagnosticValue21 $preflight 'reuseEligible')
        $out.preflight.rootReferences=Get-DiagnosticInteger21 (Get-DiagnosticValue21 $preflight 'rootReferences')
        $out.preflight.exclusiveProof=Get-DiagnosticBoolean21 (Get-DiagnosticValue21 $preflight 'exclusiveProof')
        if(Get-DiagnosticValue21 $preflight 'failure') {$out.preflight.failure='preflight-failure';$out.outcome='BLOCKED'}
        $out.preflight.referenceIdentities=Convert-DiagnosticCollection21 (Get-DiagnosticValue21 $preflight 'referenceIdentities') 32
    }
    foreach($name in @('unmatchedMembers','consoleImages','pipes','identities','bridges','nativeFailures','members','events','stages','diagnostics')) {
        $limit=if($name -cin @('unmatchedMembers','consoleImages')){128}else{32}
        $out[$name]=Convert-DiagnosticCollection21 (Get-DiagnosticValue21 $Value $name) $limit
    }
    # Completeness/truncation is never evidence of acceptance. Keep the original control object internal.
    return $out
}
function Convert-IntegrationJsonBytes21($Value) {
    $projected=Convert-IntegrationResult21 $Value
    $utf8=New-Object Text.UTF8Encoding($false,$true)
    $bytes=$utf8.GetBytes(($projected|ConvertTo-Json -Depth 24 -Compress)+"`n")
    if($bytes.Length -gt 262144) { throw 'serialized-byte-limit' }
    return ,$bytes
}
function Get-IntegrationFallbackBytes21 {
    $utf8=New-Object Text.UTF8Encoding($false,$true)
    return ,$utf8.GetBytes('{"version":21,"outcome":"BLOCKED","failure":"serialization-failure","acceptance":"PENDING BROWSER","runtimeAuthorized":false}'+"`n")
}
