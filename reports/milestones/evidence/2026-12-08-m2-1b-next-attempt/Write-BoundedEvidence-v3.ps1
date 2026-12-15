$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
if(-not ('WorkDeskOutputBudgetV3' -as [type])){
    Add-Type -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll') -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

public sealed class WorkDeskOutputBudgetV3 : IDisposable {
    public const long ApprovedCap = 100663296, ProtectedReserve = 5242880;
    public sealed class Entry {
        public string Name, Sha256;
        public long Bytes, Maximum;
    }
    readonly object sync = new object();
    readonly string directory, emergency;
    readonly Dictionary<string,long> limits;
    readonly Dictionary<string,Entry> written = new Dictionary<string,Entry>(StringComparer.OrdinalIgnoreCase);
    readonly Func<string> cleanup;
    readonly long baseline, aggregateMaximum, emergencyMaximum;
    readonly FileStream emergencyLease;
    readonly HashSet<string> delegated = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    readonly HashSet<string> mutableCreated = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    long delegatedReservation;
    long used, externalGrowth;
    bool stopped, disposed, emergencySaved;
    string stopReason, cleanupStatus;
    public long MaximumBytes { get { return aggregateMaximum; } }
    public long UsedBytes { get { lock(sync) return used; } }
    public bool Stopped { get { lock(sync) return stopped; } }
    public bool EmergencySaved { get { lock(sync) return emergencySaved; } }
    public string CleanupStatus { get { lock(sync) return cleanupStatus; } }
    public WorkDeskOutputBudgetV3(string path, Dictionary<string,long> perFile, long maximum,
        long baselineBytes, string emergencyName, Func<string> stopOwnedWork) {
        if(perFile == null || perFile.Count == 0 || perFile.Count > 64 || maximum < 1 || baselineBytes < 0 || stopOwnedWork == null)
            throw new ArgumentException("Missing finite evidence limits or cleanup authority");
        directory=Path.GetFullPath(path); CheckParents(directory);
        if(!Directory.Exists(directory)) throw new IOException("Existing output directory required; no directory creation");
        limits=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
        foreach(var item in perFile) {
            if(item.Value < 1 || item.Value > 1048576 || limits.ContainsKey(item.Key)) throw new ArgumentException("Invalid or duplicate file limit");
            Resolve(item.Key); limits.Add(item.Key,item.Value);
        }
        if(!limits.ContainsKey(emergencyName) || limits[emergencyName] < 1024 || limits[emergencyName] > 16384)
            throw new ArgumentException("A separately reserved bounded cleanup record is required");
        emergency=emergencyName; emergencyMaximum=limits[emergency]; aggregateMaximum=maximum;
        if(maximum < emergencyMaximum) throw new ArgumentException("Total cannot consume emergency reservation");
        baseline=baselineBytes; cleanup=stopOwnedWork;
        if(checked(baseline+emergencyMaximum+ProtectedReserve) > ApprovedCap)
            throw new IOException("No budget even for reserved cleanup; runtime must not start");
        // The empty receipt is also an exclusive, persistent one-shot lease. All
        // candidate producers must use this single broker, never independent counters.
        emergencyLease=new FileStream(Resolve(emergency),FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None);
    }
    static void CheckParents(string path) {
        DirectoryInfo entry=new DirectoryInfo(path);
        while(entry != null) {
            if(entry.Exists && (entry.Attributes & FileAttributes.ReparsePoint) != 0) throw new IOException("Reparse path refused");
            entry=entry.Parent;
        }
    }
    string Resolve(string name) {
        if(String.IsNullOrEmpty(name) || Path.IsPathRooted(name) || name.IndexOf(':') >= 0 || name.IndexOf('/') >= 0)
            throw new IOException("Only exact allowlisted relative Windows paths are accepted");
        foreach(string part in name.Split('\\'))
            if(part.Length == 0 || part == "." || part == ".." || part.EndsWith(".") || part.EndsWith(" ")) throw new IOException("Ambiguous output path refused");
        string full=Path.GetFullPath(Path.Combine(directory,name));
        if(!full.StartsWith(directory+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)) throw new IOException("Output escaped existing directory");
        CheckParents(Path.GetDirectoryName(full)); return full;
    }
    static byte[] Json(object value) {
        var serializer=new JavaScriptSerializer {MaxJsonLength=1048576,RecursionLimit=32};
        return new UTF8Encoding(false,true).GetBytes(serializer.Serialize(value)+"\n");
    }
    public static long Sum(Dictionary<string,long> policy) {
        long total=0; foreach(long value in policy.Values) total=checked(total+value); return total;
    }
    public static long RequiredCap(long retainedBytes,long remainingMaximum) {
        if(retainedBytes < 0 || remainingMaximum < 0) throw new ArgumentOutOfRangeException();
        return checked(retainedBytes+ProtectedReserve+remainingMaximum);
    }
    public void RequireFullReservation() {
        Exception failure=null;
        lock(sync) {
            EnsureOpen();
            if(RequiredCap(checked(baseline+externalGrowth),aggregateMaximum) > ApprovedCap)
                failure=FailLocked("aggregate-preflight");
        }
        if(failure != null) { StopAndSave(); throw failure; }
    }
    void EnsureOpen() {
        if(disposed) throw new ObjectDisposedException("WorkDeskOutputBudgetV3");
        if(stopped) throw new IOException("Evidence output already stopped; no retry or further normal writes");
    }
    Exception FailLocked(string reason) {
        stopped=true; stopReason=reason;
        return new IOException("Evidence limit or integrity gate refused: "+reason+"; prior files retained");
    }
    string FailureCode(Exception failure) {
        if(failure is UnauthorizedAccessException) return "filesystem-access-denied";
        if(failure is IOException) return "filesystem-or-path-failure";
        return "serialization-or-input-failure";
    }
    public void ObserveExternalRaw(long measuredRaw) {
        Exception failure=null;
        lock(sync) {
            EnsureOpen();
            if(measuredRaw < baseline+used-delegatedReservation) failure=FailLocked("accounting-regressed");
            else {
                externalGrowth=Math.Max(externalGrowth,measuredRaw-baseline-used+delegatedReservation);
                if(RequiredCap(checked(baseline+externalGrowth),aggregateMaximum) > ApprovedCap)
                    failure=FailLocked("external-growth-consumes-reservation");
            }
        }
        if(failure != null) { StopAndSave(); throw failure; }
    }
    public void WriteJson(string name,object value) {
        byte[] bytes;
        try { bytes=Json(value); }
        catch(Exception) { Stop("serialization-limit"); throw; }
        WriteBytes(name,bytes);
    }
    public void WriteUtf8(string name,string text) {
        if(text == null) { Stop("null-input"); throw new ArgumentNullException("text"); }
        WriteBytes(name,new UTF8Encoding(false,true).GetBytes(text));
    }
    public void WriteBytes(string name,byte[] input) {
        if(input == null) { Stop("null-input"); throw new ArgumentNullException("input"); }
        // A private copy makes validation and persisted bytes identical even for concurrent callers.
        byte[] bytes=(byte[])input.Clone(); Exception failure=null;
        lock(sync) {
            EnsureOpen();
            try {
                if(RequiredCap(checked(baseline+externalGrowth),aggregateMaximum) > ApprovedCap) failure=FailLocked("aggregate-preflight");
                else if(!limits.ContainsKey(name) || String.Equals(name,emergency,StringComparison.OrdinalIgnoreCase)) failure=FailLocked("unlisted-or-reserved-output");
                else if(bytes.LongLength > limits[name]) failure=FailLocked("per-file-bytes");
                else if(delegated.Contains(name) || written.ContainsKey(name)) failure=FailLocked("one-shot-output-replay");
                else if(checked(used+bytes.LongLength+emergencyMaximum) > aggregateMaximum) failure=FailLocked("total-output-bytes");
                else if(checked(baseline+externalGrowth+used+bytes.LongLength+emergencyMaximum+ProtectedReserve) > ApprovedCap)
                    failure=FailLocked("protected-reserve");
                else {
                    string path=Resolve(name);
                    if(File.Exists(path) || Directory.Exists(path)) failure=FailLocked("existing-output-preserved");
                    else {
                        // Charge before opening: an I/O failure may leave partial evidence, which must remain counted.
                        used=checked(used+bytes.LongLength);
                        using(var stream=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                            stream.Write(bytes,0,bytes.Length); stream.Flush(true);
                        }
                        using(var hash=SHA256.Create()) written.Add(name,new Entry {Name=name,Bytes=bytes.Length,
                            Maximum=limits[name],Sha256=BitConverter.ToString(hash.ComputeHash(bytes)).Replace("-","").ToLowerInvariant()});
                    }
                }
            } catch(Exception error) { if(failure == null) {FailLocked(FailureCode(error));failure=error;} }
        }
        if(failure != null) { StopAndSave(); throw failure; }
    }
    public void ReserveControlLease() {
        string prefix="control-budget-v3\\";
        string[] names={prefix+"ownership.json",prefix+"request.json",prefix+"armed.json",prefix+"completed.json",prefix+"transient-write-slot"};
        Exception failure=null;
        lock(sync) {
            EnsureOpen();
            long reservation=0;
            foreach(string name in names) {
                if(!limits.ContainsKey(name) || limits[name] != 2048 || delegated.Contains(name) || File.Exists(Resolve(name)))
                    throw new IOException("Control lease requires new exact owned slots");
                reservation=checked(reservation+limits[name]);
            }
            if(RequiredCap(baseline+externalGrowth,aggregateMaximum) > ApprovedCap ||
               checked(used+reservation+emergencyMaximum) > aggregateMaximum)
                failure=FailLocked("control-lease-funding");
            else {
                foreach(string name in names) delegated.Add(name);
                used=checked(used+reservation);delegatedReservation=reservation;
            }
        }
        if(failure != null) {StopAndSave();throw failure;}
    }
    public void WriteMutable(string name,byte[] input) {
        if(input == null) {Stop("null-control");throw new ArgumentNullException("input");}
        byte[] bytes=(byte[])input.Clone();Exception failure=null;
        lock(sync) {
            EnsureOpen();
            try {
                if(!delegated.Contains(name) || name.EndsWith("transient-write-slot",StringComparison.OrdinalIgnoreCase) || bytes.Length > 2048)
                    failure=FailLocked("control-slot-or-bytes");
                else {
                    string path=Resolve(name);
                    if(!mutableCreated.Contains(name) && File.Exists(path)) failure=FailLocked("historical-control-preserved");
                    else {
                        if(File.Exists(path) && (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                            throw new IOException("Control reparse refused");
                        using(var stream=new FileStream(path,mutableCreated.Contains(name)?FileMode.Create:FileMode.CreateNew,FileAccess.Write,FileShare.Read)) {
                            stream.Write(bytes,0,bytes.Length);stream.Flush(true);
                        }
                        mutableCreated.Add(name);
                    }
                }
            }catch(Exception error){if(failure == null){FailLocked(FailureCode(error));failure=error;}}
        }
        if(failure != null){StopAndSave();throw failure;}
    }
    public Action<string,byte[]> ControlWriter() {
        return delegate(string name,byte[] bytes){WriteMutable("control-budget-v3\\"+name,bytes);};
    }
    public Entry[] Entries() { lock(sync) return written.Values.ToArray(); }
    public void Stop(string reason) {
        if(String.IsNullOrEmpty(reason) || reason.Length > 80 || !System.Text.RegularExpressions.Regex.IsMatch(reason,"^[a-z0-9-]+$"))
            throw new ArgumentException("A bounded failure category is required");
        lock(sync) { if(!stopped) FailLocked(reason); }
        StopAndSave();
    }
    void StopAndSave() {
        lock(sync) {
            if(emergencySaved || disposed) return;
            string status;
            try { status=cleanup(); }
            catch(Exception failure) { status="FAILED:"+failure.GetType().FullName; }
            if(status != "VERIFIED" && status != "NO RUNTIME STARTED" && status != "FAILED") status="FAILED";
            cleanupStatus=status;
            var record=new Dictionary<string,object> {
                {"runId","0af24d4f-aa30-4657-bfc1-134a9784efbf"},{"outcome","BLOCKED"},
                {"reason",stopReason},{"cleanup",status},{"normalOutputStopped",true},
                {"usedBytesBeforeReceipt",used},{"totalMaximum",aggregateMaximum},
                {"reserveBytes",ProtectedReserve},{"pid15348Cause","UNRESOLVED"},
                {"evidenceDeleted",false},{"evidenceTruncated",false}
            };
            byte[] bytes=Json(record);
            if(bytes.Length > emergencyMaximum || checked(used+bytes.Length) > aggregateMaximum ||
                checked(baseline+externalGrowth+used+bytes.Length+ProtectedReserve) > ApprovedCap)
                throw new IOException("Reserved cleanup receipt cannot be written; retain exact paths");
            if(emergencyLease.Length != 0)
                throw new IOException("Partial cleanup receipt retained; refusing overwrite");
            // Never replace an old cleanup record, even on an earlier interrupted attempt.
            used=checked(used+bytes.LongLength);
            emergencyLease.Write(bytes,0,bytes.Length);emergencyLease.Flush(true);
            emergencySaved=true;
        }
    }
    public void Dispose() {
        lock(sync) {
            if(disposed) return;
            if(stopped && !emergencySaved) throw new IOException("Unrecorded output failure; exact paths retained");
            emergencyLease.Dispose();
            disposed=true;
        }
    }
}
'@
}

function Get-WorkDeskOutputPolicyV3 {
    # When dot-sourced, resolve from the function's defining script, never the caller's directory.
    $here=Split-Path -Parent $MyInvocation.MyCommand.ScriptBlock.File
    $path=Join-Path $here 'full-output-envelope-v1.json'
    if((Get-FileHash $path).Hash.ToLowerInvariant() -cne '9e115867da4bbb864af36e2bef87c60f4baa4b0af4e1e540375584f45cf808a0'){throw 'Approved output manifest changed'}
    $manifest=Get-Content $path -Raw|ConvertFrom-Json
    if($manifest.runId -cne '0af24d4f-aa30-4657-bfc1-134a9784efbf'){throw 'Run identity mismatch'}
    $policy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
    foreach($row in $manifest.proposedFiles){$policy.Add(([string]$row.proposedRelativePath).Replace("-v1","-v3"),[long]$row.maximumBytes)}
    if($policy.Count -ne 38 -or [WorkDeskOutputBudgetV3]::Sum($policy) -ne 3054596){throw 'Output policy total mismatch'}
    return ,$policy
}

function Get-WorkDeskRawBytesV3 {
    $here=Split-Path -Parent $MyInvocation.MyCommand.ScriptBlock.File
    $path=Join-Path $here 'Measure-Budget96-v3.ps1'
    if((Get-FileHash $path).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget identity changed'}
    $measurement=& $path -ReserveBytes (5242880+29582+32768)
    return [long]($measurement.currentBytes+29582)
}
