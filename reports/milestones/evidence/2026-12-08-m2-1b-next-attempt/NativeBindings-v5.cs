using System;
using System.Reflection;

public sealed class WorkDeskWriterCallbacksV5 {
    object job;
    public void Attach(object ownedJob) {
        if(job!=null || ownedJob==null) throw new InvalidOperationException("One owned job only");
        job=ownedJob;
    }
    public Func<string> StopOwned() {
        return delegate {
            if(job==null) return "NO RUNTIME STARTED";
            job.GetType().GetMethod("Force").Invoke(job,null);
            // The runner must still verify bridges, operator, handles and pipes.
            return "FAILED";
        };
    }
    public static Action<string,byte[]> ResultWriter(object broker) {
        MethodInfo write=broker.GetType().GetMethod("Write");
        return delegate(string name,byte[] bytes) {write.Invoke(broker,new object[]{name,bytes});};
    }
}
