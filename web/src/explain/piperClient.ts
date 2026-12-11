/**
 * Main-thread side of the Piper voice: same functions as piperVoice.ts, but the
 * work runs in a Web Worker (piperWorker.ts), so the page never freezes.
 */
import type { WorkerRequest, WorkerResponse } from './piperWorker.ts'
import type { PiperVoiceId } from './voices.ts'

type Pending = {
  onProgress: (share: number) => void
  resolve: (blob: Blob | undefined) => void
  reject: (error: Error) => void
}

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, Pending>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./piperWorker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    const job = pending.get(data.id)
    if (!job) return
    if (data.kind === 'progress') return job.onProgress(data.share)
    pending.delete(data.id)
    if (data.kind === 'done') job.resolve(data.blob)
    else job.reject(new Error(data.message))
  }
  return worker
}

function request(
  message:
    { kind: 'load'; voice: PiperVoiceId } | { kind: 'speak'; text: string; voice: PiperVoiceId },
  onProgress: (share: number) => void,
): Promise<Blob | undefined> {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    pending.set(id, { onProgress, resolve, reject })
    getWorker().postMessage({ ...message, id } as WorkerRequest)
  })
}

/** Downloads the model once (progress 0..1) and starts the voice. */
export async function loadVoice(
  voice: PiperVoiceId,
  onProgress: (share: number) => void,
): Promise<void> {
  await request({ kind: 'load', voice }, onProgress)
}

/** Audio (WAV) for one piece of text. */
export async function synthesize(
  text: string,
  voice: PiperVoiceId,
  onProgress: (share: number) => void,
): Promise<Blob> {
  const blob = await request({ kind: 'speak', text, voice }, onProgress)
  if (!blob) throw new Error('Piper lieferte kein Audio')
  return blob
}
