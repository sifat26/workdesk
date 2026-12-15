$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$source=Join-Path $runner 'Job.repaired.cs'
$candidate=Join-Path $runner 'Job.error5-diagnostic-v1.cs'
$output=Join-Path $here 'ownership-error5-controls-v1.json'
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
function Budget {
    if((Get-FileHash $budget).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget identity changed'}
    $null=& $budget -ReserveBytes (5242880+29582+65536+65536)
}
function WriteNew([string]$Path,[string]$Text) {
    Budget
    $bytes=(New-Object Text.UTF8Encoding($false)).GetBytes($Text)
    if($bytes.Length -gt 65536){throw 'Diagnostic artifact exceeds reservation'}
    $stream=[IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
}
function ReplaceOnce([string]$Text,[string]$Old,[string]$New) {
    if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw 'Source transformation target changed'}
    return $Text.Replace($Old,$New)
}
if((Test-Path $candidate) -or (Test-Path $output)){throw 'One-shot diagnostic already exists'}
if((Get-FileHash $source).Hash.ToLowerInvariant() -cne 'ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04'){throw 'Original native source changed'}
$lease=[IO.File]::Open($source,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
try{
    $text=[IO.File]::ReadAllText($source)
    $text=ReplaceOnce $text 'bool eligible, disposed;' 'bool eligible, disposed, ownershipUnknown;'
    $text=ReplaceOnce $text 'static Member Identify(IntPtr process, uint pid) {' 'Member Identify(IntPtr process, uint pid, bool beforeResume) {'
    $old=@'
        uint length = 32768; StringBuilder image = new StringBuilder((int)length);
        Check(QueryFullProcessImageName(process, 0, image, ref length), "Query owned executable " + pid);
'@
    $old=$old.Replace("`n","`r`n")
    $text=ReplaceOnce $text $old '        string image = QueryOwnedImage(process, pid, creation, beforeResume ? "CreateProcess-returned-handle;granted-mask-not-queried" : "0x00101000");'
    $text=ReplaceOnce $text 'Identify(handle, pid);' 'Identify(handle, pid, beforeResume);'
    $text=ReplaceOnce $text 'if (beforeResume || Wait(handle, 0, pid + ":" + creation, true) != Signaled) throw;' 'if (beforeResume || Wait(handle, 0, pid + ":" + creation, true) != Signaled) { ownershipUnknown = true; throw; }'
    $insert=@'
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
    string QueryOwnedImage(IntPtr process, uint pid, ulong creation, string requestedAccess) {
        uint length = 32768; StringBuilder image = new StringBuilder((int)length);
        bool ok = QueryFullProcessImageName(process, 0, image, ref length);
        int error = ok ? 0 : Marshal.GetLastWin32Error();
        string caller;
        using (var identity = System.Security.Principal.WindowsIdentity.GetCurrent())
            caller = identity.Name + ";callerSid=" + identity.User.Value;
        string owner = "unavailable"; IntPtr token = IntPtr.Zero;
        if (OpenProcessToken(process, 8, out token)) {
            try {
                using (var identity = new System.Security.Principal.WindowsIdentity(token))
                    owner = identity.User.Value;
            } finally { Close(ref token, "owned-token-query-" + pid); }
        } else owner = "unavailable;OpenProcessToken-error=" + Marshal.GetLastWin32Error();
        string detail = "api=QueryFullProcessImageNameW;flags=0;requestedProcessAccess=" + requestedAccess
            + ";caller=" + caller + ";targetSid=" + owner + ";status=" + (ok ? "success" : "ownership-unknown");
        Record("owned-image-query", pid + ":" + creation, detail, ok ? 1U : 0U, error);
        if (!ok) {
            var failure = new Win32Exception(error, "Query owned executable " + pid);
            failure.Data["api"] = "QueryFullProcessImageNameW";
            failure.Data["pid"] = pid; failure.Data["creation"] = creation.ToString();
            failure.Data["requestedProcessAccess"] = requestedAccess;
            failure.Data["caller"] = caller; failure.Data["targetSid"] = owner;
            throw failure;
        }
        return image.ToString();
    }
    public void AssertOwnershipKnown() {
        if (ownershipUnknown) throw new InvalidOperationException("Ownership unknown after failed native inspection; child launch refused");
        try { Observe(); }
        catch { ownershipUnknown = true; throw; }
    }
'@
    $text=ReplaceOnce $text '    public uint Start(string executable, string arguments, string cwd, string[] environment) {' ($insert+"`r`n"+'    public uint Start(string executable, string arguments, string cwd, string[] environment) {'+"`r`n"+'        AssertOwnershipKnown();')
    WriteNew $candidate $text
}finally{$lease.Dispose()}
$result=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='BLOCKED';failure=$null;originalSha256=(Get-FileHash $source).Hash.ToLowerInvariant();candidateSha256=(Get-FileHash $candidate).Hash.ToLowerInvariant();caller=$null;controls=@();cleanup='NOT RUN';members=@();imageQueries=@();pipes=@();browserStarted=$false;historicalCause='UNPROVEN';historicalCallerToken='NOT RECORDED';historicalTargetUser='NOT RECORDED'}
$job=$null;$limited=[IntPtr]::Zero
function Assert([bool]$Condition,[string]$Name){if(-not $Condition){throw $Name};$result.controls+=,[pscustomobject]@{name=$Name;outcome='PASS'}}
try{
    $node='C:\nvm4w\nodejs\node.exe'
    if((Get-FileHash $node).Hash.ToLowerInvariant() -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Pinned Node changed'}
    Add-Type -Path $candidate
    $identity=[Security.Principal.WindowsIdentity]::GetCurrent()
    try{$result.caller=[pscustomobject]@{name=$identity.Name;sid=$identity.User.Value;administrator=([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)}}finally{$identity.Dispose()}
    $job=New-Object WorkDeskRepairJob
    $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1')
    $child=$job.Start($node,'-e "setTimeout(()=>{},15000)"',$here,$environment)
    $job.AssertOwnershipKnown()
    Assert (@($job.Events|Where-Object {$_.Name -ceq 'owned-image-query' -and $_.Result -eq 1}).Count -ge 1) 'real-owned-child-image-query'
    $type=$job.GetType();$flags=[Reflection.BindingFlags]'Instance,NonPublic'
    $tracked=$type.GetMethod('Find',$flags).Invoke($job,[object[]]@([uint32]$child))
    $handle=[IntPtr]$tracked.GetType().GetField('Handle').GetValue($tracked)
    $limited=[IntPtr]$type.GetMethod('Duplicate',$flags).Invoke($job,[object[]]@($handle,[uint32]0x100000,'test-owned-synchronize-only'))
    $denied=$null
    try{$null=$type.GetMethod('QueryOwnedImage',$flags).Invoke($job,[object[]]@($limited,[uint32]$child,[uint64]$job.Members[0].Creation,'0x00100000'))}catch{$denied=$_.Exception;while($denied.InnerException){$denied=$denied.InnerException}}
    Assert ($denied -is [ComponentModel.Win32Exception] -and $denied.NativeErrorCode -eq 5) 'real-image-query-denial-with-deliberately-insufficient-rights'
    Assert ($denied.Data['api'] -ceq 'QueryFullProcessImageNameW' -and $denied.Data['creation'] -ceq $job.Members[0].Creation) 'denial-preserves-api-creation-and-error'
    $closeArgs=[object[]]@($limited,'test-owned-synchronize-only');$null=$type.GetMethod('Close',$flags).Invoke($job,$closeArgs);$limited=[IntPtr]::Zero
    $job.UseDeniedQueryControl()
    $refused=$false
    try{$job.AssertOwnershipKnown()}catch{$refused=$true}
    Assert $refused 'unknown-membership-prelaunch-gate-refuses'
    $job.RestoreQueryControl()
    $before=@($job.Events|Where-Object Name -ceq 'created-suspended').Count
    $refused=$false
    try{$null=$job.Start($node,'-e "0"',$here,$environment)}catch{$refused=$_.Exception.ToString().Contains('Ownership unknown')}
    Assert ($refused -and @($job.Events|Where-Object Name -ceq 'created-suspended').Count -eq $before) 'latched-unknown-ownership-blocks-child-before-createprocess'
    $result.outcome='PASS'
}catch{$result.failure=$_.Exception.ToString()}
finally{
    if($job){
        try{
            if($limited -ne [IntPtr]::Zero){$null=$job.GetType().GetMethod('Close',[Reflection.BindingFlags]'Instance,NonPublic').Invoke($job,[object[]]@($limited,'test-denied-handle-finally'))}
            $job.Force();if(-not $job.AwaitEmpty(5000,'no-browser-error5-control-stop')){throw 'Owned control closure timeout'}
            $job.VerifyCleanup();$job.Dispose()
            $result.pipes=@($job.Output()|Select-Object Name,Bytes,Eof,Completed,Closed,ReaderError)
            if(@($result.pipes|Where-Object {-not $_.Closed -or -not $_.Eof -or -not $_.Completed -or $_.ReaderError}).Count){throw 'Pipe closure failed'}
            $result.cleanup='VERIFIED'
        }catch{$result.outcome='BLOCKED';$result.failure=($result.failure+';cleanup: '+$_.Exception.ToString())}
        $result.members=@($job.Members|Select-Object Pid,Creation,Image,AssignedBeforeResume)
        $result.imageQueries=@($job.Events|Where-Object Name -ceq 'owned-image-query')
    }
    WriteNew $output ($result|ConvertTo-Json -Depth 6)
}
[pscustomobject]@{outcome=$result.outcome;controls=$result.controls.Count;cleanup=$result.cleanup;failure=$result.failure}|ConvertTo-Json -Compress
if($result.outcome -cne 'PASS' -or $result.cleanup -cne 'VERIFIED'){exit 1}
