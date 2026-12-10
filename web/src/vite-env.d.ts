/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'fixtures' (default) or 'api' */
  readonly VITE_API_MODE?: string
  /** Base URL of the backend in 'api' mode. Empty = same origin (Vite dev proxy). */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
