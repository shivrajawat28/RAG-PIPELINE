import type { SessionStatus } from '../types/rag'

export async function readNdjsonStream(
  response: Response,
  onEvent: (ev: Record<string, unknown>) => void,
  signal?: AbortSignal
): Promise<void> {
  if (!response.ok) {
    let detail = `HTTP ${response.status}`
    try {
      const errJson = await response.json()
      if (errJson?.detail) detail = String(errJson.detail)
    } catch {
      // ignore parse failure
    }
    throw new Error(detail)
  }

  const reader = response.body?.getReader()
  if (!reader) throw new Error('Streaming response body unavailable.')

  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel()
        break
      }
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.trim()) continue
        onEvent(JSON.parse(line))
      }
    }
    if (buffer.trim() && !signal?.aborted) {
      onEvent(JSON.parse(buffer))
    }
  } finally {
    reader.releaseLock()
  }
}

export async function fetchSessionStatus(sessionId: string): Promise<SessionStatus> {
  const res = await fetch(`/api/status?session_id=${encodeURIComponent(sessionId)}`)
  if (!res.ok) throw new Error('Failed to fetch session status')
  return res.json()
}

export async function createNewSession(): Promise<SessionStatus> {
  const res = await fetch('/api/session/new', { method: 'POST' })
  if (!res.ok) throw new Error('Failed to create new session')
  return res.json()
}

export async function clearSessionApi(sessionId: string): Promise<void> {
  const res = await fetch(`/api/clear?session_id=${encodeURIComponent(sessionId)}`, {
    method: 'POST',
  })
  if (!res.ok) throw new Error('Failed to clear session')
}

export async function deleteSourceApi(
  sessionId: string,
  sourceId: string
): Promise<SessionStatus> {
  const res = await fetch(
    `/api/sources/${encodeURIComponent(sourceId)}?session_id=${encodeURIComponent(sessionId)}`,
    { method: 'DELETE' }
  )
  if (!res.ok) throw new Error('Failed to remove source')
  return res.json()
}

export async function fetchSuggestionsApi(sessionId: string): Promise<string[]> {
  const res = await fetch(`/api/suggestions?session_id=${encodeURIComponent(sessionId)}`)
  if (!res.ok) return []
  const data = await res.json()
  return Array.isArray(data?.suggestions) ? data.suggestions : []
}
