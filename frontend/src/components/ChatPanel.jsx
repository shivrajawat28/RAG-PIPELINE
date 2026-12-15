import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Database,
  Search,
  Send,
  Sparkles,
  User,
} from 'lucide-react'

const QUICK_PROMPTS = [
  'Summarize the uploaded documents in bullet points',
  'What are the key skills, tools, or technologies mentioned?',
  'List the most important takeaways and facts',
]

function SourceAccordion({ sources }) {
  const [open, setOpen] = useState(false)
  if (!sources?.length) return null

  return (
    <div className="mt-3 border-t border-slate-800/80 pt-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300 transition hover:text-indigo-200"
      >
        <Database className="h-3.5 w-3.5" />
        <span>Retrieved Sources ({sources.length} chunks from RAM FAISS)</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="mt-2 space-y-2">
              {sources.map((s) => {
                const similarityPct = Math.max(8, Math.min(99, Math.round((1 / (1 + s.distance)) * 100)))
                return (
                  <div
                    key={s.rank}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-slate-200">
                        #{s.rank} {s.source}
                        {s.page ? ` • p.${s.page}` : ''}
                      </span>
                      <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        {similarityPct}% match (L2: {s.distance})
                      </span>
                    </div>
                    <div className="mb-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400"
                        style={{ width: `${similarityPct}%` }}
                      />
                    </div>
                    <p className="leading-relaxed text-slate-400">{s.snippet}</p>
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

export default function ChatPanel({
  messages,
  queryStage,
  hasVectors,
  isGenerating,
  onSendQuery,
}) {
  const [input, setInput] = useState('')
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const scrollRef = useRef(null)

  const scrollToBottom = (behavior = 'smooth') => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior })
  }

  useEffect(() => {
    scrollToBottom('smooth')
  }, [messages, queryStage])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollBtn(distFromBottom > 120)
  }

  const submit = (e) => {
    e.preventDefault()
    if (!input.trim() || isGenerating) return
    onSendQuery(input.trim())
    setInput('')
  }

  const copyText = (id, text) => {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1500)
  }

  return (
    <main className="relative flex min-h-0 flex-1 flex-col bg-[#070b14]">
      {/* Chat Messages Scroll Area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 space-y-5 overflow-y-auto px-5 py-6 md:px-10"
      >
        {messages.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mx-auto mt-12 max-w-xl text-center"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 ring-1 ring-indigo-500/30">
              <Sparkles className="h-7 w-7 text-indigo-400" />
            </div>
            <h2 className="text-xl font-bold text-slate-100">
              Interactive RAM-Only RAG Assistant
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Upload files, a folder, or a link on the left. Watch your data flow through{' '}
              <span className="text-sky-300">Uploading</span> →{' '}
              <span className="text-indigo-300">Chunking</span> →{' '}
              <span className="text-violet-300">Embedding</span> →{' '}
              <span className="text-emerald-300">FAISS (RAM)</span>, then ask anything below.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {QUICK_PROMPTS.map((q) => (
                <motion.button
                  key={q}
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  disabled={!hasVectors || isGenerating}
                  onClick={() => onSendQuery(q)}
                  className="rounded-full border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-indigo-500/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {q}
                </motion.button>
              ))}
            </div>
          </motion.div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.25 }}
                className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'assistant' && (
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`group relative max-w-3xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'rounded-br-sm bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/20'
                      : 'rounded-bl-sm border border-slate-800/90 bg-slate-900/85 text-slate-100 shadow-lg'
                  }`}
                >
                  <div className="whitespace-pre-wrap">
                    {m.content}
                    {m.streaming && (
                      <motion.span
                        animate={{ opacity: [1, 0, 1] }}
                        transition={{ repeat: Infinity, duration: 0.8 }}
                        className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 rounded-sm bg-indigo-400"
                      />
                    )}
                  </div>

                  {m.role === 'assistant' && !m.streaming && m.content && (
                    <button
                      type="button"
                      onClick={() => copyText(m.id, m.content)}
                      title="Copy response"
                      className="absolute right-2.5 top-2.5 rounded-lg border border-slate-700/70 bg-slate-800/80 p-1.5 text-slate-400 opacity-0 transition hover:text-white group-hover:opacity-100"
                    >
                      {copiedId === m.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}

                  {m.role === 'assistant' && <SourceAccordion sources={m.sources} />}
                </div>

                {m.role === 'user' && (
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        )}

        {/* Live Retrieval / Streaming Indicator */}
        <AnimatePresence>
          {queryStage && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center gap-2.5 self-start rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-200 shadow-sm"
            >
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1.4, ease: 'linear' }}
              >
                <Search className="h-3.5 w-3.5 text-indigo-400" />
              </motion.span>
              <span>{queryStage}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Scroll to Bottom Floating Button */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-24 right-7 flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 text-slate-200 shadow-xl backdrop-blur hover:border-indigo-500"
          >
            <ArrowDown className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Input Bar */}
      <form
        onSubmit={submit}
        className="border-t border-slate-800/80 bg-slate-900/75 px-4 py-3.5 backdrop-blur-md md:px-8"
      >
        <div className="mx-auto flex max-w-4xl items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              hasVectors
                ? 'Ask a question about your uploaded files or link...'
                : 'Upload files, a folder, or a link first to ask questions...'
            }
            disabled={isGenerating}
            className="flex-1 rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-indigo-500"
          />
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            type="submit"
            disabled={isGenerating || !input.trim()}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Ask AI</span>
            <Send className="h-4 w-4" />
          </motion.button>
        </div>
      </form>
    </main>
  )
}
