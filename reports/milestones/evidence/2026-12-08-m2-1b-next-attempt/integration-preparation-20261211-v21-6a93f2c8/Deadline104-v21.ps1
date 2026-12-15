function Get-DeadlineSource104 {
 param([string]$Directory)
 $source=[IO.File]::ReadAllText((Join-Path $Directory 'Deadline.integrated-v5.cs'))
 $before='int bound = Bound(kind);'
 if($source.Split([string[]]@($before),[StringSplitOptions]::None).Count -ne 2){throw 'Native handshake gate boundary changed'}
 $after=@'
if(caseId!="bridge-handshake" && !events.Exists(e=>e.CaseId=="bridge-handshake" && e.Name=="completion-before-deadline"))
throw new IOException("Real native browser handshake required before dispatch");
int bound = Bound(kind);
'@
 return $source.Replace($before,$after)
}
