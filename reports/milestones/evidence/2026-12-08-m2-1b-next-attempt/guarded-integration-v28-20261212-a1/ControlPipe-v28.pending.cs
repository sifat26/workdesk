using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading;

public sealed class WorkDeskControlPipeV8 : IDisposable {
    readonly object broker;
    readonly HashSet<string> names;
    readonly string pipeName;
    readonly Thread thread;
    readonly object sync=new object();
    NamedPipeServerStream active;
    volatile bool stopping;
    public string Failure {get;private set;}
    public WorkDeskControlPipeV8(object writer,string name,string[] allowed) {
        if(writer==null || allowed==null || allowed.Length==0) throw new ArgumentException("Bounded capture broker required");
        broker=writer;pipeName=name;names=new HashSet<string>(allowed,StringComparer.Ordinal);
        thread=new Thread(Run);thread.IsBackground=true;thread.Start();
    }
    static byte[] Read(Stream stream,int count) {
        if(count<0 || count>2048) throw new IOException("Capture length refused");
        byte[] bytes=new byte[count];int offset=0;
        var clock=System.Diagnostics.Stopwatch.StartNew();
        while(offset<count) {
            int left=5000-(int)clock.ElapsedMilliseconds;
            var read=stream.ReadAsync(bytes,offset,count-offset);
            if(left<=0 || !read.Wait(left)) throw new TimeoutException("Capture read deadline");
            if(read.Result==0) throw new EndOfStreamException();
            offset+=read.Result;
        }
        return bytes;
    }
    void Run() {
        try {
            var security=new PipeSecurity();
            using(var identity=WindowsIdentity.GetCurrent()) {
                security.SetAccessRuleProtection(true,false);
                security.SetOwner(identity.User);
                security.AddAccessRule(new PipeAccessRule(identity.User,PipeAccessRights.FullControl,AccessControlType.Allow));
            }
            while(!stopping) {
                using(var pipe=new NamedPipeServerStream(pipeName,PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous,4096,4096,security)) {
                    lock(sync) {if(stopping) return;active=pipe;}
                    pipe.WaitForConnection();
                    int length=BitConverter.ToInt32(Read(pipe,4),0);
                    if(length<1 || length>128) throw new IOException("Capture name length");
                    string name=new UTF8Encoding(false,true).GetString(Read(pipe,length));
                    if(!names.Contains(name)) throw new IOException("Unlisted capture slot");
                    byte[] bytes=Read(pipe,BitConverter.ToInt32(Read(pipe,4),0));
                    broker.GetType().GetMethod("WriteControl").Invoke(broker,new object[]{"control-budget-v5\\"+name,bytes});
                    pipe.WriteByte(1);pipe.Flush();
                    lock(sync) active=null;
                }
            }
        } catch(Exception error) {
            if(!stopping) {
                Failure=error.GetType().FullName;
                try {broker.GetType().GetMethod("Stop").Invoke(broker,new object[]{"external-capture"});}
                catch(Exception stopError) {Failure+=";"+stopError.GetType().FullName;}
            }
        }
    }
    public static void Submit(string pipeName,string name,byte[] bytes) {
        byte[] key=new UTF8Encoding(false,true).GetBytes(name);
        if(key.Length<1 || key.Length>128 || bytes==null || bytes.Length>2048) throw new IOException("Capture bounds");
        using(var pipe=new NamedPipeClientStream(".",pipeName,PipeDirection.InOut,PipeOptions.Asynchronous)) {
            pipe.Connect(1000);
            using(var frame=new MemoryStream()) {
                using(var output=new BinaryWriter(frame,Encoding.UTF8,true)) {output.Write(key.Length);output.Write(key);output.Write(bytes.Length);output.Write(bytes);}
                byte[] input=frame.ToArray();
                if(!pipe.WriteAsync(input,0,input.Length).Wait(5000)) throw new TimeoutException("Capture send deadline");
            }
            if(Read(pipe,1)[0]!=1) throw new IOException("Capture not committed");
        }
    }
    public void Dispose() {
        stopping=true;
        lock(sync) {if(active!=null) active.Dispose();}
        if(!thread.Join(5000)) throw new TimeoutException("Capture pipe did not settle");
    }
}
