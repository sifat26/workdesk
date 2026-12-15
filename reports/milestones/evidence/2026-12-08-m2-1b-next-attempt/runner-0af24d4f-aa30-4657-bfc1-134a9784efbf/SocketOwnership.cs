using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class WorkDeskSocketOwnership
{
    public sealed class Listener { public uint Pid; public int Port; public string Address; }
    [DllImport("iphlpapi.dll", SetLastError=false)]
    static extern uint GetExtendedTcpTable(IntPtr table, ref int bytes, bool sorted, int family, int kind, uint reserved);
    public static Listener[] ForPort(int port)
    {
        if(port<1 || port>65535) throw new ArgumentOutOfRangeException("port");
        var watch=Stopwatch.StartNew();
        int bytes=0; uint result=GetExtendedTcpTable(IntPtr.Zero,ref bytes,false,2,5,0);
        if(result!=122 || bytes<4 || bytes>1048576) throw new Win32Exception((int)result,"Bounded IPv4 table sizing failed");
        for(int attempt=0;attempt<3;attempt++) {
            if(watch.ElapsedMilliseconds>=1000) throw new TimeoutException("IPv4 ownership query deadline exceeded");
            IntPtr table=Marshal.AllocHGlobal(bytes);
            try {
                int capacity=bytes;
                result=GetExtendedTcpTable(table,ref bytes,false,2,5,0);
                if(result==122) { if(bytes>1048576) throw new InvalidOperationException("IPv4 table exceeds 1 MiB"); continue; }
                if(result!=0) throw new Win32Exception((int)result,"IPv4 listener ownership query failed");
                int rows=Marshal.ReadInt32(table);
                if(rows<0 || rows>16384 || 4L+24L*rows>capacity) throw new InvalidOperationException("Invalid bounded IPv4 table");
                var listeners=new List<Listener>();
                for(int index=0;index<rows;index++) {
                    int offset=4+24*index;
                    if(Marshal.ReadInt32(table,offset)!=2) continue;
                    int localPort=(Marshal.ReadByte(table,offset+8)<<8)|Marshal.ReadByte(table,offset+9);
                    if(localPort!=port) continue;
                    string address=Marshal.ReadByte(table,offset+4)+"."+Marshal.ReadByte(table,offset+5)+"."+Marshal.ReadByte(table,offset+6)+"."+Marshal.ReadByte(table,offset+7);
                    listeners.Add(new Listener {Pid=unchecked((uint)Marshal.ReadInt32(table,offset+20)),Port=localPort,Address=address});
                }
                if(watch.ElapsedMilliseconds>=1000) throw new TimeoutException("IPv4 ownership query deadline exceeded");
                return listeners.ToArray();
            } finally {Marshal.FreeHGlobal(table);}
        }
        throw new InvalidOperationException("IPv4 table changed repeatedly; ownership unverified");
    }
}
