import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clearSessionApi,
  createNewSession,
  deleteSourceApi,
  fetchSessionStatus,
  fetchSuggestionsApi,
  readNdjsonStream,
} from '../services/api'
import type {
  ChatMessage,
  IngestStageKey,
  IngestStageState,
  QueryProgressState,
  QueryStageKey,
  RetrievedSource,
  SessionStatus,
  SkippedFile,
  ToastItem,
} from '../types/rag'

export const INITIAL_INGEST_STAGES: Record<IngestStageKey, IngestStageState> = {
  receiving: { status: 'idle', message: 'Waiting for files, folder, or URL' },
  loading: { status: 'idle', message: 'Extract text from document buffers' },
  cleaning: { status: 'idle', message: 'Normalize & prepare document sections' },
  chunking: { status: 'idle', message: 'Split text into overlapping chunks' },
  embedding: { status: 'idle', message: 'Generate SentenceTransformer vectors' },
  indexing: { status: 'idle', message: 'Insert vectors into RAM FAISS index' },
  ready: { status: 'idle', message: 'Knowledge base ready for retrieval' },
}

const EMPTY_STATUS: SessionStatus = {
  session_id: '',
  sources: [],
  total_docs: 0,
  total_chunks: 0,
  total_vectors: 0,
  embedding_dim: 384,
  faiss_metric: 'L2 (Euclidean Distance)',
  memory_bytes: 0,
  max_memory_bytes: 150 * 1024 * 1024,
  max_upload_bytes: 25 * 1024 * 1024,
  ttl_seconds: 3600,
  ram_only: true,
}

export function useRagSession() {
  const [sessionId, setSessionId] = useState<string>(() => crypto.randomUUID())
  const [status, setStatus] = useState<SessionStatus>(EMPTY_STATUS)
  const [ingestStages, setIngestStages] =
    useState<Record<IngestStageKey, IngestStageState>>(INITIAL_INGEST_STAGES)
  const [activeIngestStage, setActiveIngestStage] = useState<IngestStageKey | null>(null)
  const [isIngesting, setIsIngesting] = useState(false)
  const [skippedFiles, setSkippedFiles] = useState<SkippedFile[]>([])

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [isGenerating, setIsGenerating] = useState(false)
  const [queryProgress, setQueryProgress] = useState<QueryProgressState>({
    active: false,
    step: null,
    message: '',
  })
  const [lastRetrievedSources, setLastRetrievedSources] = useState<RetrievedSource[]>([])
  const [lastRetrievalLatencyMs, setLastRetrievalLatencyMs] = useState<number | null>(null)
  const [lastLlmLatencyMs, setLastLlmLatencyMs] = useState<number | null>(null)
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const abortRef = useRef<AbortController | null>(null)

  const addToast = useCallback(
    (type: ToastItem['type'], title: string, message: string, retryAction?: () => void) => {
      const id = crypto.randomUUID()
      setToasts((prev) => [...prev, { id, type, title, message, retryAction }])
      if (type !== 'error') {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }, 4500)
      }
    },
    []
  )

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  useEffect(() => {
    fetchSessionStatus(sessionId)
      .then((s) => setStatus(s))
      .catch(() => {})
  }, [sessionId])

  const refreshSuggestions = useCallback(async (sid: string) => {
    const items = await fetchSuggestionsApi(sid)
    setSuggestions(items)
  }, [])

  const applyIngestEvent = useCallback(
    (ev: Record<string, unknown>, retryFn?: () => void) => {
      const type = String(ev.event || '')
      const msg = String(ev.message || '')

      if (type === 'upload_started') {
        setActiveIngestStage('receiving')
        setIngestStages((prev) => ({
          ...prev,
          receiving: { status: 'active', message: msg },
        }))
      } else if (type === 'document_loading') {
        setActiveIngestStage('loading')
        setIngestStages((prev) => ({
          ...prev,
          receiving: { status: 'done', message: 'Sources received in memory' },
          loading: { status: 'active', message: msg },
        }))
      } else if (type === 'document_loaded') {
        const skipped = (ev.skipped as SkippedFile[]) || []
        setSkippedFiles(skipped)
        setActiveIngestStage('cleaning')
        setIngestStages((prev) => ({
          ...prev,
          loading: { status: 'done', message: msg },
          cleaning: { status: 'done', message: 'Text extracted & normalized' },
        }))
      } else if (type === 'chunking_started') {
        setActiveIngestStage('chunking')
        setIngestStages((prev) => ({
          ...prev,
          chunking: { status: 'active', message: msg },
        }))
      } else if (type === 'chunking_completed') {
        setIngestStages((prev) => ({
          ...prev,
          chunking: { status: 'done', message: msg },
        }))
      } else if (type === 'embedding_started') {
        setActiveIngestStage('embedding')
        setIngestStages((prev) => ({
          ...prev,
          embedding: { status: 'active', message: msg, progress: 0 },
        }))
      } else if (type === 'embedding_progress') {
        setIngestStages((prev) => ({
          ...prev,
          embedding: {
            status: 'active',
            message: msg,
            progress: typeof ev.progress === 'number' ? ev.progress : undefined,
          },
        }))
      } else if (type === 'embedding_completed') {
        setIngestStages((prev) => ({
          ...prev,
          embedding: { status: 'done', message: msg, progress: 1 },
        }))
      } else if (type === 'indexing_started') {
        setActiveIngestStage('indexing')
        setIngestStages((prev) => ({
          ...prev,
          indexing: { status: 'active', message: msg },
        }))
      } else if (type === 'indexing_completed') {
        setIngestStages((prev) => ({
          ...prev,
          indexing: { status: 'done', message: msg },
        }))
      } else if (type === 'knowledge_ready') {
        setActiveIngestStage('ready')
        const skipped = (ev.skipped as SkippedFile[]) || []
        setSkippedFiles(skipped)
        setIngestStages((prev) => ({
          ...prev,
          ready: {
            status: 'done',
            message: `${ev.total_docs ?? 0} docs · ${ev.total_chunks ?? 0} chunks · ${ev.total_vectors ?? 0} vectors`,
          },
        }))
        setStatus(ev as unknown as SessionStatus)
        refreshSuggestions(String(ev.session_id || sessionId))
      } else if (type === 'error') {
        setIngestStages((prev) => {
          const target = activeIngestStage || 'loading'
          return {
            ...prev,
            [target]: { status: 'error', message: msg },
          }
        })
        addToast('error', 'Ingestion Failed', msg, retryFn)
      }
    },
    [activeIngestStage, addToast, refreshSuggestions, sessionId]
  )

  const uploadFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files)
      if (!list.length) return
      setIngestStages(INITIAL_INGEST_STAGES)
      setSkippedFiles([])
      setIsIngesting(true)

      const formData = new FormData()
      formData.append('session_id', sessionId)
      for (const f of list) {
        const relName = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name
        formData.append('files', f, relName)
      }

      const retry = () => uploadFiles(list)
      try {
        const resp = await fetch('/api/ingest/files', { method: 'POST', body: formData })
        await readNdjsonStream(resp, (ev) => applyIngestEvent(ev, retry))
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed'
        addToast('error', 'Upload Error', msg, retry)
      } finally {
        setIsIngesting(false)
      }
    },
    [addToast, applyIngestEvent, sessionId]
  )

  const ingestUrl = useCallback(
    async (url: string) => {
      const trimmed = url.trim()
      if (!trimmed) return
      setIngestStages(INITIAL_INGEST_STAGES)
      setSkippedFiles([])
      setIsIngesting(true)

      const retry = () => ingestUrl(trimmed)
      try {
        const resp = await fetch('/api/ingest/url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sessionId, url: trimmed }),
        })
        await readNdjsonStream(resp, (ev) => applyIngestEvent(ev, retry))
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'URL fetch failed'
        addToast('error', 'Website Extraction Error', msg, retry)
      } finally {
        setIsIngesting(false)
      }
    },
    [addToast, applyIngestEvent, sessionId]
  )

  const removeSource = useCallback(
    async (sourceId: string) => {
      try {
        const updated = await deleteSourceApi(sessionId, sourceId)
        setStatus(updated)
        if (updated.total_vectors === 0) {
          setSuggestions([])
          setLastRetrievedSources([])
        } else {
          refreshSuggestions(sessionId)
        }
        addToast('info', 'Source Removed', 'Updated in-memory FAISS index.')
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to remove source'
        addToast('error', 'Remove Failed', msg)
      }
    },
    [addToast, refreshSuggestions, sessionId]
  )

  const clearSession = useCallback(async () => {
    try {
      await clearSessionApi(sessionId)
      setStatus((prev) => ({
        ...EMPTY_STATUS,
        session_id: sessionId,
        max_memory_bytes: prev.max_memory_bytes,
        max_upload_bytes: prev.max_upload_bytes,
      }))
      setIngestStages(INITIAL_INGEST_STAGES)
      setActiveIngestStage(null)
      setSkippedFiles([])
      setMessages([])
      setSuggestions([])
      setLastRetrievedSources([])
      setLastRetrievalLatencyMs(null)
      setLastLlmLatencyMs(null)
      addToast('info', 'Session Cleared', 'All in-memory documents and vectors were wiped.')
    } catch (err) {
      addToast('error', 'Clear Failed', err instanceof Error ? err.message : 'Error')
    }
  }, [addToast, sessionId])

  const startNewSession = useCallback(async () => {
    try {
      const fresh = await createNewSession()
      setSessionId(fresh.session_id)
      setStatus(fresh)
      setIngestStages(INITIAL_INGEST_STAGES)
      setActiveIngestStage(null)
      setSkippedFiles([])
      setMessages([])
      setSuggestions([])
      setLastRetrievedSources([])
      setLastRetrievalLatencyMs(null)
      setLastLlmLatencyMs(null)
      addToast('info', 'New Session', 'Started a clean, isolated RAM workspace.')
    } catch (err) {
      addToast('error', 'Session Error', err instanceof Error ? err.message : 'Error')
    }
  }, [addToast])

  const sendQuery = useCallback(
    async (query: string) => {
      const cleaned = query.trim()
      if (!cleaned || isGenerating) return

      const userId = crypto.randomUUID()
      const assistantId = crypto.randomUUID()

      setMessages((prev) => [
        ...prev,
        { id: userId, role: 'user', content: cleaned },
        { id: assistantId, role: 'assistant', content: '', streaming: true, sources: [] },
      ])
      setIsGenerating(true)
      setQueryProgress({
        active: true,
        step: 'query_embedding_started',
        message: 'Embedding query vector...',
      })

      const controller = new AbortController()
      abortRef.current = controller

      try {
        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sessionId, query: cleaned }),
          signal: controller.signal,
        })

        await readNdjsonStream(
          resp,
          (ev) => {
            const type = String(ev.event || '')
            if (
              type === 'query_embedding_started' ||
              type === 'retrieval_started' ||
              type === 'context_ready' ||
              type === 'generation_started'
            ) {
              setQueryProgress({
                active: true,
                step: type as QueryStageKey,
                message: String(ev.message || ''),
              })
            } else if (type === 'retrieval_completed') {
              const sources = (ev.sources as RetrievedSource[]) || []
              const lat = Number(ev.retrieval_latency_ms || 0)
              setLastRetrievedSources(sources)
              setLastRetrievalLatencyMs(lat)
              setQueryProgress({
                active: true,
                step: 'retrieval_completed',
                message: String(ev.message || ''),
                retrievalLatencyMs: lat,
              })
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, sources, retrievalLatencyMs: lat } : m
                )
              )
            } else if (type === 'token') {
              const token = String(ev.token || '')
              setQueryProgress((prev) => ({ ...prev, active: false }))
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + token } : m
                )
              )
            } else if (type === 'generation_completed') {
              const llmMs = Number(ev.llm_latency_ms || 0)
              setLastLlmLatencyMs(llmMs)
              setQueryProgress({ active: false, step: null, message: '' })
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: String(ev.answer || m.content),
                        sources: (ev.sources as RetrievedSource[]) || m.sources,
                        llmLatencyMs: llmMs,
                        streaming: false,
                      }
                    : m
                )
              )
            } else if (type === 'generation_cancelled') {
              setQueryProgress({ active: false, step: null, message: '' })
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, streaming: false, cancelled: true } : m
                )
              )
            } else if (type === 'error') {
              const errMsg = String(ev.message || 'Generation failed')
              setQueryProgress({ active: false, step: null, message: '' })
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: errMsg, error: errMsg, streaming: false }
                    : m
                )
              )
              addToast('error', 'Query Error', errMsg, () => sendQuery(cleaned))
            }
          },
          controller.signal
        )
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, streaming: false, cancelled: true } : m
            )
          )
        } else {
          const msg = err instanceof Error ? err.message : 'Request failed'
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: msg, error: msg, streaming: false } : m
            )
          )
          addToast('error', 'Network Error', msg, () => sendQuery(cleaned))
        }
      } finally {
        abortRef.current = null
        setQueryProgress({ active: false, step: null, message: '' })
        setIsGenerating(false)
      }
    },
    [addToast, isGenerating, sessionId]
  )

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const regenerateLast = useCallback(() => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    if (!lastUser || isGenerating) return
    sendQuery(lastUser.content)
  }, [isGenerating, messages, sendQuery])

  return {
    sessionId,
    status,
    ingestStages,
    activeIngestStage,
    isIngesting,
    skippedFiles,
    messages,
    suggestions,
    isGenerating,
    queryProgress,
    lastRetrievedSources,
    lastRetrievalLatencyMs,
    lastLlmLatencyMs,
    toasts,
    dismissToast,
    uploadFiles,
    ingestUrl,
    removeSource,
    clearSession,
    startNewSession,
    sendQuery,
    stopGeneration,
    regenerateLast,
  }
}
