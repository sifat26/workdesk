using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;

public static class WorkDeskReadOnlyProcess {
    [StructLayout(LayoutKind.Sequential)] struct FileTime { public uint Low, High; }
    [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetProcessTimes(IntPtr handle,out FileTime creation,out FileTime exit,out FileTime kernel,out FileTime user);
    [DllImport("kernel32.dll",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
    public sealed class Call {
        public string Api, Result;
        public uint Pid, Access;
        public long BeforeMilliseconds, AfterMilliseconds;
        public int NativeError;
    }
    public sealed class Result {
        public uint Pid;
        public string SavedCreation, CurrentCreation, State, FailureApi, ExceptionType;
        public bool InputValid, DeadlineExceeded, Opened, QuerySucceeded, HandleClosed=true, Eligible;
        public long WaitResult=-1, ElapsedMilliseconds;
        public int NativeError;
        public List<Call> Calls=new List<Call>();
    }
    public static string Classify(Result r) {
        if(!r.InputValid) return "invalid-input";
        if(r.DeadlineExceeded) return "deadline-exceeded";
        if(r.Opened&&!r.HandleClosed) return "inspection-failed";
        if(!r.Opened) return r.FailureApi=="OpenProcess"&&r.NativeError==87 ? "historical-identity-exited-pid-absent" : "inspection-failed";
        if(!r.QuerySucceeded) return "inspection-failed";
        if(!String.Equals(r.SavedCreation,r.CurrentCreation,StringComparison.Ordinal)) return "different-reused-pid-identity";
        if(r.WaitResult==0) return "historical-identity-exited-signaled";
        if(r.WaitResult==258) return "same-owned-identity-live";
        return "inspection-failed";
    }
    public sealed class Session {
        readonly Stopwatch clock=Stopwatch.StartNew();
        readonly int budget;
        public Session(int milliseconds) { if(milliseconds<1||milliseconds>5000) throw new ArgumentOutOfRangeException("milliseconds"); budget=milliseconds; }
        Call Before(Result r,string api) {
            Call c=new Call {Api=api,Pid=r.Pid,Access=0x101000,BeforeMilliseconds=clock.ElapsedMilliseconds,Result="attempt"};
            r.Calls.Add(c); return c;
        }
        void After(Call c,int error,string value) {c.NativeError=error;c.Result=value;c.AfterMilliseconds=clock.ElapsedMilliseconds;}
        public Result Probe(uint pid,string savedCreation) {
            Result r=new Result {Pid=pid,SavedCreation=savedCreation};
            ulong parsed;
            r.InputValid=pid!=0&&UInt64.TryParse(savedCreation,NumberStyles.None,CultureInfo.InvariantCulture,out parsed)&&parsed!=0;
            if(!r.InputValid){r.State=Classify(r);return r;}
            if(clock.ElapsedMilliseconds>=budget){r.DeadlineExceeded=true;r.State=Classify(r);return r;}
            IntPtr handle=IntPtr.Zero;
            try {
                Call call=Before(r,"OpenProcess");
                handle=OpenProcess(0x101000,false,pid);
                int error=handle==IntPtr.Zero?Marshal.GetLastWin32Error():0;
                After(call,error,handle==IntPtr.Zero?"null":"inspection-handle-open");
                if(handle==IntPtr.Zero){r.FailureApi="OpenProcess";r.NativeError=error;}
                else {
                    r.Opened=true;r.HandleClosed=false;
                    FileTime creation,exit,kernel,user;
                    call=Before(r,"GetProcessTimes");
                    bool ok=GetProcessTimes(handle,out creation,out exit,out kernel,out user);
                    error=ok?0:Marshal.GetLastWin32Error();
                    After(call,error,ok?"success":"failure");
                    r.QuerySucceeded=ok;
                    if(!ok){r.FailureApi="GetProcessTimes";r.NativeError=error;}
                    else {
                        r.CurrentCreation=(((ulong)creation.High<<32)|creation.Low).ToString(CultureInfo.InvariantCulture);
                        if(String.Equals(r.SavedCreation,r.CurrentCreation,StringComparison.Ordinal)) {
                            call=Before(r,"WaitForSingleObject");
                            uint wait=WaitForSingleObject(handle,0);
                            error=wait==0xffffffff?Marshal.GetLastWin32Error():0;
                            After(call,error,wait.ToString(CultureInfo.InvariantCulture));
                            r.WaitResult=wait;
                            if(wait!=0&&wait!=258){r.FailureApi="WaitForSingleObject";r.NativeError=error;}
                        }
                    }
                }
            } catch(Exception ex) {
                r.ExceptionType=ex.GetType().FullName;
                if(r.FailureApi==null) r.FailureApi="managed-inspection-exception";
                r.QuerySucceeded=false;
            } finally {
                if(handle!=IntPtr.Zero) {
                    Call call=Before(r,"CloseHandle");
                    bool ok=CloseHandle(handle);
                    int error=ok?0:Marshal.GetLastWin32Error();
                    After(call,error,ok?"closed":"failure");
                    r.HandleClosed=ok;
                    if(!ok){r.FailureApi="CloseHandle";r.NativeError=error;}
                }
            }
            r.ElapsedMilliseconds=clock.ElapsedMilliseconds;
            r.DeadlineExceeded=r.ElapsedMilliseconds>=budget;
            r.State=Classify(r);
            r.Eligible=r.State=="historical-identity-exited-pid-absent"||r.State=="historical-identity-exited-signaled"||r.State=="different-reused-pid-identity";
            return r;
        }
    }
}
