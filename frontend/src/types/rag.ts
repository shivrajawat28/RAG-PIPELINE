export type ThemeMode = 'light' | 'dark'

export interface SourceRecord {
  source_id: string
  name: string
  kind: 'file' | 'link'
  file_type: string
  size_bytes: number
  doc_count: number
  chunk_count: number
  status: string
}

export interface SessionStatus {
  session_id: string
  sources: SourceRecord[]
  total_docs: number
  total_chunks: number
  total_vectors: number
  embedding_dim: number
  faiss_metric: string
  memory_bytes: number
  max_memory_bytes: number
  max_upload_bytes: number
  ttl_seconds: number
  ram_only: boolean
}

export interface RetrievedSource {
  rank: number
  source: string
  source_id: string
  page?: number | null
  distance: number
  metric: string
  snippet: string
  full_text: string
  metadata: Record<string, unknown>
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  streaming?: boolean
  cancelled?: boolean
  error?: string
  sources?: RetrievedSource[]
  retrievalLatencyMs?: number
  llmLatencyMs?: number
}

export type IngestStageKey =
  | 'receiving'
  | 'loading'
  | 'cleaning'
  | 'chunking'
  | 'embedding'
  | 'indexing'
  | 'ready'

export type StageStatus = 'idle' | 'active' | 'done' | 'error'

export interface IngestStageState {
  status: StageStatus
  message: string
  progress?: number // 0..1 when available
}

export type QueryStageKey =
  | 'query_embedding_started'
  | 'retrieval_started'
  | 'retrieval_completed'
  | 'context_ready'
  | 'generation_started'

export interface QueryProgressState {
  active: boolean
  step: QueryStageKey | null
  message: string
  retrievalLatencyMs?: number
}

export interface SkippedFile {
  name: string
  reason: string
}

export interface ToastItem {
  id: string
  type: 'error' | 'info' | 'success'
  title: string
  message: string
  retryAction?: () => void
}
