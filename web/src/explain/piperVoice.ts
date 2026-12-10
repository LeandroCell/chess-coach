/**
 * Natural German voice that runs locally in the browser: Piper (MIT) with the
 * "Thorsten" voice (CC0) on ONNX Runtime Web.
 *
 * The voice model (~63 MB) is downloaded once from Hugging Face and then kept in
 * the browser's private file storage (OPFS), so later use works offline. The
 * runtime files (ONNX and the phonemizer) are bundled by Vite from node_modules,
 * no CDN. This module is loaded lazily, only when something is spoken.
 */
import { TtsSession } from '@mintplex-labs/piper-tts-web'
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'
import piperData from '@diffusionstudio/piper-wasm/build/piper_phonemize.data?url'
import piperWasm from '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url'

export const VOICE_ID = 'de_DE-thorsten-medium'

let session: Promise<TtsSession> | null = null

/** Starts the session once; `onProgress` gets the model download (0..1). */
export function loadVoice(onProgress: (share: number) => void): Promise<TtsSession> {
  session ??= TtsSession.create({
    voiceId: VOICE_ID,
    progress: (p) => {
      if (p.url.endsWith('.onnx') && p.total > 0) onProgress(p.loaded / p.total)
    },
    wasmPaths: {
      // ONNX Runtime also accepts separate URLs for its .wasm and .mjs file.
      onnxWasm: { wasm: ortWasm, mjs: ortMjs } as unknown as string,
      piperData,
      piperWasm,
    },
  }).catch((e: unknown) => {
    session = null
    throw e
  })
  return session
}

/** Audio (WAV) for one piece of text. */
export async function synthesize(text: string, onProgress: (share: number) => void): Promise<Blob> {
  const tts = await loadVoice(onProgress)
  return tts.predict(text)
}
