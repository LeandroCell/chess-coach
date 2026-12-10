/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'fixtures' (default) or 'api' */
  readonly VITE_API_MODE?: string
  /** Base URL of the backend in 'api' mode. Empty = same origin (Vite dev proxy). */
  readonly VITE_API_BASE_URL?: string
  /** Own Chess.com account; games are shown from this side. Empty = most frequent player. */
  readonly VITE_CHESSCOM_USERNAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
