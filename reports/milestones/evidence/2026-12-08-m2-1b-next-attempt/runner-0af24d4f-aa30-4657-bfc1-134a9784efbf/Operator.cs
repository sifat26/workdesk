using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;

public sealed class WorkDeskBrowserOperator
{
    readonly WorkDeskRepairJob job;
    readonly Stopwatch lifetime = Stopwatch.StartNew();
    readonly object sync = new object();
    readonly Queue<string> commands = new Queue<string>();
    readonly ManualResetEvent stop = new ManualResetEvent(false);
    Thread ui, watchdog;
    Form form;
    Label status;
    string failure;
    volatile bool dismiss, ready;
    public string Failure { get { lock (sync) return failure; } }
    public bool Ready { get { return ready; } }
    public long ElapsedMilliseconds { get { return lifetime.ElapsedMilliseconds; } }
    void Fail(Exception error) {
        lock (sync) { if (failure == null) failure = error.ToString(); else failure += "\n" + error; }
        try { job.Force(); }
        catch (Exception secondary) { lock (sync) failure += "\nOwned shutdown failure: " + secondary; }
    }
    void Enqueue(string command) {
        lock (sync) {
            if (commands.Count >= 4) throw new InvalidOperationException("Operator command bound exceeded");
            commands.Enqueue(command);
        }
    }
    public string Next() { lock (sync) return commands.Count == 0 ? null : commands.Dequeue(); }
    public WorkDeskBrowserOperator(WorkDeskRepairJob ownedJob) {
        if (ownedJob == null || ownedJob.Closed) throw new ArgumentException("Missing owned job");
        job = ownedJob;
    }
    public void Start(string profile, string control) {
        if (ui != null) throw new InvalidOperationException("Operator already started");
        watchdog = new Thread(delegate() {
            try {
                while (!stop.WaitOne(20))
                    if (lifetime.ElapsedMilliseconds >= 1800000) throw new TimeoutException("Native 30-minute browser session expired");
            } catch (Exception error) { Fail(error); }
        });
        watchdog.IsBackground = true; watchdog.Name = "WorkDesk-owned-browser-lifetime"; watchdog.Start();
        ui = new Thread(delegate() {
            try {
                form = new Form { Text = "WorkDesk M2.1b - owned disposable run", Width = 940, Height = 420, StartPosition = FormStartPosition.CenterScreen };
                var instructions = new TextBox { Left = 12, Top = 12, Width = 890, Height = 125, Multiline = true, ReadOnly = true,
                    Text = "Only use the disposable Chrome profile below.\r\n" + profile + "\r\nControl directory:\r\n" + control +
                        "\r\nGrant this directory and complete Handshake before tests. Arm immediately before manual MV3 loading. Ten seconds includes loading and grant/readiness actions." };
                form.Controls.Add(instructions);
                string[] names = { "normal", "no-rng", "no-wasm", "finish", "abort" };
                string[] labels = { "Arm normal MV3 (10 s)", "Arm missing RNG (10 / 15 s)", "Arm no-WASM (10 / 15 s)", "Finish; close owned Chrome", "Abort owned run" };
                for (int index = 0; index < names.Length; index++) {
                    string command = names[index];
                    var button = new Button { Left = 12 + (index % 3) * 295, Top = 155 + (index / 3) * 50, Width = 280, Height = 42, Text = labels[index] };
                    button.Click += delegate(object sender, EventArgs args) {
                        try { Enqueue(command); }
                        catch (Exception error) { Fail(error); }
                    };
                    form.Controls.Add(button);
                }
                status = new Label { Left = 12, Top = 275, Width = 890, Height = 80, Text = "Starting owned supervision. No browser case has passed." };
                form.Controls.Add(status);
                form.FormClosing += delegate(object sender, FormClosingEventArgs args) {
                    if (!dismiss) { args.Cancel = true; try { Enqueue("abort"); } catch (Exception error) { Fail(error); } }
                };
                form.Shown += delegate(object sender, EventArgs args) {
                    ready = true;
                    if (dismiss) form.BeginInvoke(new Action(delegate() { form.Close(); }));
                };
                Application.Run(form);
            } catch (Exception error) { Fail(error); }
        });
        ui.IsBackground = true; ui.Name = "WorkDesk-owned-operator"; ui.SetApartmentState(ApartmentState.STA); ui.Start();
    }
    public void Status(string text) {
        if (text == null || text.Length > 2048) throw new ArgumentException("Unbounded operator status");
        if (form == null || !ready) return;
        form.BeginInvoke(new Action(delegate() { status.Text = text; }));
    }
    public void StopWithin(Stopwatch shared) {
        if (shared == null || !shared.IsRunning) throw new ArgumentException("Shared closure deadline required");
        stop.Set(); dismiss = true;
        if (form != null && ready) form.BeginInvoke(new Action(delegate() { form.Close(); }));
        foreach (Thread thread in new[] { watchdog, ui })
            if (thread != null && !thread.Join((int)Math.Max(0, 5000 - shared.ElapsedMilliseconds)))
                throw new TimeoutException("Operator did not settle within shared verification deadline");
        stop.Dispose();
        if (shared.ElapsedMilliseconds > 5000) throw new TimeoutException("Shared verification deadline exceeded while closing operator");
    }
}
