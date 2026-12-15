export function installControlTransport(Controller, endpoint, token, runId) {
  const url = new URL(endpoint);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.pathname !== '/' ||
      url.search || url.hash || url.username || url.password || !/^[a-f0-9]{64}$/.test(token))
    throw new Error('exact-owned-control-endpoint-required');
  Controller.prototype.commit = async function(name, bytes) {
    if (this.stopped || this.busy) throw new Error('broker-latched-or-busy');
    if (!['request.json', 'completed.json'].includes(name) || bytes.length > 2048) {
      this.stopped = true;
      throw new Error('control-limit');
    }
    this.busy = true;
    try {
      const response = await fetch(new URL(`broker-control/${name}`, url), {
        method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
        headers: {'Content-Type':'application/json','X-Workdesk-Control':token,'X-Workdesk-Run':runId},
        body: bytes, signal: AbortSignal.timeout(5000),
      });
      if (response.status !== 204) throw new Error('native-broker-refused');
    } catch (error) { this.stopped = true; throw error; }
    finally { this.busy = false; }
  };
  Controller.prototype.fail = async function(reason) {
    if (!this.stopped) {
      try {
        await this.commit('completed.json', new TextEncoder().encode(JSON.stringify({version:1,runId,
          sequence:2147483647,kind:'operation',caseId:'bridge-handshake',status:'fail'})));
      } finally { this.stopped = true; }
    }
    throw new Error(reason);
  };
}
