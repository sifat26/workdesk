# Pure definitions. The independently inspected caller supplies the authority pin.
# Hash equality binds text; it does not prove platform or inherited semantics.
function Get-Sha28([string]$Text) {
    $h=[Security.Cryptography.SHA256]::Create()
    try {([BitConverter]::ToString($h.ComputeHash((New-Object Text.UTF8Encoding($false,$true)).GetBytes($Text)))).Replace('-','').ToLowerInvariant()}
    finally {$h.Dispose()}
}
function Get-Graph28([string]$Text) {
    $tokens=$null;$errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseInput($Text,[ref]$tokens,[ref]$errors)
    if($errors.Count){throw 'slice-parse28'}
    $fs=@($ast.EndBlock.Statements)
    if($fs.Count -ne 14 -or @($fs|Where-Object {$_ -isnot [Management.Automation.Language.FunctionDefinitionAst]}).Count){throw 'slice-definitions28'}
    $names=@($fs|ForEach-Object {$_.Name})
    if(@($names|Select-Object -Unique).Count -ne 14){throw 'slice-names28'}
    $commands=New-Object Collections.ArrayList
    $members=New-Object Collections.ArrayList
    foreach($op in $ast.FindAll({param($n) $n -is [Management.Automation.Language.CommandAst] -or $n -is [Management.Automation.Language.InvokeMemberExpressionAst]},$true)) {
        if($op -is [Management.Automation.Language.CommandAst]) {
            $name=$op.GetCommandName()
            if($op.InvocationOperator -ne 'Unknown' -or ($name -cnotin $names -and $name -cne 'New-Object')){throw 'slice-unknown-edge28'}
            if($name -ceq 'New-Object' -and $op.Extent.Text -cne 'New-Object Text.UTF8Encoding($false,$true)'){throw 'slice-constructor28'}
            $null=$commands.Add([ordered]@{name=$name;start=$op.Extent.StartOffset;end=$op.Extent.EndOffset;sha256=(Get-Sha28 $op.Extent.Text)})
        } else {
            if($op.Member -isnot [Management.Automation.Language.StringConstantExpressionAst]){throw 'slice-dynamic-member28'}
            $member=$op.Member.Value
            if($member -cnotin @('ReferenceEquals','GetType','Substring','new','Copy','ToString','GetBytes')){throw 'slice-unknown-member28'}
            $null=$members.Add([ordered]@{name=$member;static=$op.Static;start=$op.Extent.StartOffset;end=$op.Extent.EndOffset;sha256=(Get-Sha28 $op.Extent.Text)})
        }
    }
    [pscustomobject]@{names=$names;definitions=@($fs|ForEach-Object {$_.Extent.Text});commands=@($commands.ToArray());members=@($members.ToArray())}
}
function Assert-FiniteGraph28 {
    param([string]$SliceText,[string]$AuthorityText,[string]$AuthorityPin,[switch]$RequireFull)
    if($SliceText.Length -gt 16384 -or $AuthorityText.Length -gt 65536){throw 'graph-input-limit28'}
    if((Get-Sha28 $AuthorityText) -cne $AuthorityPin){throw 'authority-pin28'}
    $a=$AuthorityText|ConvertFrom-Json
    if($a.version -ne 28 -or $a.runtimeAuthorized -cne $false -or $a.runnableCandidate -cne $false -or $a.fullSourceAttestation -cne $false -or $a.allDiagnosticSinksBounded -cne $false){throw 'authority-policy28'}
    if($a.cap -ne 109051904 -or $a.reserve -ne 5242880 -or $a.envelope -ne 2784260 -or $a.candidateReceipt -ne 4096 -or $a.emergencySlot -ne 16384){throw 'authority-budget28'}
    if($a.obligations.Count -ne 15){throw 'authority-obligations28'}
    for($i=0;$i -lt 15;$i++) {
        if($a.obligations[$i].id -cne ('ob-{0:d2}' -f ($i+1)) -or $a.obligations[$i].status -cne 'REJECT_UNPROVED'){throw 'authority-rejection28'}
    }
    if((Get-Sha28 $SliceText) -cne $a.sliceSha256){throw 'slice-pin28'}
    $g=Get-Graph28 $SliceText
    # Bind complete syntactic call/member inventory, not just graph membership.
    if(($g.names -join '|') -cne ($a.names -join '|')){throw 'graph-names28'}
    foreach($kind in @('commands','members')) {
        $actual=$g.$kind|ConvertTo-Json -Depth 8 -Compress
        $expected=$a.$kind|ConvertTo-Json -Depth 8 -Compress
        if($actual -cne $expected){throw 'graph-inventory28'}
    }
    if($RequireFull){throw 'full-closure-rejected28'}
    [pscustomobject]@{definitions=$g.definitions;commands=$g.commands.Count;members=$g.members.Count;finiteSliceBound=$true;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;status='PARTIAL_SYNTHETIC_ONLY'}
}
