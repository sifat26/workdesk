const brokerEncoder = new TextEncoder();
export class ControllerBrokerV5 {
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
