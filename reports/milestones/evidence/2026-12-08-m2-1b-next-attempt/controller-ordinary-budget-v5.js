const brokerEncoder = new TextEncoder();
class ControllerBrokerV5 {
  constructor(directory, allocation, runId) {
    if (allocation?.version !== 5 || allocation?.runId !== runId || allocation?.controlBytes !== 2048 ||
        allocation?.transientBytes !== 2048 || allocation?.totalMaximum !== 3054596 || allocation?.funded !== true)
      throw new Error('funded-native-broker-allocation-required');
    this.directory = directory;
    this.runId = runId;
    this.stopped = false;
    this.busy = false;
    this.exported = false;
  }
  async writeControl(name, value) {
    if (this.stopped || this.busy) throw new Error('broker-latched-or-busy');
    if (!['request.json', 'completed.json'].includes(name)) return this.fail('control-name');
    let bytes;
    try { bytes = brokerEncoder.encode(JSON.stringify(value)); }
    catch { return this.fail('control-serialization'); }
    if (bytes.length > 2048) return this.fail('control-limit');
    await this.commit(name, bytes);
  }
  async commit(name, bytes) {
    this.busy = true;
    let lock, writer;
    try {
      lock = await (await this.directory.getFileHandle('transient-write-slot')).createWritable({mode:'exclusive'});
      const previous = await (await this.directory.getFileHandle('completed.json')).getFile();
      if (previous.size > 2048) throw new Error('control-overflow');
      const text = await previous.text();
      if (text && JSON.parse(text).status === 'fail') throw new Error('broker-already-stopped');
      writer = await (await this.directory.getFileHandle(name)).createWritable({mode:'exclusive'});
      await writer.write(bytes); await writer.close(); writer = undefined;
      await lock.close(); lock = undefined;
    } catch (error) {
      this.stopped = true;
      const failures = [error];
      for (const stream of [writer, lock]) if (stream) {
        try { await stream.abort(); } catch (failure) { failures.push(failure); }
      }
      throw new AggregateError(failures, 'broker-control-failed');
    } finally { this.busy = false; }
  }
  async fail(reason) {
    this.stopped = true;
    await this.commit('completed.json', brokerEncoder.encode(JSON.stringify({version:1,runId:this.runId,
      sequence:2147483647,kind:'operation',caseId:'bridge-handshake',status:'fail'})));
    throw new Error(reason);
  }
  async exportResult(kind, value) {
    if (this.stopped || this.exported || !['ordinary','mv3-normal','mv3-no-rng','mv3-no-wasm'].includes(kind))
      return this.fail('export-slot');
    let bytes;
    try { bytes = brokerEncoder.encode(JSON.stringify(value)); }
    catch { return this.fail('export-serialization'); }
    if (bytes.length > 262144) return this.fail('export-size');
    const name = `public-${kind}-budget-v5.json`;
    for (let offset=0,index=0; offset<bytes.length || index===0; offset+=1024,index++) {
      const payload = btoa(String.fromCharCode(...bytes.subarray(offset,offset+1024)));
      await this.writeControl('request.json',{version:5,runId:this.runId,kind:'evidence',name,index,
        final:offset+1024>=bytes.length,payload});
      const start = performance.now();
      for (;;) {
        const file = await (await this.directory.getFileHandle('armed.json')).getFile();
        if (file.size > 2048) return this.fail('ack-size');
        const text = await file.text();
        const ack = text ? JSON.parse(text) : null;
        if (ack?.version===5 && ack.runId===this.runId && ack.name===name && ack.index===index && ack.status==='accepted') break;
        if (performance.now()-start>=5000) return this.fail('export-ack-timeout');
        await new Promise(resolve=>setTimeout(resolve,5));
      }
    }
    this.exported = true;
    return 'Evidence saved through the native output broker.';
  }
}

var evidenceLease;
// dist-page/shared/protocol.js
function requireGate(condition, category) {
  if (!condition)
    throw new Error(category);
}
function record(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
var caseIds = [
  "context",
  "ready-constants",
  "secure-rng-clear",
  "aead-aad",
  "aead-no-aad",
  "argon-tv0",
  "argon-tv20",
  "argon-tv21",
  "alter-key",
  "alter-aad",
  "alter-nonce",
  "alter-ciphertext",
  "alter-tag",
  "truncate-0",
  "truncate-15",
  "truncate-129",
  "key-31",
  "key-33",
  "nonce-23",
  "nonce-25",
  "salt-15",
  "salt-17",
  "ops-0",
  "mem-0",
  "alg-99",
  "output-1",
  "wrong-password-salt",
  "empty-binary"
];

// dist-page/page/bridge.js
var Bridge = class _Bridge {
  directory;
  runId;
  sequence = 0;
  prearmed;
  constructor(directory, runId2) {
    this.directory = directory;
    this.runId = runId2;
  }
  static async pick(expectedRun) {
    const platform = globalThis;
    requireGate("showDirectoryPicker" in platform, "directory-picker-unavailable");
    const picker = platform.showDirectoryPicker;
    requireGate(typeof picker === "function", "directory-picker-unavailable");
    const candidate = await picker.call(platform, { mode: "readwrite", id: "workdesk-m2-1b-control" });
    requireGate(candidate instanceof FileSystemDirectoryHandle && candidate.kind === "directory", "not-directory-handle");
    requireGate(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(expectedRun), "invalid-run-id");
    const marker = await (await candidate.getFileHandle("ownership.json")).getFile();
    requireGate(marker.size <= 2048, "marker-size");
    const parsed = JSON.parse(await marker.text());
    requireGate(record(parsed) && Object.keys(parsed).length === 3 && parsed["runId"] === expectedRun && parsed["purpose"] === "workdesk-m2-1b-browser-control", "control-owner-mismatch");
    evidenceLease = new ControllerBrokerV5(candidate, parsed.allocation, expectedRun);
    const bridge2 = new _Bridge(candidate, expectedRun);
    const acknowledgment = await bridge2.read();
    if (acknowledgment !== void 0) {
      requireGate(record(acknowledgment) && Object.keys(acknowledgment).length === 6 && acknowledgment["version"] === 1 && acknowledgment["runId"] === expectedRun && typeof acknowledgment["sequence"] === "number" && Number.isSafeInteger(acknowledgment["sequence"]) && acknowledgment["sequence"] > 0 && typeof acknowledgment["kind"] === "string" && typeof acknowledgment["caseId"] === "string" && /^[a-z0-9-]{1,80}$/.test(acknowledgment["caseId"]), "invalid-existing-acknowledgment");
      requireGate(acknowledgment["status"] === "accepted" || acknowledgment["status"] === "armed" && acknowledgment["sequence"] === 1 && acknowledgment["kind"] === "readiness", "pending-native-operation");
      bridge2.sequence = acknowledgment["sequence"];
      if (acknowledgment["status"] === "armed")
        bridge2.prearmed = {
          version: 1,
          runId: expectedRun,
          sequence: 1,
          kind: "readiness",
          caseId: acknowledgment["caseId"],
          status: "armed"
        };
    }
    return bridge2;
  }
  async read() {
    const file = await (await this.directory.getFileHandle("armed.json")).getFile();
    requireGate(file.size <= 2048, "acknowledgment-size");
    const text = await file.text();
    return text.length === 0 ? void 0 : JSON.parse(text);
  }
  async write(name, value) {
    const text = JSON.stringify(value);
    requireGate(new TextEncoder().encode(text).length <= 2048, "control-record-size");
    await evidenceLease.writeControl(name, value);
  }
  async initialReadiness(caseId, operation) {
    const value = this.prearmed;
    requireGate(value?.caseId === caseId && value.kind === "readiness" && value.sequence === 1, "initial-readiness-not-prearmed");
    this.prearmed = void 0;
    return this.complete(value, operation);
  }
  async wait(value, status) {
    const started = performance.now();
    for (; ; ) {
      const parsed = await this.read();
      if (record(parsed) && Object.keys(parsed).length === 6 && parsed["version"] === 1 && parsed["runId"] === this.runId && parsed["sequence"] === value.sequence && parsed["kind"] === value.kind && parsed["caseId"] === value.caseId && parsed["status"] === status)
        return;
      requireGate(performance.now() - started < 5e3, "native-acknowledgment-missing");
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }
  async run(kind, caseId, operation) {
    requireGate(!this.prearmed, "initial-readiness-still-pending");
    const value = { version: 1, runId: this.runId, sequence: ++this.sequence, kind, caseId, status: "request" };
    await this.write("request.json", value);
    await this.wait(value, "armed");
    return this.complete(value, operation);
  }
  async complete(value, operation) {
    try {
      const output2 = await operation();
      await this.write("completed.json", { ...value, status: "pass" });
      await this.wait(value, "accepted");
      return output2;
    } catch (error) {
      try {
        await this.write("completed.json", { ...value, status: "fail" });
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], "operation-and-failure-record-write-failed");
      }
      throw error;
    }
  }
};

// dist-page/page/page.js
var element = document.querySelector("pre");
requireGate(element instanceof HTMLPreElement, "missing-output");
var output = element;
var runId = "0af24d4f-aa30-4657-bfc1-134a9784efbf";
var variant = document.body.dataset["variant"];
requireGate(variant === "normal" || variant === "no-rng" || variant === "no-wasm", "invalid-fixture-variant");
var bridge;
var sequence = 0;
var busy = false;
var openPorts = 0;
var closedPorts = 0;
var worker;
var frame;
var service;
var lifecycle;
var results = [];
function display(value) {
  output.textContent = JSON.stringify(value, null, 2);
}
function publicState(value) {
  requireGate(record(value) && record(value["state"]), "missing-public-state");
  const state = value["state"];
  requireGate(typeof state["generation"] === "string" && /^[0-9a-f-]{36}$/.test(state["generation"]) && typeof state["locked"] === "boolean" && typeof state["canaryPresent"] === "boolean", "invalid-public-state");
  return { generation: state["generation"], locked: state["locked"], canaryPresent: state["canaryPresent"] };
}
async function send(action, caseId, context) {
  requireGate(openPorts === 0, "concurrent-message-forbidden");
  const channel = new MessageChannel();
  openPorts += 2;
  const input = { version: 1, id: ++sequence, action, caseId };
  try {
    const response = new Promise((resolve, reject) => {
      channel.port1.onmessage = (event) => resolve(event.data);
      channel.port1.onmessageerror = () => reject(new Error("message-deserialization-failed"));
    });
    if (context === "page") {
      requireGate(frame?.contentWindow, "page-not-created");
      frame.contentWindow.postMessage(input, location.origin, [channel.port2]);
    } else if (context === "dedicated") {
      requireGate(worker, "worker-not-created");
      worker.postMessage(input, [channel.port2]);
    } else {
      requireGate(service, "manifest-worker-not-discovered");
      service.postMessage(input, [channel.port2]);
    }
    const value = await response;
    results.push(value);
    requireGate(record(value) && value["version"] === 1 && value["id"] === input.id && value["status"] === "pass" && value["context"] === context && value["caseId"] === caseId && typeof value["milliseconds"] === "number" && value["milliseconds"] >= 0 && value["milliseconds"] < 5e3, "context-result-failed");
    return value;
  } finally {
    channel.port1.onmessage = null;
    channel.port1.onmessageerror = null;
    channel.port1.close();
    channel.port2.close();
    openPorts -= 2;
    closedPorts += 2;
  }
}
function destroy() {
  requireGate(openPorts === 0, "pending-port-at-target-destruction");
  worker?.terminate();
  worker = void 0;
  frame?.remove();
  frame = void 0;
  service = void 0;
}
async function create(context, fault2 = void 0) {
  destroy();
  if (context === "page") {
    const created = document.createElement("iframe");
    frame = created;
    created.src = fault2 ? `./${fault2}.html` : "./target.html";
    await new Promise((resolve, reject) => {
      created.onload = () => resolve();
      created.onerror = () => reject(new Error("page-load-failed"));
      document.body.append(created);
    });
  } else if (context === "dedicated") {
    worker = new Worker(fault2 ? `./worker-${fault2}.js` : "./worker.js", { type: "module", name: "workdesk-owned-dedicated" });
  } else {
    requireGate(location.protocol === "chrome-extension:", "not-extension-controller");
    const registration = await navigator.serviceWorker.getRegistration();
    requireGate(registration?.active && registration.active.scriptURL === new URL("./service-worker.js", location.href).href && registration.scope === new URL("./", location.href).href, "manifest-registration-unavailable");
    service = registration.active;
    results.push({ kind: "manifest-registration", scope: registration.scope, scriptURL: service.scriptURL, extensionId: location.host });
  }
  if (!fault2)
    await send("ready", "ready", context);
}
async function normal(context) {
  requireGate(bridge && variant === "normal", "normal-control-unavailable");
  await bridge.run("readiness", `${context}-ready`, () => create(context));
  await bridge.run("group-begin", `${context}-group`, async () => {
  });
  for (const id of caseIds) {
    const value = await bridge.run("operation", `${context}-${id}`, () => send("case", id, context));
    display({ context, latest: value });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await bridge.run("group-end", `${context}-group`, async () => {
  });
  destroy();
  display({ outcome: "normal-context-pass", context, cases: 28, openPorts, closedPorts, results });
}
async function fault(context, kind) {
  requireGate(bridge, "control-directory-not-granted");
  const id = kind === "no-rng" ? "missing-rng" : kind === "no-wasm" ? "wasm-csp" : "provider-failure";
  await bridge.run("fault-begin", `${context}-${id}`, async () => {
  });
  if (kind === "provider") {
    requireGate(variant === "normal", "provider-needs-normal-fixture");
    await bridge.run("readiness", `${context}-ready`, () => create(context));
  } else {
    requireGate(context !== "mv3" || variant === kind, "wrong-manifest-fault-variant");
    await bridge.run("readiness", `${context}-fault-ready`, () => create(context, kind));
  }
  const value = await bridge.run("operation", `${context}-${id}`, () => send(kind === "provider" ? "provider-failure" : "ready", id, context));
  await bridge.run("fault-end", `${context}-${id}`, async () => {
  });
  destroy();
  display({ outcome: "dependency-failure-case-pass", context, caseId: id, value, openPorts, closedPorts });
}
async function beginLifecycle(mode) {
  requireGate(bridge && variant === "normal" && !lifecycle, "lifecycle-unavailable");
  await bridge.run("readiness", "mv3-ready", () => create("mv3"));
  const before = publicState(await bridge.run("operation", `mv3-${mode}-begin`, () => send("populate", "populate", "mv3")));
  requireGate(!before.locked && before.canaryPresent && openPorts === 0, "volatile-canary-not-populated");
  lifecycle = { mode, before, began: performance.now() };
  service = void 0;
  display({
    outcome: "manual-lifecycle-observation-required",
    mode,
    before,
    openPorts,
    closedPorts,
    instruction: mode === "debugger" ? "Keep the owned worker inspector open for at least 45 seconds." : mode === "explicit" ? "Use the owned worker DevTools Stop control, then close the inspector." : "Close all inspectors and observe the real inactive worker UI for at least 45 seconds, within 90 seconds. No page timer, message or port runs during this wait."
  });
}
async function finishLifecycle() {
  requireGate(bridge && lifecycle, "lifecycle-not-started");
  const current = lifecycle, elapsed = performance.now() - current.began;
  requireGate(current.mode === "explicit" || elapsed >= 45e3 && elapsed <= 9e4, "lifecycle-observation-window");
  await bridge.run("readiness", "mv3-ready", () => create("mv3"));
  const after = publicState(await bridge.run("operation", `mv3-${current.mode}-wake`, () => send("state", "state", "mv3")));
  if (current.mode === "debugger")
    requireGate(after.generation === current.before.generation && !after.locked && after.canaryPresent, "debugger-keepalive-not-observed");
  else
    requireGate(after.generation !== current.before.generation && after.locked && !after.canaryPresent, "locked-new-generation-not-observed");
  await bridge.run("operation", `mv3-${current.mode}-kat`, () => send("case", "aead-aad", "mv3"));
  if (!after.locked)
    await bridge.run("operation", "mv3-lock", () => send("lock", "lock", "mv3"));
  results.push({
    kind: "lifecycle",
    mode: current.mode,
    before: current.before,
    after,
    milliseconds: elapsed,
    openPorts,
    closedPorts,
    manualUiEvidenceRequired: true
  });
  lifecycle = void 0;
  destroy();
  display({ outcome: "lifecycle-runtime-evidence-collected", results });
}
async function dedicatedReset() {
  requireGate(bridge && variant === "normal", "dedicated-reset-unavailable");
  await bridge.run("readiness", "dedicated-ready", () => create("dedicated"));
  const before = publicState(await bridge.run("operation", "dedicated-reset-begin", () => send("populate", "populate", "dedicated")));
  requireGate(before.canaryPresent && !before.locked && openPorts === 0, "dedicated-canary-not-populated");
  destroy();
  await bridge.run("readiness", "dedicated-ready", () => create("dedicated"));
  const after = publicState(await bridge.run("operation", "dedicated-reset-wake", () => send("state", "state", "dedicated")));
  requireGate(before.generation !== after.generation && after.locked && !after.canaryPresent && openPorts === 0, "dedicated-reset-not-proved");
  results.push({ kind: "dedicated-reset", before, after, openPorts, closedPorts });
  destroy();
  display({ results });
}
for (const button of document.querySelectorAll("button"))
  button.addEventListener("click", () => {
    if (busy)
      return;
    busy = true;
    void (async () => {
      if (button.id === "grant") {
        bridge = await Bridge.pick(runId);
        display({ controlGranted: true, runId });
      } else if (button.id === "handshake") {
        requireGate(bridge, "control-directory-not-granted");
        await bridge.run("operation", "bridge-handshake", async () => {
        });
        display({ handshake: "accepted" });
      } else if (button.id === "initial-mv3") {
        requireGate(bridge, "initial-control-unavailable");
        if (variant === "normal") {
          await bridge.initialReadiness("mv3-initial-ready", () => create("mv3"));
          destroy();
          display({ initialManifestReadiness: "accepted", results });
        } else {
          const faultVariant = variant;
          const caseId = faultVariant === "no-rng" ? "missing-rng" : "wasm-csp";
          await bridge.initialReadiness(`mv3-initial-${faultVariant}`, async () => {
            requireGate(location.protocol === "chrome-extension:", "not-extension-controller");
            const registration = await navigator.serviceWorker.getRegistration();
            requireGate(!registration?.active && !registration?.installing && !registration?.waiting, "fault-registration-unexpectedly-live");
            results.push({
              kind: "fault-registration-absence",
              context: "mv3",
              caseId,
              extensionId: location.host,
              scriptURL: new URL("./service-worker.js", location.href).href,
              status: "pending-browser-error-evidence",
              normalCases: 0,
              failureCases: 0
            });
          });
          display({
            outcome: "browser-error-evidence-required",
            caseId,
            results,
            instruction: "Capture the actual owned extension Errors entry now. Paste its sanitized text below. Absence alone never passes this case."
          });
        }
      } else if (button.id === "registration-error") {
        requireGate(bridge && variant !== "normal", "fault-evidence-unavailable");
        const field = document.querySelector("textarea");
        requireGate(field instanceof HTMLTextAreaElement, "missing-registration-error-input");
        const text = field.value;
        requireGate(text.length > 0 && new TextEncoder().encode(text).length <= 2048 && /service.worker|service-worker\.js/i.test(text), "missing-real-registration-error");
        requireGate(variant === "no-wasm" ? /wasm|WebAssembly/i.test(text) && /content.security.policy|unsafe-eval|wasm-unsafe-eval/i.test(text) : /getRandomValues|secure.random|crypto.*(undefined|unavailable|not defined)/i.test(text), "wrong-registration-error-category");
        const caseId = variant === "no-rng" ? "missing-rng" : "wasm-csp";
        await bridge.run("operation", `mv3-${caseId}`, async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          requireGate(!registration?.active && !registration?.installing && !registration?.waiting, "fault-registration-became-live");
          results.push({
            kind: "operator-transcribed-browser-error",
            context: "mv3",
            caseId,
            text,
            status: "pending-independent-ui-corroboration",
            failureCases: 0
          });
        });
        await bridge.run("fault-end", `mv3-${caseId}`, async () => {
        });
        field.value = "";
        destroy();
        display({ outcome: "registration-error-collected-not-yet-credited", results, openPorts, closedPorts });
      } else if (button.id === "page" || button.id === "dedicated" || button.id === "mv3")
        await normal(button.id);
      else if (button.id === "dedicated-reset")
        await dedicatedReset();
      else if (button.id === "lifecycle-end")
        await finishLifecycle();
      else if (["debugger", "explicit", "natural"].includes(button.id))
        await beginLifecycle(button.id);
      else if (button.dataset["fault"] && button.dataset["context"]) {
        const context = button.dataset["context"], kind = button.dataset["fault"];
        requireGate((context === "page" || context === "dedicated" || context === "mv3") && (kind === "no-rng" || kind === "no-wasm" || kind === "provider"), "invalid-fault-selector");
        await fault(context, kind);
      } else if (button.id === "export") {
        const value = { runId, variant, results, openPorts, closedPorts };
        requireGate(new TextEncoder().encode(JSON.stringify(value)).length <= 262144, "result-size");
        const kind = location.protocol === 'chrome-extension:' ? 'mv3-'+variant : 'ordinary';
        output.textContent = await evidenceLease.exportResult(kind, value);
      } else
        throw new Error("unknown-controller-action");
    })().catch((error) => {
      destroy();
      display({ outcome: "BLOCKED", reason: error instanceof Error ? error.message : "unknown-failure", results, openPorts, closedPorts });
    }).finally(() => {
      busy = false;
    });
  });
display({ runId, variant, status: "grant-exact-owned-control-directory-before-tests", cryptoStarted: false });
