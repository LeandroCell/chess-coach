/**
 * Web Worker for the Piper voice: synthesis takes up to a second or two of heavy
 * computation, which would freeze the page (e.g. while stepping through a game).
 */
import { loadVoice, synthesize } from './piperVoice.ts'

export type WorkerRequest =
  { id: number; kind: 'load' } | { id: number; kind: 'speak'; text: string }

export type WorkerResponse =
  | { id: number; kind: 'progress'; share: number }
  | { id: number; kind: 'done'; blob?: Blob }
  | { id: number; kind: 'error'; message: string }

const post = (message: WorkerResponse) => self.postMessage(message)

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  const progress = (share: number) => post({ id: data.id, kind: 'progress', share })
  try {
    if (data.kind === 'load') {
      await loadVoice(progress)
      post({ id: data.id, kind: 'done' })
    } else {
      post({ id: data.id, kind: 'done', blob: await synthesize(data.text, progress) })
    }
  } catch (e) {
    post({ id: data.id, kind: 'error', message: e instanceof Error ? e.message : String(e) })
  }
}
