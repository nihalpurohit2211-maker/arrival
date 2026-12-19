import { parentPort, workerData } from 'node:worker_threads'
import { Store } from '../src/store.ts'
import type { Command } from '../src/domain.ts'

const store = new Store(workerData.path)
const gate = new Int32Array(workerData.gate)
parentPort!.on('message', (cmd: Command | null) => {
  if (!cmd) {
    store.close()
    parentPort!.close()
    return
  }
  parentPort!.postMessage('ready')
  if (Atomics.wait(gate, 0, 0, 10000) === 'timed-out') throw Error('Harness barrier timeout')
  try {
    parentPort!.postMessage(store.execute(cmd))
  } catch (err) {
    parentPort!.postMessage({ error: String(err) })
  }
})
