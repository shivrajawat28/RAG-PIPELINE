import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Database,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  User,
} from 'lucide-react'
import MarkdownRenderer from './MarkdownRenderer'
import type {
  ChatMessage,
  QueryProgressState,
  RetrievedSource,
  ThemeMode,
} from '../types/rag'

interface ChatWorkspaceProps {
  theme: ThemeMode
  leftOpen: boolean
  rightOpen: boolean
  onToggleLeft: () => void
  onToggleRight: () => void
  messages: ChatMessage[]
  suggestions: string[]
  hasVectors: boolean
  isGenerating: boolean
  queryProgress: QueryProgressState
  onSendQuery: (query: string) => void
  onStopGeneration: () => void
  onRegenerateLast: () => void
}

function InlineSourceCitations({
  sources,
  selectedRank,
  onSelectRank,
}: {
  sources?: RetrievedSource[]
  selectedRank: number | null
  onSelectRank: (rank: number | null) => void
}) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (selectedRank !== null) {
      setOpen(true)
    }
  }, [selectedRank])

  if (!sources || sources.length === 0) return null

  return (
    <div className="mt-3.5 border-t border-stone-200/80 pt-3 dark:border-zinc-800">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 transition hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
      >
        <Database className="h-3.5 w-3.5" />
        <span>Sources ({sources.length} chunks retrieved)</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.18 }}>
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {sources.map((s) => {
                const isExpanded = selectedRank === s.rank
                return (
                  <div
                    key={s.rank}
                    className={`rounded-xl border p-3 text-xs transition-colors ${
                      isExpanded
                        ? 'border-teal-600/60 bg-teal-50/40 dark:border-teal-500/60 dark:bg-teal-950/25'
                        : 'border-stone-200 bg-stone-50/80 dark:border-zinc-800 dark:bg-zinc-950/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-stone-800 dark:text-zinc-100">
                        [{s.rank}] {s.source}
                        {s.page ? ` · p.${s.page}` : ''}
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-stone-500 dark:text-zinc-400">
                        L2: {s.distance}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[11.5px] leading-relaxed text-stone-600 dark:text-zinc-400">
                      {isExpanded ? s.full_text : s.snippet}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectRank(isExpanded ? null : s.rank)}
                      className="mt-2 text-[11px] font-medium text-sky-700 hover:underline dark:text-sky-400"
                    >
                      {isExpanded ? 'Collapse chunk' : 'Inspect full chunk'}
                    </button>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function AssistantMessageCard({
  message,
  theme,
  isLastAssistant,
  copiedId,
  onCopy,
  onRegenerateLast,
}: {
  message: ChatMessage
  theme: ThemeMode
  isLastAssistant: boolean
  copiedId: string | null
  onCopy: (id: string, content: string) => void
  onRegenerateLast: () => void
}) {
  const [selectedCitationRank, setSelectedCitationRank] = useState<number | null>(null)

  const handleSelectCitation = (rank: number) => {
    setSelectedCitationRank((prev) => (prev === rank ? null : rank))
  }

  return (
    <div className="w-full rounded-2xl rounded-bl-sm border border-stone-200/90 bg-white px-5 py-4 text-stone-800 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/75 dark:text-zinc-100">
      {message.streaming && !message.content && (
        <div className="space-y-2.5 py-1">
          <div className="h-3 w-3/4 animate-pulse rounded bg-stone-200 dark:bg-zinc-800" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-stone-200 dark:bg-zinc-800" />
        </div>
      )}

      {message.content && (
        <MarkdownRenderer
          content={message.content}
          theme={theme}
          sources={message.sources}
          activeCitationRank={selectedCitationRank}
          onSelectCitation={handleSelectCitation}
          streaming={message.streaming}
        />
      )}

      {message.cancelled && (
        <p className="mt-2 text-[11px] italic text-stone-400">
          Generation stopped by user.
        </p>
      )}

      {!message.streaming && message.content && (
        <div className="mt-3 flex items-center gap-2 text-[11px] text-stone-400 dark:text-zinc-500">
          <button
            type="button"
            onClick={() => onCopy(message.id, message.content)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            {copiedId === message.id ? (
              <Check className="h-3 w-3 text-teal-600" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedId === message.id ? 'Copied' : 'Copy'}
          </button>

          {isLastAssistant && (
            <button
              type="button"
              onClick={onRegenerateLast}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <RefreshCw className="h-3 w-3" />
              Regenerate
            </button>
          )}

          {message.retrievalLatencyMs !== undefined && (
            <span className="ml-auto font-mono">
              Retrieval {message.retrievalLatencyMs}ms
              {message.llmLatencyMs !== undefined ? ` · LLM ${message.llmLatencyMs}ms` : ''}
            </span>
          )}
        </div>
      )}

      <InlineSourceCitations
        sources={message.sources}
        selectedRank={selectedCitationRank}
        onSelectRank={setSelectedCitationRank}
      />
    </div>
  )
}

const QUERY_STEPS = [
  { key: 'query_embedding_started', label: 'Query vector' },
  { key: 'retrieval_started', label: 'FAISS search' },
  { key: 'retrieval_completed', label: 'Chunks retrieved' },
  { key: 'context_ready', label: 'Context ready' },
  { key: 'generation_started', label: 'Streaming LLM' },
]

export default function ChatWorkspace({
  theme,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  messages,
  suggestions,
  hasVectors,
  isGenerating,
  queryProgress,
  onSendQuery,
  onStopGeneration,
  onRegenerateLast,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showScrollBtn, setShowScrollBtn] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const userScrolledUpRef = useRef(false)

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current
    if (!el) return
    userScrolledUpRef.current = false
    el.scrollTo({ top: el.scrollHeight, behavior })
  }

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    const isUp = distFromBottom > 80
    userScrolledUpRef.current = isUp
    setShowScrollBtn(isUp)
  }

  useEffect(() => {
    if (!userScrolledUpRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, queryProgress])

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 180)}px`
  }, [input])

  const submit = () => {
    if (!input.trim() || isGenerating) return
    userScrolledUpRef.current = false
    onSendQuery(input.trim())
    setInput('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const copyMessage = (id: string, content: string) => {
    navigator.clipboard.writeText(content)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1500)
  }

  const activeStepIdx = QUERY_STEPS.findIndex((s) => s.key === queryProgress.step)

  return (
    <section className="relative flex min-w-0 flex-1 flex-col bg-[#FAF9F6] dark:bg-[#0F1115]">
      {/* Top Header Bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-stone-200/80 bg-[#FAF9F6]/90 px-4 py-2.5 backdrop-blur-sm dark:border-zinc-800 dark:bg-[#0F1115]/90">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLeft}
            title="Toggle Knowledge Workspace"
            className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 transition hover:bg-stone-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
            {hasVectors ? 'Knowledge base active in RAM' : 'Session ready · Upload sources to begin'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-600 sm:inline-flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            Session-only · In-Memory FAISS
          </span>
          <button
            type="button"
            onClick={onToggleRight}
            title="Toggle RAG Intelligence Panel"
            className={`rounded-lg border p-1.5 transition ${
              rightOpen
                ? 'border-teal-600/40 bg-teal-50 text-teal-700 dark:border-teal-500/40 dark:bg-teal-950/40 dark:text-teal-300'
                : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
            }`}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Conversation Area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-6 sm:px-8"
      >
        <div className="mx-auto max-w-3xl space-y-6">
          {messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="relative mt-10 rounded-2xl border border-stone-200/80 bg-white p-8 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900/60"
            >
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
                Ask questions grounded in your documents
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stone-500 dark:text-zinc-400">
                Upload PDFs, folders, spreadsheets, or a website URL in the left workspace.
                Everything is chunked, embedded, and indexed strictly in RAM.
              </p>

              {suggestions.length > 0 && (
                <div className="mt-6">
                  <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-zinc-500">
                    Suggested questions from your documents
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {suggestions.map((q) => (
                      <motion.button
                        key={q}
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        type="button"
                        onClick={() => onSendQuery(q)}
                        className="rounded-full border border-stone-200 bg-stone-50 px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:border-teal-600/50 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-teal-500/50"
                      >
                        {q}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <AnimatePresence initial={false}>
              {messages.map((m, idx) => {
                const isLastAssistant =
                  m.role === 'assistant' && idx === messages.length - 1
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {m.role === 'assistant' && (
                      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-teal-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-teal-400">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}

                    {m.role === 'user' ? (
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-stone-900 px-4 py-3 text-[15px] leading-relaxed text-stone-50 dark:bg-zinc-100 dark:text-zinc-900">
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                    ) : (
                      <div className="min-w-0 max-w-[92%] flex-1">
                        <AssistantMessageCard
                          message={m}
                          theme={theme}
                          isLastAssistant={isLastAssistant}
                          copiedId={copiedId}
                          onCopy={copyMessage}
                          onRegenerateLast={onRegenerateLast}
                        />
                      </div>
                    )}

                    {m.role === 'user' && (
                      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </motion.div>
                )
              })}
            </AnimatePresence>
          )}

          {/* Animated Query Retrieval Stepper */}
          <AnimatePresence>
            {queryProgress.active && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="rounded-xl border border-stone-200 bg-white p-3 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/80"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-zinc-200">
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }}
                  >
                    <Search className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  </motion.span>
                  <span>{queryProgress.message}</span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  {QUERY_STEPS.map((st, idx) => {
                    const done = activeStepIdx > idx
                    const active = activeStepIdx === idx
                    return (
                      <div key={st.key} className="flex flex-1 flex-col gap-1">
                        <div
                          className={`h-1 rounded-full transition-colors ${
                            done
                              ? 'bg-teal-600 dark:bg-teal-500'
                              : active
                              ? 'bg-sky-500 animate-pulse'
                              : 'bg-stone-200 dark:bg-zinc-800'
                          }`}
                        />
                        <span className="truncate text-[10px] text-stone-500 dark:text-zinc-400">
                          {st.label}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Scroll to Bottom Button */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-24 right-6 flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-700 shadow-md transition hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <ArrowDown className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Auto-Expanding Input Bar */}
      <div className="border-t border-stone-200/80 bg-[#FAF9F6] px-4 py-3.5 dark:border-zinc-800 dark:bg-[#0F1115]">
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-stone-300 bg-white p-2 shadow-xs focus-within:border-teal-600 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-teal-500">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              hasVectors
                ? 'Ask a question about your documents... (Enter to send, Shift+Enter for new line)'
                : 'Upload files, a folder, or a URL on the left to start asking questions...'
            }
            disabled={isGenerating}
            className="max-h-44 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-stone-800 placeholder-stone-400 outline-none dark:text-zinc-100 dark:placeholder-zinc-500"
          />

          {isGenerating ? (
            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={onStopGeneration}
              title="Stop generation"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-stone-900 px-3 text-xs font-medium text-white transition hover:bg-stone-800 dark:bg-zinc-100 dark:text-zinc-900"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </motion.button>
          ) : (
            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={submit}
              disabled={!input.trim()}
              title="Send message (Enter)"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white transition hover:bg-teal-800 disabled:opacity-40 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <ArrowUp className="h-4 w-4" />
            </motion.button>
          )}
        </div>
      </div>
    </section>
  )
}
