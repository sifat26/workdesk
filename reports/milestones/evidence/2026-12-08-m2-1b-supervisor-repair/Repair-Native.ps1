param([Parameter(Mandatory=$true)][string]$DestinationPath)
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$baseline=Join-Path $here 'Job.baseline.cs'
if((Get-FileHash -LiteralPath $baseline).Hash.ToLowerInvariant() -cne '7f460de72ae79316f3d42060cff41d94c61d260a7b373cac2d73fc63227ebc08'){throw 'Native baseline drift'}
if(Test-Path -LiteralPath $DestinationPath){throw 'Versioned native destination exists'}
$text=[IO.File]::ReadAllText($baseline)
$old='        Member identity = Identify(handle, pid); identity.AssignedBeforeResume = beforeResume;'
$new=@'
        // Keep the same native handle and creation identity throughout inspection.
        ulong creation = Created(handle);
        Member identity;
        try { identity = Identify(handle, pid); }
        catch (Win32Exception failure) {
            Record("owned-metadata-query-failure", pid + ":" + creation,
                failure.Message, 0, failure.NativeErrorCode);
            // A live process must still provide its full metadata. Never retry or
            // waive that gate. Only a signaled owned handle proves this exit race.
            if (beforeResume || Wait(handle, 0, pid + ":" + creation, true) != Signaled) throw;
            if (Created(handle) != creation) throw new InvalidOperationException("Exited native creation identity changed");
            identity = new Member { Pid = pid, Creation = creation.ToString(),
                Image = "", CommandLine = "", Arguments = new string[0],
                Role = "native-signaled-owned-member-metadata-unavailable" };
            Record("owned-exit-before-metadata", Key(identity),
                "same-owned-handle;native-wait-signaled;creation-rechecked;no-live-metadata-claim", 0, failure.NativeErrorCode);
        }
        identity.AssignedBeforeResume = beforeResume;
'@
if(-not $text.Contains($old)){throw 'Exact native inspection anchor missing'}
$text=$text.Replace($old,$new)
$stream=[IO.File]::Open($DestinationPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$bytes=(New-Object Text.UTF8Encoding($false)).GetBytes($text);$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
[pscustomobject]@{nativeSha256=(Get-FileHash -LiteralPath $DestinationPath).Hash.ToLowerInvariant();limitsChanged=$false}
