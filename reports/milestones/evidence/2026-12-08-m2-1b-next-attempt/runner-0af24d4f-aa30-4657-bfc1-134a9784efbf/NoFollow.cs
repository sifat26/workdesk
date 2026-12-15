using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class WorkDeskNoFollowProof
{
    [StructLayout(LayoutKind.Sequential)] struct FileTime { public uint Low, High; }
    [StructLayout(LayoutKind.Sequential)] struct Information {
        public uint Attributes; public FileTime Creation, Access, Write;
        public uint Volume, SizeHigh, SizeLow, Links, IndexHigh, IndexLow;
    }
    public sealed class Identity {
        public string Path, Kind, NativeTarget, Creation, FileIndex;
        public uint Volume;
    }
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern IntPtr CreateFile(string path, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool GetFileInformationByHandle(IntPtr handle, out Information information);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool DeviceIoControl(IntPtr handle, uint code, IntPtr input, uint inputBytes, byte[] output, uint outputBytes, out uint returned, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
    public static Identity[] Exclusive(string[] paths, string[] kinds, string[] targets) {
        if(paths.Length!=kinds.Length || paths.Length!=targets.Length || paths.Length>2048) throw new ArgumentException("Invalid bounded cleanup inventory");
        List<IntPtr> handles=new List<IntPtr>(); List<Identity> identities=new List<Identity>();
        List<Exception> failures=new List<Exception>(); Stopwatch clock=Stopwatch.StartNew();
        try {
            for(int index=0;index<paths.Length;index++) {
                if(clock.ElapsedMilliseconds>=5000) throw new TimeoutException("Shared exclusive-verification deadline expired; retain owned paths");
                // OPEN_REPARSE_POINT proves the junction itself without opening its target twice.
                IntPtr handle=CreateFile(paths[index],0x80000000,0,IntPtr.Zero,3,0x02200000,IntPtr.Zero);
                int error=handle==new IntPtr(-1)?Marshal.GetLastWin32Error():0;
                if(handle==new IntPtr(-1)) throw new Win32Exception(error,"Exclusive no-follow proof failed: "+paths[index]);
                handles.Add(handle);
                Information info; bool ok=GetFileInformationByHandle(handle,out info); error=ok?0:Marshal.GetLastWin32Error();
                if(!ok) throw new Win32Exception(error,"Current file identity query failed: "+paths[index]);
                bool directory=(info.Attributes&0x10)!=0, reparse=(info.Attributes&0x400)!=0;
                string kind=reparse?"link":directory?"directory":"file";
                if(kind!=kinds[index] || (reparse&&!directory)) throw new InvalidOperationException("Current entry kind changed: "+paths[index]);
                Identity identity=new Identity {Path=paths[index],Kind=kind,Volume=info.Volume,
                    Creation=(((ulong)info.Creation.High<<32)|info.Creation.Low).ToString(),
                    FileIndex=(((ulong)info.IndexHigh<<32)|info.IndexLow).ToString()};
                if(reparse) {
                    byte[] data=new byte[16384]; uint returned;
                    ok=DeviceIoControl(handle,0x000900a8,IntPtr.Zero,0,data,(uint)data.Length,out returned,IntPtr.Zero);
                    error=ok?0:Marshal.GetLastWin32Error();
                    if(!ok) throw new Win32Exception(error,"Native junction query failed: "+paths[index]);
                    if(returned<16 || BitConverter.ToUInt32(data,0)!=0xa0000003) throw new InvalidOperationException("Expected an owned mount-point junction");
                    int offset=16+BitConverter.ToUInt16(data,8), length=BitConverter.ToUInt16(data,10);
                    if(length%2!=0 || offset+length>returned) throw new InvalidOperationException("Invalid native junction data");
                    string target=Encoding.Unicode.GetString(data,offset,length);
                    if(!target.StartsWith(@"\??\",StringComparison.Ordinal)) throw new InvalidOperationException("Unexpected native junction target form");
                    identity.NativeTarget=target.Substring(4);
                    if(!String.Equals(identity.NativeTarget,targets[index],StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("Native junction target changed: "+paths[index]);
                }
                identities.Add(identity);
            }
        } catch(Exception failure) { failures.Add(failure); }
        foreach(IntPtr handle in handles) if(!CloseHandle(handle)) {
            int error=Marshal.GetLastWin32Error(); failures.Add(new Win32Exception(error,"Exclusive no-follow handle close failed"));
        }
        if(clock.ElapsedMilliseconds>=5000) failures.Add(new TimeoutException("Shared exclusive-verification/closure deadline exceeded"));
        if(failures.Count!=0) throw new AggregateException("Exact owned-tree proof failed; retain remaining paths",failures);
        return identities.ToArray();
    }
}
