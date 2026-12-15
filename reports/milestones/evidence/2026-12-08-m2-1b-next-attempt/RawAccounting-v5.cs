using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

public static class WorkDeskRawV5 {
    const string Workspace="G:\\WorkDesk_Project";
    static long Tree(string path,bool temporary,bool logs) {
        long bytes=0;
        var stack=new Stack<string>();stack.Push(path);
        while(stack.Count!=0) {
            string next=stack.Pop();
            FileAttributes attributes=File.GetAttributes(next);
            if((attributes&FileAttributes.ReparsePoint)!=0) continue;
            if((attributes&FileAttributes.Directory)!=0) {
                string name=Path.GetFileName(next);
                if(temporary && new[]{"profile","node_modules","store","cache","config","tmp"}.Contains(name)) continue;
                if(logs && (name=="node_modules" || name=="cache")) continue;
                foreach(string child in Directory.EnumerateFileSystemEntries(next)) stack.Push(child);
            } else if(!logs || next.EndsWith(".log",StringComparison.OrdinalIgnoreCase))
                bytes=checked(bytes+new FileInfo(next).Length);
        }
        return bytes;
    }
    public static long Measure() {
        long bytes=347682L+25446L+44315L+29582L+29325L;
        string history="C:\\Users\\sifat\\.copilot\\session-state\\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\\files";
        foreach(string path in Directory.EnumerateFileSystemEntries(history,"m2-1b*")) bytes+=Tree(path,false,false);
        bytes+=Tree("C:\\Users\\sifat\\.copilot\\session-state\\03aea6ad-3a03-446d-af12-d2f2c3b78564\\files",false,false);
        foreach(string path in Directory.EnumerateDirectories(Path.GetTempPath(),"workdesk-m2-1b-*")) bytes+=Tree(path,true,false);
        foreach(string relative in new[]{"reports\\milestones","reports\\milestones\\evidence"})
            foreach(string path in Directory.EnumerateFiles(Path.Combine(Workspace,relative),"*m2-1b*")) bytes+=Tree(path,false,false);
        foreach(string relative in new[]{"reports\\milestones\\evidence\\2026-12-08-m2-1b-supervisor-repair","reports\\milestones\\evidence\\2026-12-08-m2-1b-next-attempt"})
            bytes+=Tree(Path.Combine(Workspace,relative),false,false);
        foreach(string relative in new[]{"docs\\CURRENT_STATUS.md","docs\\DECISIONS.md","docs\\M2_IMPLEMENTATION_PLAN.md","reports\\latest-session.md"})
            bytes+=Tree(Path.Combine(Workspace,relative),false,false);
        foreach(string relative in new[]{"apps","packages",".turbo"}) {
            string path=Path.Combine(Workspace,relative);
            if(Directory.Exists(path)) bytes+=Tree(path,false,true);
        }
        return bytes;
    }
    public static Func<long> Reader() {return Measure;}
}
