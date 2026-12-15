# v19 route-1 inspection, part 2: locate the string `throw` that can fire in the
# host-start window. Prints line numbers, lengths and node kinds only - never any
# statement text, capability value or environment value.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$target=Join-Path $here 'Browser104-v18.ps1'

$errors=$null;$tokens=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($target,[ref]$tokens,[ref]$errors)

$out=[ordered]@{
    parseErrors=@($errors).Count
    totalLines=([IO.File]::ReadAllLines($target)).Count
    guardLiteralPresent=([IO.File]::ReadAllText($target)).Contains('Selected host exited before readiness')
    throwCount=0
    throwsNearLaunch=@()
    statementsNearLaunch=@()
}

$throws=@($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.ThrowStatementAst] },$true))
$out.throwCount=$throws.Count
$out.throwsNearLaunch=@($throws | Where-Object { $_.Extent.StartLineNumber -ge 130 -and $_.Extent.StartLineNumber -le 150 } | ForEach-Object {
    [pscustomobject]@{
        line=$_.Extent.StartLineNumber
        length=$_.Extent.Text.Length
        # Kind only. A StringConstant throw is a bare `throw 'text'`, which surfaces
        # as RuntimeException (the class observed in the v18 result).
        expressionKind=$(if($_.PSObject.Properties['ThrowExpression'] -and $null -ne $_.ThrowExpression){
                             $_.ThrowExpression.GetType().Name
                         } elseif($_.PSObject.Properties['Pipeline'] -and $null -ne $_.Pipeline){
                             $_.Pipeline.GetType().Name
                         } else {'none'})
        innerKind=$(if($_.PSObject.Properties['ThrowExpression'] -and $_.ThrowExpression -is [System.Management.Automation.Language.CommandExpressionAst]){
                        $_.ThrowExpression.Expression.GetType().Name
                    } elseif($_.PSObject.Properties['Pipeline'] -and $null -ne $_.Pipeline -and @($_.Pipeline.PipelineElements).Count){
                        $_.Pipeline.PipelineElements[0].GetType().Name
                    } else {'none'})
    }
})

$out.statementsNearLaunch=@($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.StatementAst] },$true) |
    Where-Object { $_.Extent.StartLineNumber -ge 136 -and $_.Extent.StartLineNumber -le 144 -and $_.Extent.Text.Length -lt 400 } |
    ForEach-Object {
        [pscustomobject]@{
            line=$_.Extent.StartLineNumber
            endLine=$_.Extent.EndLineNumber
            kind=$_.GetType().Name
            length=$_.Extent.Text.Length
        }
    })

$out | ConvertTo-Json -Depth 8
