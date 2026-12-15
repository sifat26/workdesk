# v19 inspection (route 1: fix by inspection, no browser attempt).
# Resolves the launch statement shape by AST and the real Start signature by
# reflection. Structure only: no capability, environment value or exception text.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$target=Join-Path $here 'Browser104-v18.ps1'

$errors=$null;$tokens=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($target,[ref]$tokens,[ref]$errors)
$out=[ordered]@{
    parseErrors=@($errors).Count
    jobStartOverloads=@()
    launchCandidates=@()
}

# ---- 1. real Start signature on the compiled type --------------------------
if(-not ('WorkDeskRepairJob' -as [type])){
    Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.error5-diagnostic-v1.cs'))) `
        -ReferencedAssemblies @('System.dll','System.Core.dll')
}
$out.jobStartOverloads=@([WorkDeskRepairJob].GetMethods() | Where-Object { $_.Name -ceq 'Start' } | ForEach-Object {
    [pscustomobject]@{
        parameterCount=$_.GetParameters().Count
        parameters=@($_.GetParameters() | ForEach-Object { $_.ParameterType.Name })
    }
})

# ---- 2. every .Start call site with its AST shape --------------------------
$calls=@($ast.FindAll({ param($n)
    ($n -is [System.Management.Automation.Language.InvokeMemberExpressionAst]) -and
    ($n.Member -is [System.Management.Automation.Language.StringConstantExpressionAst]) -and
    ($n.Member.Value -ceq 'Start')
}, $true))

foreach($c in $calls){
    if($null -eq $c.Arguments){ continue }
    $stmt=$c
    while($stmt.Parent -and -not ($stmt -is [System.Management.Automation.Language.StatementAst])){ $stmt=$stmt.Parent }

    # Is a scriptblock present as a trailing *argument* (pipeline form) or does
    # a bare scriptblock follow the call in the statement AST (parse error form)?
    $argScriptBlocks=@($c.Arguments | Where-Object { $_ -is [System.Management.Automation.Language.ScriptBlockExpressionAst] }).Count

    $out.launchCandidates+=,[pscustomobject]@{
        callLine=$c.Extent.StartLineNumber
        argumentCount=@($c.Arguments).Count
        argumentTypes=@($c.Arguments | ForEach-Object { $_.GetType().Name })
        scriptBlockArguments=$argScriptBlocks
        hasExtentText=($null -ne $c.Extent)
        statementType=$stmt.GetType().Name
        statementStartLine=$stmt.Extent.StartLineNumber
        statementEndLine=$stmt.Extent.EndLineNumber
        statementTextLength=$stmt.Extent.Text.Length
    }
}

# ---- 3. the readiness guard inside the callback ---------------------------
$guard='Selected host exited before readiness'
$sb=$ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.ScriptBlockExpressionAst] },$true) |
    Where-Object { $_.Extent.Text.Contains($guard) } | Select-Object -First 1
$out.readinessGuard=[pscustomobject]@{
    found=($null -ne $sb)
    statementStartLine=$(if($sb){$sb.Extent.StartLineNumber}else{0})
    statementEndLine=$(if($sb){$sb.Extent.EndLineNumber}else{0})
    textLength=$(if($sb){$sb.Extent.Text.Length}else{0})
}
if($sb){
    $out.guardStatements=@($sb.FindAll({ param($n) $n -is [System.Management.Automation.Language.StatementAst] },$true) |
        Where-Object { $_.Extent.StartLineNumber -eq $sb.Extent.StartLineNumber } |
        ForEach-Object { [pscustomobject]@{type=$_.GetType().Name;textLength=$_.Extent.Text.Length} })
}

$out | ConvertTo-Json -Depth 8
