using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

public sealed class WorkDeskBrokerV5 : IDisposable {
    public const long Cap=100663296, Reserve=5242880, Maximum=3054596;
    readonly object sync=new object();
    readonly Dictionary<string,string> sidecars=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    public void BindControllerSidecars() {
        lock(sync) {
            Normal();
            if(filePrefix.Length!=0) throw new IOException("Runtime assets forbidden in test namespaces");
            const string root=@"C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\probe";
            foreach(string variant in new[]{"normal","no-rng","no-wasm"}) {
                string directory=Path.Combine(root,"extension-"+variant);Parents(directory);
                if(!Directory.Exists(directory)) throw new IOException("Existing extension directory required");
                foreach(string extension in new[]{"js","html"}) {
                    string name="controller-mv3-"+variant+"-budget-v5."+extension;
                    if(!limits.ContainsKey(name) || charged.ContainsKey(name)) throw new IOException("Sidecar allocation absent or consumed");
                    string path=Path.Combine(directory,extension=="js"?"page-budget-v5.js":"mv3-budget-v5.html");
                    if(File.Exists(path)) throw new IOException("Existing controller evidence preserved");
                    sidecars.Add(name,path);
                }
            }
        }
    }
    readonly string directory, emergency, filePrefix;
    readonly Dictionary<string,long> limits;
    readonly Dictionary<string,long> charged=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
    readonly HashSet<string> closure, controls=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    readonly Func<long> measure;
    readonly Func<string> cleanup;
    readonly long maximum;
    readonly FileStream emergencyLease;
    long used, closureLeft;
    bool stopped, disposed, cleaning, saved;
    string reason, cleanupStatus;
    public bool Stopped { get { lock(sync) return stopped; } }
    public bool EmergencySaved { get { lock(sync) return saved; } }
    public long Used { get { lock(sync) return used; } }
    public string CleanupStatus { get { lock(sync) return cleanupStatus; } }
    public WorkDeskBrokerV5(string path, Dictionary<string,long> policy, long total,
        string emergencyName, string[] reservedNames, Func<long> raw, Func<string> stopOwned, string testPrefix="") {
        if(raw==null || stopOwned==null || policy==null || total<1024 || total>Maximum)
            throw new ArgumentException("Finite policy, live accounting and owned cleanup required");
        if(!System.Text.RegularExpressions.Regex.IsMatch(testPrefix,"^[a-zA-Z0-9-]{0,64}$")) throw new ArgumentException("Invalid test namespace");
        filePrefix=testPrefix;
        directory=Path.GetFullPath(path); Parents(directory);
        if(!Directory.Exists(directory)) throw new IOException("Existing output directory required");
        limits=new Dictionary<string,long>(policy,StringComparer.OrdinalIgnoreCase);
        if(limits.Count==0 || limits.Count>64) throw new ArgumentException("Invalid output policy");
        foreach(var p in limits) {
            if(p.Value<1 || p.Value>1048576) throw new ArgumentException("Invalid per-file limit");
            Resolve(p.Key);
        }

        emergency=emergencyName; maximum=total; measure=raw; cleanup=stopOwned;
        closure=new HashSet<string>(reservedNames,StringComparer.OrdinalIgnoreCase);
        closure.Add(emergency);
        foreach(string name in closure) {
            if(!limits.ContainsKey(name)) throw new ArgumentException("Undeclared cleanup slot");
            closureLeft=checked(closureLeft+limits[name]);
        }

        if(limits[emergency]<1024 || limits[emergency]>16384 || closureLeft>maximum)
            throw new ArgumentException("Invalid cleanup reservation");
        CheckDisk(closureLeft);
        emergencyLease=new FileStream(Resolve(emergency),FileMode.CreateNew,FileAccess.Write,FileShare.Read);
    }
    static void Parents(string path) {
        for(var d=new DirectoryInfo(path);d!=null;d=d.Parent)
            if(d.Exists && (d.Attributes & FileAttributes.ReparsePoint)!=0) throw new IOException("Reparse path refused");
    }
    string Resolve(string name) {
        if(String.IsNullOrEmpty(name) || Path.IsPathRooted(name) || name.IndexOfAny(new[]{':','/'})>=0)
            throw new IOException("Exact relative output name required");
        foreach(string p in name.Split('\\'))
            if(p.Length==0 || p=="." || p==".." || p.EndsWith(".") || p.EndsWith(" ")) throw new IOException("Ambiguous output name");
        string mapped;
        if(sidecars.TryGetValue(name,out mapped)) {Parents(Path.GetDirectoryName(mapped));return mapped;}
        string path=Path.GetFullPath(Path.Combine(directory,filePrefix.Length==0?name:filePrefix+name.Replace("\\","--")));
        if(!path.StartsWith(directory+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)) throw new IOException("Output escaped directory");
        Parents(Path.GetDirectoryName(path)); return path;
    }
    void CheckDisk(long remaining) {
        long raw=measure();
        if(raw<0 || checked(raw+remaining+Reserve)>Cap) throw new IOException("Protected reserve or remaining envelope not funded");
    }
    void Open() { if(disposed) throw new ObjectDisposedException("WorkDeskBrokerV5"); }
    void Normal() { Open(); if(stopped) throw new IOException("Evidence output latched; normal writes refused"); }
    long ControlRemaining() {
        long remaining=0;
        foreach(string name in controls) {
            var f=new FileInfo(Resolve(name));
            long bytes=f.Exists?f.Length:0;
            if(bytes>limits[name]) throw new IOException("Control slot externally exceeded");
            remaining=checked(remaining+limits[name]-bytes);
        }
        return remaining;
    }
    public void RequireFullReservation() {
        try { lock(sync) { Normal(); CheckDisk(checked(maximum-used+ControlRemaining())); } }
        catch { Stop("funding"); throw; }
    }
    public void Write(string name, byte[] input) { Commit(name,input,false); }
    public void WriteClosure(string name, byte[] input) { Commit(name,input,true); }
    void Commit(string name,byte[] input,bool reserved) {
        if(input==null) { Stop("null-input"); throw new ArgumentNullException("input"); }
        byte[] bytes=(byte[])input.Clone();
        try {
            lock(sync) {
                if(reserved) Open(); else Normal();
                if(!limits.ContainsKey(name) || name==emergency || closure.Contains(name)!=reserved || controls.Contains(name))
                    throw new IOException("Undeclared, reserved or delegated slot");
                if(charged.ContainsKey(name) || bytes.LongLength>limits[name]) throw new IOException("Repeated or oversized evidence");
                long reserveAfter=closureLeft-(reserved?limits[name]:0);
                if(checked(used+bytes.LongLength+reserveAfter)>maximum) throw new IOException("Aggregate evidence limit");
                CheckDisk(reserved?closureLeft:checked(maximum-used+ControlRemaining()));
                string path=Resolve(name);
                if(File.Exists(path) || Directory.Exists(path)) throw new IOException("Existing evidence preserved");
                charged.Add(name,bytes.LongLength); used=checked(used+bytes.LongLength);
                if(reserved) closureLeft-=limits[name];
                using(var stream=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                    stream.Write(bytes,0,bytes.Length); stream.Flush(true);
                }
            }
        } catch { Stop("writer-refused"); throw; }
    }
    public void WriteUtf8(string name,string value) {
        try { Write(name,new UTF8Encoding(false,true).GetBytes(value)); }
        catch { Stop("encoding-or-write"); throw; }
    }
    public void ReserveControls(string[] names) {
        try {
            lock(sync) {
                Normal(); CheckDisk(maximum-used);
                long total=0;
                if(names.Distinct(StringComparer.OrdinalIgnoreCase).Count()!=names.Length) throw new IOException("Duplicate control allocation");
                foreach(string name in names) {
                    if(!limits.ContainsKey(name) || limits[name]!=2048 || closure.Contains(name) || controls.Contains(name) || charged.ContainsKey(name) || File.Exists(Resolve(name)))
                        throw new IOException("New exact control allocation required");
                    total=checked(total+limits[name]);
                }
                if(checked(used+total+closureLeft)>maximum) throw new IOException("Control aggregate allocation refused");
                foreach(string name in names) controls.Add(name);
                used+=total;
            }
        } catch { Stop("control-reservation"); throw; }
    }
    public void WriteControl(string name,byte[] input) {
        if(input==null) { Stop("null-control"); throw new ArgumentNullException("input"); }
        byte[] bytes=(byte[])input.Clone();
        try {
            lock(sync) {
                Normal();
                if(!controls.Contains(name) || bytes.LongLength>limits[name]) throw new IOException("Control allocation refused");
                CheckDisk(checked(maximum-used+ControlRemaining()));
                string path=Resolve(name);
                if(!charged.ContainsKey(name) && File.Exists(path)) throw new IOException("Historical control preserved");
                if(File.Exists(path) && (File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0) throw new IOException("Control reparse refused");
                using(var stream=new FileStream(path,charged.ContainsKey(name)?FileMode.Create:FileMode.CreateNew,FileAccess.Write,FileShare.Read)) {
                    stream.Write(bytes,0,bytes.Length); stream.Flush(true);
                }
                charged[name]=bytes.LongLength;
            }
        } catch { Stop("control-write"); throw; }
    }
    public Action<string,byte[]> ControlWriter(string prefix) {
        return delegate(string name,byte[] bytes) { WriteControl(prefix+name,bytes); };
    }
    public void Stop(string category) {
        lock(sync) {
            Open();
            if(!stopped) {stopped=true;reason=category;}
            if(saved || cleaning) return;
            cleaning=true;
        }
        // Never hold the writer lock while owned cleanup waits on another writer thread.
        string status;
        try { status=cleanup(); } catch { status="FAILED"; }
        if(status!="VERIFIED" && status!="NO RUNTIME STARTED") status="FAILED";
        lock(sync) {
            cleanupStatus=status;
            try {
                var record=new Dictionary<string,object>{{"runId","0af24d4f-aa30-4657-bfc1-134a9784efbf"},
                    {"outcome","BLOCKED"},{"reason",reason},{"cleanup",status},{"normalOutputStopped",true},
                    {"totalMaximum",maximum},{"pid15348Cause","UNRESOLVED"}};
                byte[] bytes=new UTF8Encoding(false,true).GetBytes(new JavaScriptSerializer().Serialize(record)+"\n");
                if(bytes.Length>limits[emergency] || used+bytes.Length>maximum || emergencyLease.Length!=0)
                    throw new IOException("Reserved cleanup receipt refused; prior bytes retained");
                CheckDisk(closureLeft);
                used+=bytes.Length; closureLeft-=limits[emergency];
                emergencyLease.Write(bytes,0,bytes.Length);emergencyLease.Flush(true);saved=true;
            } finally { cleaning=false; }
        }
    }
    public object[] EvidenceEntries() {
        lock(sync) {
            var entries=new List<object>();
            foreach(var entry in charged) {
                string path=Resolve(entry.Key);
                using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
                using(var sha=System.Security.Cryptography.SHA256.Create())
                    entries.Add(new Dictionary<string,object>{{"name",entry.Key},{"bytes",stream.Length},{"sha256",BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant()}});
            }
            return entries.ToArray();
        }
    }
    public void Dispose() {
        lock(sync) {
            if(disposed) return;
            if(cleaning || (stopped && !saved)) throw new IOException("Cleanup receipt not settled");
            emergencyLease.Dispose();disposed=true;
        }
    }
}
