import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Cpu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import ChatPanel from './components/ChatPanel'
import PipelineVisualizer from './components/PipelineVisualizer'
import SourceUploader from './components/SourceUploader'

const INITIAL_STAGES = {
  uploading: { status: 'idle', message: 'Waiting for files, folder, or link' },
  chunking: { status: 'idle', message: 'Recursive text splitter (1000 chars)' },
  embedding: { status: 'idle', message: 'all-MiniLM-L6-v2 (384-dim vectors)' },
  storing: { status: 'idle', message: 'In-memory FAISS IndexFlatL2 (Zero Disk)' },
}

async function readNdjsonStream(response, onEvent) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.trim()) continue
      onEvent(JSON.parse(line))
    }
  }
  if (buffer.trim()) {
    onEvent(JSON.parse(buffer))
  }
}

export default function App() {
  const sessionId = useMemo(() => {
    const saved = localStorage.getItem('rag_ram_session')
    if (saved) return saved
    const fresh = crypto.randomUUID()
    localStorage.setItem('rag_ram_session', fresh)
    return fresh
  }, [])

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [stageStates, setStageStates] = useState(INITIAL_STAGES)
  const [pipelineBadge, setPipelineBadge] = useState('Idle')
  const [ingestBusy, setIngestBusy] = useState(false)
  const [stats, setStats] = useState({ sources: [], total_chunks: 0, total_vectors: 0 })
  const [messages, setMessages] = useState([])
  const [queryStage, setQueryStage] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)

  useEffect(() => {
    fetch(`/api/status?session_id=${encodeURIComponent(sessionId)}`)
      .then((r) => r.json())
      .then((d) =>
        setStats({
          sources: d.sources || [],
          total_chunks: d.total_chunks || 0,
          total_vectors: d.total_vectors || 0,
        })
      )
      .catch(() => {})
  }, [sessionId])

  const resetStages = () => setStageStates(INITIAL_STAGES)

  const handleIngestStream = async (resp) => {
    let lastActive = 'uploading'
    await readNdjsonStream(resp, (ev) => {
      if (ev.stage === 'error') {
        setStageStates((prev) => ({
          ...prev,
          [lastActive]: { status: 'error', message: ev.message },
        }))
        setPipelineBadge('Error')
        return
      }
      if (ev.stage === 'complete') {
        setStats({
          sources: ev.sources || [],
          total_chunks: ev.total_chunks || 0,
          total_vectors: ev.total_vectors || 0,
        })
        setPipelineBadge('Indexed in RAM')
        return
      }
      lastActive = ev.stage
      setStageStates((prev) => ({
        ...prev,
        [ev.stage]: { status: ev.status, message: ev.message },
      }))
    })
  }

  const handleFilesUpload = async (fileList) => {
    resetStages()
    setIngestBusy(true)
    setPipelineBadge('Running')

    const formData = new FormData()
    formData.append('session_id', sessionId)
    for (const f of fileList) {
      formData.append('files', f, f.webkitRelativePath || f.name)
    }

    try {
      const resp = await fetch('/api/ingest/files', { method: 'POST', body: formData })
      await handleIngestStream(resp)
    } catch (err) {
      setStageStates((prev) => ({
        ...prev,
        uploading: { status: 'error', message: err.message },
      }))
      setPipelineBadge('Error')
    } finally {
      setIngestBusy(false)
    }
  }

  const handleUrlIngest = async (url) => {
    resetStages()
    setIngestBusy(true)
    setPipelineBadge('Running')
    try {
      const resp = await fetch('/api/ingest/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, url }),
      })
      await handleIngestStream(resp)
    } catch (err) {
      setStageStates((prev) => ({
        ...prev,
        uploading: { status: 'error', message: err.message },
      }))
      setPipelineBadge('Error')
    } finally {
      setIngestBusy(false)
    }
  }

  const handleClear = async () => {
    await fetch(`/api/clear?session_id=${encodeURIComponent(sessionId)}`, { method: 'POST' })
    resetStages()
    setPipelineBadge('Cleared')
    setStats({ sources: [], total_chunks: 0, total_vectors: 0 })
  }

  const handleSendQuery = async (query) => {
    const userMsg = { id: crypto.randomUUID(), role: 'user', content: query }
    const assistantId = crypto.randomUUID()
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: 'assistant', content: '', streaming: true, sources: [] },
    ])
    setIsGenerating(true)
    setQueryStage('Retrieving relevant chunks from in-memory FAISS...')

    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, query, top_k: 4 }),
      })

      await readNdjsonStream(resp, (ev) => {
        if (ev.stage === 'retrieving') {
          setQueryStage(ev.message)
          if (ev.status === 'done' && ev.sources) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, sources: ev.sources } : m))
            )
          }
        } else if (ev.stage === 'answering') {
          setQueryStage('AI agent is streaming answer...')
        } else if (ev.stage === 'token') {
          setQueryStage(null)
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + ev.token } : m
            )
          )
        } else if (ev.stage === 'complete') {
          setQueryStage(null)
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: ev.answer || m.content,
                    sources: ev.sources || m.sources,
                    streaming: false,
                  }
                : m
            )
          )
        } else if (ev.stage === 'error') {
          setQueryStage(null)
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: `Error: ${ev.message}`, streaming: false }
                : m
            )
          )
        }
      })
    } catch (err) {
      setQueryStage(null)
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: `Request failed: ${err.message}`, streaming: false }
            : m
        )
      )
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#070b14] text-slate-100">
      {/* Top Navbar */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-800/80 bg-slate-900/80 px-4 py-3 backdrop-blur-md md:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="rounded-lg border border-slate-700/80 bg-slate-800/70 p-1.5 text-slate-300 transition hover:text-white"
            title="Toggle Sidebar"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-md shadow-indigo-500/25">
              <Cpu className="h-4 w-4 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white">
                RAG Studio
              </h1>
              <p className="text-[11px] text-slate-400">
                React + Tailwind + Framer Motion • Live Streaming
              </p>
            </div>
          </div>
        </div>

        <motion.div
          animate={{ boxShadow: ['0 0 0px rgba(16,185,129,0.2)', '0 0 14px rgba(16,185,129,0.45)', '0 0 0px rgba(16,185,129,0.2)'] }}
          transition={{ repeat: Infinity, duration: 2.6 }}
          className="flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span>RAM-Only • Zero Disk / No DB</span>
        </motion.div>
      </header>

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1">
        {sidebarOpen && (
          <motion.aside
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-[390px] shrink-0 space-y-4 overflow-y-auto border-r border-slate-800/80 bg-slate-950/60 p-4"
          >
            <SourceUploader
              busy={ingestBusy}
              onFilesUpload={handleFilesUpload}
              onUrlIngest={handleUrlIngest}
              onClear={handleClear}
              stats={stats}
            />
            <PipelineVisualizer stageStates={stageStates} badge={pipelineBadge} />
          </motion.aside>
        )}

        <ChatPanel
          messages={messages}
          queryStage={queryStage}
          hasVectors={stats.total_vectors > 0}
          isGenerating={isGenerating}
          onSendQuery={handleSendQuery}
        />
      </div>
    </div>
  )
}
