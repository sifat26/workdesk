using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32.SafeHandles;

public sealed class WorkDeskRepairJob : IDisposable
{
    const uint LimitFlags = 0x2208, ProcessAccess = 0x101000;
    const uint Signaled = 0, Timeout = 258, Failed = 0xffffffff;
    IntPtr control, query, savedQuery;
    bool eligible, disposed, ownershipUnknown;
    volatile bool overflow;
    readonly Stopwatch lifetime = Stopwatch.StartNew();
    readonly List<Tracked> tracked = new List<Tracked>();
    readonly List<Capture> captures = new List<Capture>();
    public readonly List<Member> Members = new List<Member>();
    public readonly List<Event> Events = new List<Event>();
    public readonly List<string> SecondaryErrors = new List<string>();
    public ulong PeakCommit;
    public long LastVerificationMilliseconds;
    public bool CleanupEligible { get { return eligible && !disposed; } }
    public bool Closed { get { return disposed; } }

    public sealed class Member {
        public uint Pid, ParentPid; public string Creation, Image, CommandLine; public string[] Arguments;
        public bool AssignedBeforeResume; public string Role = "unclassified";
    }
    public sealed class Event {
        public string Name, Identity, Detail; public long ElapsedMilliseconds;
        public uint Result; public int NativeError;
    }
    public sealed class PipeResult {
        public string Name, Text, ReaderError; public bool Eof, Completed, Closed;
        public long Bytes;
    }
    sealed class Tracked { public Member Identity; public IntPtr Handle; public bool Closed; }
    sealed class Capture {
        public string Name; public FileStream Stream; public Task Reader;
        public readonly MemoryStream Bytes = new MemoryStream();
        public volatile bool Eof; public string Error; public bool Closed;
    }
    sealed class Deadline {
        readonly Stopwatch watch; readonly int limit;
        public Deadline(int milliseconds) : this(milliseconds, Stopwatch.StartNew()) { }
        public Deadline(int milliseconds, Stopwatch shared) {
            if (shared == null || !shared.IsRunning) throw new ArgumentException("A running shared deadline is required");
            limit = milliseconds; watch = shared;
        }
        public uint Remaining { get { return (uint)Math.Max(0, limit - watch.ElapsedMilliseconds); } }
        public long Elapsed { get { return watch.ElapsedMilliseconds; } }
    }
    [StructLayout(LayoutKind.Sequential)] struct BasicLimits {
        public long PerProcessTime, PerJobTime; public uint Flags;
        public UIntPtr MinWorking, MaxWorking; public uint ActiveLimit;
        public UIntPtr Affinity; public uint Priority, Scheduling;
    }
    [StructLayout(LayoutKind.Sequential)] struct IoCounters { public ulong ReadOps, WriteOps, OtherOps, ReadBytes, WriteBytes, OtherBytes; }
    [StructLayout(LayoutKind.Sequential)] struct ExtendedLimits {
        public BasicLimits Basic; public IoCounters Io;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }
    [StructLayout(LayoutKind.Sequential)] struct SecurityAttributes {
        public int Length; public IntPtr Descriptor; [MarshalAs(UnmanagedType.Bool)] public bool Inherit;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct StartupInfo {
        public int Size; public string Reserved, Desktop, Title;
        public uint X, Y, Width, Height, XChars, YChars, Fill, Flags;
        public ushort Show, ReservedCount; public IntPtr ReservedBytes, Input, Output, Error;
    }
    [StructLayout(LayoutKind.Sequential)] struct ProcessInfo { public IntPtr Process, Thread; public uint Pid, Tid; }
    [StructLayout(LayoutKind.Sequential)] struct FileTime { public uint Low, High; }
    [StructLayout(LayoutKind.Sequential)] struct BasicProcessInfo {
        public IntPtr Reserved1, Peb, Reserved2, Reserved3, Pid, ParentPid;
    }
    [StructLayout(LayoutKind.Sequential)] struct UnicodeString { public ushort Length, MaximumLength; public IntPtr Buffer; }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr handle, int kind, ref ExtendedLimits info, uint size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr handle, int kind, IntPtr info, uint size, out uint returned);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr handle, IntPtr process);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool member);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder command, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr environment, string cwd, ref StartupInfo si, out ProcessInfo pi);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateProcess(IntPtr process, uint code);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetProcessTimes(IntPtr handle, out FileTime creation, out FileTime exit, out FileTime kernel, out FileTime user);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder text, ref uint length);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CreatePipe(out IntPtr read, out IntPtr write, ref SecurityAttributes attributes, uint size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetHandleInformation(IntPtr handle, uint mask, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFile(string path, uint access, uint share, ref SecurityAttributes attributes, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool DuplicateHandle(IntPtr sourceProcess, IntPtr source, IntPtr targetProcess, out IntPtr target, uint access, bool inherit, uint options);
    [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr process, int kind, IntPtr buffer, uint size, out uint returned);
    [DllImport("ntdll.dll")] static extern uint RtlNtStatusToDosError(int status);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CommandLineToArgvW(string command, out int count);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr LocalFree(IntPtr memory);

    static void Check(bool ok, string step) {
        int error = ok ? 0 : Marshal.GetLastWin32Error();
        if (!ok) throw new Win32Exception(error, step);
    }
    static ulong Created(IntPtr process) {
        FileTime a, b, c, d;
        Check(GetProcessTimes(process, out a, out b, out c, out d), "GetProcessTimes owned identity");
        return ((ulong)a.High << 32) | a.Low;
    }
    void Record(string name, string identity, string detail, uint result, int error) {
        lock (Events) Events.Add(new Event { Name = name, Identity = identity, Detail = detail,
            ElapsedMilliseconds = lifetime.ElapsedMilliseconds, Result = result, NativeError = error });
    }
    static string Key(Member member) { return member.Pid + ":" + member.Creation; }
    void Close(ref IntPtr handle, string identity) {
        if (handle == IntPtr.Zero) return;
        IntPtr closing = handle; handle = IntPtr.Zero;
        bool ok = CloseHandle(closing); int error = ok ? 0 : Marshal.GetLastWin32Error();
        Record("handle-close", identity, ok ? "closed-once" : "native-failure", 0, error);
        if (!ok) throw new Win32Exception(error, "Close owned " + identity);
    }
    IntPtr Duplicate(IntPtr handle, uint access, string identity) {
        IntPtr result;
        Check(DuplicateHandle(GetCurrentProcess(), handle, GetCurrentProcess(), out result, access, false, 0), "Duplicate " + identity);
        return result;
    }
    public WorkDeskRepairJob() {
        control = CreateJobObject(IntPtr.Zero, null); Check(control != IntPtr.Zero, "Create owned job");
        try {
            ExtendedLimits info = new ExtendedLimits(); info.Basic.Flags = LimitFlags;
            info.Basic.ActiveLimit = 32; info.JobMemory = new UIntPtr(1073741824UL);
            Check(SetInformationJobObject(control, 9, ref info, (uint)Marshal.SizeOf(typeof(ExtendedLimits))), "Set approved finite limits");
            query = Duplicate(control, 4, "job-query-only"); VerifyLimits();
            Record("limits", "owned-job", "32-processes;1073741824-private-commit;kill-on-close;no-breakaway", 0, 0);
        } catch (Exception primary) {
            try { Close(ref query, "job-query-only"); Close(ref control, "job-control"); }
            catch (Exception secondary) { throw new AggregateException(primary, secondary); }
            throw;
        }
    }
    public void VerifyLimits() {
        int size = Marshal.SizeOf(typeof(ExtendedLimits)); IntPtr memory = Marshal.AllocHGlobal(size);
        try {
            uint returned; Check(QueryInformationJobObject(query, 9, memory, (uint)size, out returned), "Query approved job limits");
            ExtendedLimits info = (ExtendedLimits)Marshal.PtrToStructure(memory, typeof(ExtendedLimits));
            if (info.Basic.Flags != LimitFlags || info.Basic.ActiveLimit != 32 || info.JobMemory.ToUInt64() != 1073741824UL)
                throw new InvalidOperationException("Approved job limits changed");
            PeakCommit = Math.Max(PeakCommit, info.PeakJobMemory.ToUInt64());
        } finally { Marshal.FreeHGlobal(memory); }
    }
    uint[] QueryPids(out bool complete) {
        int size = 8 + IntPtr.Size * 32; IntPtr memory = Marshal.AllocHGlobal(size);
        try {
            uint returned;
            bool ok = QueryInformationJobObject(query, 3, memory, (uint)size, out returned);
            int error = ok ? 0 : Marshal.GetLastWin32Error();
            if (!ok) {
                Record("membership-query", "owned-job", "native-failure;cleanup-ineligible;independent-control-retained", 0, error);
                throw new Win32Exception(error, "Owned membership query; cleanup refused");
            }
            int assigned = Marshal.ReadInt32(memory, 0), count = Marshal.ReadInt32(memory, 4);
            if (assigned < 0 || assigned > 32 || count < 0 || count > assigned)
                throw new InvalidOperationException("Invalid owned job snapshot; assigned=" + assigned + ";returned=" + count + ";cleanup refused");
            complete = assigned == count;
            if (!complete) Record("membership-snapshot-incomplete", "owned-job",
                "assigned=" + assigned + ";returned=" + count + ";buffer-capacity=32;not-closure-proof", returned, 0);
            uint[] result = new uint[count];
            for (int i = 0; i < count; i++) result[i] = checked((uint)Marshal.ReadIntPtr(memory, 8 + IntPtr.Size * i).ToInt64());
            return result;
        } finally { Marshal.FreeHGlobal(memory); }
    }
    Member Identify(IntPtr process, uint pid, bool beforeResume) {
        ulong creation = Created(process);
        string image = QueryOwnedImage(process, pid, creation, beforeResume ? "CreateProcess-returned-handle;granted-mask-not-queried" : "0x00101000");
        int size = Marshal.SizeOf(typeof(BasicProcessInfo)); IntPtr memory = Marshal.AllocHGlobal(size);
        uint returned; uint parent;
        try {
            int status = NtQueryInformationProcess(process, 0, memory, (uint)size, out returned);
            if (status < 0) throw new Win32Exception((int)RtlNtStatusToDosError(status), "Query owned native parent " + pid);
            BasicProcessInfo basic = (BasicProcessInfo)Marshal.PtrToStructure(memory, typeof(BasicProcessInfo));
            if (checked((uint)basic.Pid.ToInt64()) != pid) throw new InvalidOperationException("Native PID identity mismatch");
            parent = checked((uint)basic.ParentPid.ToInt64());
        } finally { Marshal.FreeHGlobal(memory); }
        int first = NtQueryInformationProcess(process, 60, IntPtr.Zero, 0, out returned);
        if (first >= 0 || returned < Marshal.SizeOf(typeof(UnicodeString)) || returned > 65536)
            throw new InvalidOperationException("Unbounded/unexpected owned command-line size");
        memory = Marshal.AllocHGlobal((int)returned); uint capacity = returned;
        string command;
        try {
            int status = NtQueryInformationProcess(process, 60, memory, capacity, out returned);
            if (status < 0) throw new Win32Exception((int)RtlNtStatusToDosError(status), "Query owned native command line " + pid);
            UnicodeString text = (UnicodeString)Marshal.PtrToStructure(memory, typeof(UnicodeString));
            long offset = text.Buffer.ToInt64() - memory.ToInt64();
            if (text.Length % 2 != 0 || offset < 0 || offset + text.Length > capacity)
                throw new InvalidOperationException("Owned command-line buffer invalid");
            command = Marshal.PtrToStringUni(text.Buffer, text.Length / 2);
        } finally { Marshal.FreeHGlobal(memory); }
        if (Created(process) != creation) throw new InvalidOperationException("Native process creation identity changed");
        int count; IntPtr arguments = CommandLineToArgvW(command, out count);
        Check(arguments != IntPtr.Zero, "Parse owned native command line");
        string[] parsed = new string[count];
        try { for (int i = 0; i < count; i++) parsed[i] = Marshal.PtrToStringUni(Marshal.ReadIntPtr(arguments, i * IntPtr.Size)); }
        finally { Check(LocalFree(arguments) == IntPtr.Zero, "Free owned native command-line arguments"); }
        return new Member { Pid = pid, ParentPid = parent, Creation = creation.ToString(), Image = image.ToString(), CommandLine = command, Arguments = parsed };
    }
    Tracked Find(uint pid) {
        for (int i = tracked.Count - 1; i >= 0; i--) if (tracked[i].Identity.Pid == pid && !tracked[i].Closed) return tracked[i];
        throw new InvalidOperationException("PID was not observed in owned job");
    }
    void Track(IntPtr handle, uint pid, bool beforeResume) {
        // Keep the same native handle and creation identity throughout inspection.
        ulong creation = Created(handle);
        Member identity;
        try { identity = Identify(handle, pid, beforeResume); }
        catch (Win32Exception failure) {
            Record("owned-metadata-query-failure", pid + ":" + creation,
                failure.Message, 0, failure.NativeErrorCode);
            // A live process must still provide its full metadata. Never retry or
            // waive that gate. Only a signaled owned handle proves this exit race.
            if (beforeResume || Wait(handle, 0, pid + ":" + creation, true) != Signaled) { ownershipUnknown = true; throw; }
            if (Created(handle) != creation) throw new InvalidOperationException("Exited native creation identity changed");
            identity = new Member { Pid = pid, Creation = creation.ToString(),
                Image = "", CommandLine = "", Arguments = new string[0],
                Role = "native-signaled-owned-member-metadata-unavailable" };
            Record("owned-exit-before-metadata", Key(identity),
                "same-owned-handle;native-wait-signaled;creation-rechecked;no-live-metadata-claim", 0, failure.NativeErrorCode);
        }
        identity.AssignedBeforeResume = beforeResume;
        tracked.Add(new Tracked { Identity = identity, Handle = handle }); Members.Add(identity);
        Record("native-owned-identity", Key(identity), identity.Image + ";parent=" + identity.ParentPid, 0, 0);
    }
    public uint[] Observe() { return Observe(new Deadline(0)); }
    public uint[] Observe(Stopwatch sharedGate, int milliseconds) {
        if (milliseconds < 1 || milliseconds > 1800000) throw new ArgumentOutOfRangeException("milliseconds");
        return Observe(new Deadline(milliseconds, sharedGate));
    }
    uint[] Observe(Deadline deadline) {
        if (disposed) throw new InvalidOperationException("Owned job closed");
        for (;;) {
        bool complete; uint[] pids = QueryPids(out complete); VerifyLimits();
        foreach (uint pid in pids) {
            Tracked previous = tracked.FindLast(delegate(Tracked value) { return value.Identity.Pid == pid && !value.Closed; });
            if (previous != null && Wait(previous.Handle, 0, Key(previous.Identity), false) == Signaled) previous = null;
            if (previous != null) {
                bool member; Check(IsProcessInJob(previous.Handle, control, out member), "Recheck native owned membership");
                if (!member || Created(previous.Handle).ToString() != previous.Identity.Creation)
                    throw new InvalidOperationException("Observed identity/membership changed");
                continue;
            }
            IntPtr handle = OpenProcess(ProcessAccess, false, pid); Check(handle != IntPtr.Zero, "Open current owned member " + pid);
            try {
                bool member; Check(IsProcessInJob(handle, control, out member), "Native owned member query " + pid);
                if (!member) throw new InvalidOperationException("Job snapshot member failed native ownership check");
                Track(handle, pid, false); handle = IntPtr.Zero;
            } finally { Close(ref handle, "temporary-member-" + pid); }
        }
        if (overflow) throw new InvalidOperationException("Owned output exceeded 1 MiB stream cap");
        if (complete) return pids;
        if (deadline.Remaining == 0) throw new TimeoutException("Incomplete owned job snapshot at existing gate deadline; cleanup refused");
        Thread.Sleep((int)Math.Min(10, deadline.Remaining));
        }
    }
    Capture Pipe(string name, out IntPtr writer, ref SecurityAttributes security) {
        IntPtr reader;
        Check(CreatePipe(out reader, out writer, ref security, 4096), "Create owned " + name + " pipe");
        try {
            Check(SetHandleInformation(reader, 1, 0), "Disable owned read-handle inheritance");
            SafeFileHandle safe = new SafeFileHandle(reader, true); reader = IntPtr.Zero;
            Capture capture = new Capture { Name = name };
            try { capture.Stream = new FileStream(safe, FileAccess.Read, 4096, false); }
            catch { safe.Dispose(); throw; }
            captures.Add(capture); return capture;
        } finally { Close(ref reader, "untransferred-pipe-reader"); }
    }
    void Read(Capture capture) {
        capture.Reader = Task.Run(delegate {
            try {
                byte[] buffer = new byte[4096]; int count;
                while ((count = capture.Stream.Read(buffer, 0, buffer.Length)) != 0) {
                    lock (capture.Bytes) {
                        if (capture.Bytes.Length + count > 1048576) {
                            if (!overflow) {
                                overflow = true; Check(TerminateJobObject(control, 91), "Terminate only output-overflow job");
                            }
                        } else capture.Bytes.Write(buffer, 0, count);
                    }
                }
                capture.Eof = true;
                Record("pipe-eof", capture.Name, "actual-read-returned-zero", 0, 0);
            } catch (Exception error) { capture.Error = error.ToString(); throw; }
        });
    }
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
    public uint Start(string executable, string arguments, string cwd, string[] environment) {
        AssertOwnershipKnown();
        if (disposed || eligible || savedQuery != IntPtr.Zero) throw new InvalidOperationException("Job cannot start another root in current state");
        SecurityAttributes security = new SecurityAttributes(); security.Length = Marshal.SizeOf(typeof(SecurityAttributes)); security.Inherit = true;
        IntPtr outputWriter = IntPtr.Zero, errorWriter = IntPtr.Zero, input = IntPtr.Zero, env = IntPtr.Zero;
        ProcessInfo child = new ProcessInfo(); Capture output = null, error = null;
        Exception primary = null; bool created = false, resumed = false, retained = false;
        try {
            output = Pipe("stdout-" + captures.Count, out outputWriter, ref security);
            error = Pipe("stderr-" + captures.Count, out errorWriter, ref security);
            input = CreateFile("NUL", 0x80000000, 3, ref security, 3, 0, IntPtr.Zero);
            Check(input != new IntPtr(-1), "Open owned NUL input");
            StartupInfo info = new StartupInfo(); info.Size = Marshal.SizeOf(typeof(StartupInfo)); info.Flags = 0x100;
            info.Input = input; info.Output = outputWriter; info.Error = errorWriter;
            string[] sorted = (string[])environment.Clone(); Array.Sort(sorted, StringComparer.OrdinalIgnoreCase);
            env = Marshal.StringToHGlobalUni(String.Join("\0", sorted) + "\0\0");
            Check(CreateProcess(executable, new StringBuilder("\"" + executable + "\" " + arguments), IntPtr.Zero, IntPtr.Zero,
                true, 0x08000404, env, cwd, ref info, out child), "Create exact owned child suspended");
            created = true; Record("created-suspended", child.Pid.ToString(), "CREATE_SUSPENDED;CREATE_NO_WINDOW;no-breakaway", 0, 0);
            Check(AssignProcessToJobObject(control, child.Process), "Assign suspended owned child");
            bool member; Check(IsProcessInJob(child.Process, control, out member), "Verify job membership before resume");
            if (!member) throw new InvalidOperationException("Root was not contained before resume");
            Track(child.Process, child.Pid, true); retained = true;
            Record("assigned-before-resume", Key(Find(child.Pid).Identity), "native-membership=true", 0, 0);
            VerifyLimits();
            uint previous = ResumeThread(child.Thread); Check(previous != UInt32.MaxValue, "Resume exact owned child");
            if (previous != 1) throw new InvalidOperationException("Unexpected suspended thread count");
            resumed = true; Record("resumed", Key(Find(child.Pid).Identity), "previous-suspend-count=1", previous, 0);
        } catch (Exception failure) { primary = failure; }
        if (created && !resumed) {
            try {
                Check(TerminateProcess(child.Process, 92), "Terminate exact failed suspended root");
                if (Wait(child.Process, 5000, child.Pid.ToString(), true) != Signaled)
                    throw new TimeoutException("Failed suspended root closure timed out; retain owned paths");
            } catch (Exception failure) { SecondaryErrors.Add(failure.ToString()); }
        }
        try { Close(ref child.Thread, "primary-thread-" + child.Pid); } catch (Exception failure) { SecondaryErrors.Add(failure.ToString()); }
        if (!retained) try { Close(ref child.Process, "unretained-root-" + child.Pid); } catch (Exception failure) { SecondaryErrors.Add(failure.ToString()); }
        try { Close(ref outputWriter, "parent-stdout-writer"); } catch (Exception failure) { SecondaryErrors.Add(failure.ToString()); }
        try { Close(ref errorWriter, "parent-stderr-writer"); } catch (Exception failure) { SecondaryErrors.Add(failure.ToString()); }
        if (input == new IntPtr(-1)) input = IntPtr.Zero;
        try { Close(ref input, "parent-NUL-input"); } catch (Exception failure) { SecondaryErrors.Add(failure.ToString()); }
        if (env != IntPtr.Zero) Marshal.FreeHGlobal(env);
        if (output != null) Read(output); if (error != null) Read(error);
        if (primary != null) throw new AggregateException("Owned start failed; primary and secondary errors retained", primary);
        if (SecondaryErrors.Count != 0) throw new InvalidOperationException("Owned start handle cleanup failed; see secondary errors");
        return child.Pid;
    }
    uint Wait(IntPtr handle, uint milliseconds, string identity, bool record) {
        uint value = WaitForSingleObject(handle, milliseconds);
        int error = value == Failed ? Marshal.GetLastWin32Error() : 0;
        if (record || value == Failed) Record("native-wait", identity,
            value == Signaled ? "signaled" : value == Timeout ? "timeout" : "native-failure", value, error);
        if (value == Failed) throw new Win32Exception(error, "Wait owned native identity " + identity);
        if (value != Signaled && value != Timeout) throw new InvalidOperationException("Unexpected native wait result " + value);
        return value;
    }
    public bool RootExited(uint pid) { Tracked value = Find(pid); return Wait(value.Handle, 0, Key(value.Identity), false) == Signaled; }
    public uint ExitCode(uint pid) {
        Tracked value = Find(pid); uint code; Check(GetExitCodeProcess(value.Handle, out code), "Read owned root exit " + Key(value.Identity)); return code;
    }
    public void Force() {
        Check(TerminateJobObject(control, 90), "Terminate only retained owned job");
        Record("owned-job-termination-requested", "owned-job", "valid-independent-control-handle", 0, 0);
    }
    public bool AwaitEmpty(int milliseconds, string phase) {
        if (milliseconds != 10000 && milliseconds != 5000) throw new ArgumentOutOfRangeException("milliseconds");
        Deadline deadline = new Deadline(milliseconds);
        while (Observe(deadline).Length != 0) {
            if (deadline.Remaining == 0) { Record(phase, "owned-job", "timeout", Timeout, 0); return false; }
            Thread.Sleep((int)Math.Min(10, deadline.Remaining));
        }
        Record(phase, "owned-job", "zero-current-members;elapsed-ms=" + deadline.Elapsed, Signaled, 0); return true;
    }
    public void UseDeniedQueryControl() {
        if (savedQuery != IntPtr.Zero) throw new InvalidOperationException("Query negative control already active");
        IntPtr denied = Duplicate(control, 8, "live-terminate-only-negative-query");
        savedQuery = query; query = denied; eligible = false;
        Record("negative-query-control", "owned-job", "valid-handle-lacks-JOB_OBJECT_QUERY;shutdown-control-remains-valid", 0, 0);
    }
    public void RestoreQueryControl() {
        if (savedQuery == IntPtr.Zero) throw new InvalidOperationException("No query negative control to restore");
        IntPtr denied = query; query = savedQuery; savedQuery = IntPtr.Zero;
        Close(ref denied, "negative-query-handle");
    }
    public int ProveNativeWaitFailure(uint pid) {
        Tracked process = Find(pid); IntPtr limited = Duplicate(process.Handle, 0x1000, "query-only-process-negative-wait");
        try {
            try { Wait(limited, 0, Key(process.Identity) + ":query-only-negative", true); }
            catch (Win32Exception failure) { if (failure.NativeErrorCode == 5) return failure.NativeErrorCode; throw; }
            throw new InvalidOperationException("Native wait without SYNCHRONIZE unexpectedly succeeded");
        } finally { Close(ref limited, "query-only-negative-wait"); }
    }
    public void VerifyCleanup() {
        VerifyCleanup(Stopwatch.StartNew());
    }
    public void VerifyCleanup(Stopwatch sharedVerification) {
        eligible = false; Deadline deadline = new Deadline(5000, sharedVerification);
        try {
            while (Observe(deadline).Length != 0) {
                if (deadline.Remaining == 0) throw new TimeoutException("Owned membership remains active at shared verification deadline; retain marker");
                Thread.Sleep((int)Math.Min(10, deadline.Remaining));
            }
            foreach (Tracked process in tracked) {
                if (Wait(process.Handle, deadline.Remaining, Key(process.Identity), true) != Signaled)
                    throw new TimeoutException("Owned process native wait timed out at shared deadline " + Key(process.Identity));
                IntPtr current = OpenProcess(ProcessAccess, false, process.Identity.Pid);
                int error = current == IntPtr.Zero ? Marshal.GetLastWin32Error() : 0;
                if (current == IntPtr.Zero) {
                    if (error != 87) throw new Win32Exception(error, "Creation-aware current PID check " + Key(process.Identity));
                    Record("creation-aware-closure", Key(process.Identity), "PID-absent", 0, error);
                } else {
                    try {
                        ulong creation = Created(current);
                        if (creation.ToString() == process.Identity.Creation && Wait(current, deadline.Remaining, Key(process.Identity), true) != Signaled)
                            throw new TimeoutException("Same owned creation identity still live at shared deadline");
                        Record("creation-aware-closure", Key(process.Identity), creation.ToString() == process.Identity.Creation ? "same-identity-signaled" : "PID-reused;other-identity-not-signaled-or-terminated", 0, 0);
                    } finally { Close(ref current, "creation-check-" + Key(process.Identity)); }
                }
            }
            foreach (Capture capture in captures) {
                bool completed;
                try { completed = capture.Reader != null && capture.Reader.Wait((int)deadline.Remaining); }
                catch (AggregateException failure) { throw new IOException("Owned pipe reader failed " + capture.Name, failure.Flatten()); }
                if (!completed) throw new TimeoutException("Owned pipe reader incomplete at shared deadline " + capture.Name);
                if (capture.Error != null || !capture.Eof) throw new IOException("Owned pipe did not prove actual EOF " + capture.Name + ":" + capture.Error);
                Record("reader-complete", capture.Name, "task-completed;actual-EOF;no-reader-error", 0, 0);
            }
            if (deadline.Elapsed > 5000) throw new TimeoutException("Shared verification deadline exceeded; cleanup refused");
            if (SecondaryErrors.Count != 0 || overflow) throw new InvalidOperationException("Earlier native/output failure prevents cleanup acceptance");
            eligible = true; Record("cleanup-eligible", "owned-job", "zero-members;all-native-waits-signaled;creation-aware-closure;all-pipes-EOF", 0, 0);
        } finally { LastVerificationMilliseconds = deadline.Elapsed; }
    }
    public PipeResult[] Output() {
        List<PipeResult> result = new List<PipeResult>();
        foreach (Capture capture in captures) lock (capture.Bytes) result.Add(new PipeResult { Name = capture.Name,
            Text = Encoding.UTF8.GetString(capture.Bytes.ToArray()), Bytes = capture.Bytes.Length, Eof = capture.Eof,
            Completed = capture.Reader != null && capture.Reader.IsCompleted, ReaderError = capture.Error, Closed = capture.Closed });
        return result.ToArray();
    }
    public void Dispose() {
        if (disposed) return;
        if (!eligible || savedQuery != IntPtr.Zero)
            throw new InvalidOperationException("Handle disposal/cleanup refused without verified eligibility");
        bool complete;
        if (QueryPids(out complete).Length != 0 || !complete)
            throw new InvalidOperationException("Handle disposal refused without a complete empty owned snapshot");
        foreach (Tracked process in tracked) { Close(ref process.Handle, "process-" + Key(process.Identity)); process.Closed = true; }
        foreach (Capture capture in captures) {
            if (!capture.Reader.IsCompleted || !capture.Eof || capture.Error != null) throw new IOException("Reader not settled before pipe disposal");
            capture.Stream.Dispose(); capture.Closed = true;
            Record("pipe-close", capture.Name, "closed-once-after-real-EOF-and-completion", 0, 0);
        }
        Close(ref query, "job-query-only"); Close(ref control, "job-control");
        disposed = true; eligible = false;
        Record("all-owned-handles-closed", "owned-job", "process;primary-thread;parent-writers;NUL;read-streams;query;job-control", 0, 0);
    }
}
