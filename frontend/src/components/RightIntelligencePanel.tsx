import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Activity, ChevronDown, Database, Gauge } from 'lucide-react'
import type {
  IngestStageKey,
  IngestStageState,
  RetrievedSource,
  SessionStatus,
} from '../types/rag'
import ProcessingPipeline from './ProcessingPipeline'

interface RightIntelligencePanelProps {
  status: SessionStatus
  ingestStages: Record<IngestStageKey, IngestStageState>
  activeIngestStage: IngestStageKey | null
  isIngesting: boolean
  lastRetrievedSources: RetrievedSource[]
  retrievalLatencyMs: number | null
  llmLatencyMs: number | null
}

function ChunkInspectorCard({ chunk }: { chunk: RetrievedSource }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/70">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-start justify-between gap-2 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700 dark:bg-zinc-800 dark:text-zinc-300">
              #{chunk.rank}
            </span>
            <span className="truncate font-medium text-stone-800 dark:text-zinc-100">
              {chunk.source}
              {chunk.page ? ` · p.${chunk.page}` : ''}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
            <span className="font-mono">
              {chunk.metric} Distance: {chunk.distance}
            </span>
          </div>
        </div>
        <motion.span
          animate={{ rotate: expanded ? 180 : 0 }}
          transition={{ duration: 0.18 }}
          className="mt-1 shrink-0 text-stone-400"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-stone-600 dark:text-zinc-400">
        {chunk.snippet}
      </p>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-lg border border-stone-200/80 bg-stone-50 p-2.5 text-[11px] leading-relaxed whitespace-pre-wrap text-stone-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
              {chunk.full_text}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function RightIntelligencePanel({
  status,
  ingestStages,
  activeIngestStage,
  isIngesting,
  lastRetrievedSources,
  retrievalLatencyMs,
  llmLatencyMs,
}: RightIntelligencePanelProps) {
  const memMb = (status.memory_bytes / (1024 * 1024)).toFixed(2)

  return (
    <aside className="flex h-full w-84 shrink-0 flex-col border-l border-stone-200 bg-[#F5F4F0] dark:border-zinc-800 dark:bg-[#14161B]">
      <div className="flex items-center gap-2 border-b border-stone-200/80 px-4 py-3.5 dark:border-zinc-800">
        <Activity className="h-4 w-4 text-teal-600 dark:text-teal-400" />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-zinc-200">
          RAG Intelligence
        </h2>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Live 7-stage Document Processing Visualizer */}
        <ProcessingPipeline
          stages={ingestStages}
          activeStage={activeIngestStage}
          isIngesting={isIngesting}
        />

        {/* Vector Store & Latency Telemetry */}
        <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            <Gauge className="h-3.5 w-3.5" />
            <span>Session Telemetry</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { label: 'Documents', val: status.total_docs },
              { label: 'Chunks', val: status.total_chunks },
              { label: 'Embedding Dim', val: status.embedding_dim },
              { label: 'FAISS Vectors', val: status.total_vectors },
              {
                label: 'Retrieval Latency',
                val: retrievalLatencyMs !== null ? `${retrievalLatencyMs} ms` : '—',
              },
              {
                label: 'LLM Latency',
                val: llmLatencyMs !== null ? `${llmLatencyMs} ms` : '—',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-stone-200/70 bg-stone-50/70 p-2 dark:border-zinc-800 dark:bg-zinc-950/50"
              >
                <div className="text-[10px] text-stone-500 dark:text-zinc-400">{item.label}</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-stone-800 dark:text-zinc-100">
                  {item.val}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-2.5 space-y-1 border-t border-stone-200/70 pt-2.5 text-[11px] text-stone-500 dark:border-zinc-800 dark:text-zinc-400">
            <div className="flex justify-between">
              <span>FAISS Metric</span>
              <span className="font-mono text-stone-700 dark:text-zinc-300">
                {status.faiss_metric}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Session RAM</span>
              <span className="font-mono text-stone-700 dark:text-zinc-300">{memMb} MB</span>
            </div>
          </div>
        </div>

        {/* Retrieved Chunks Inspector */}
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            <Database className="h-3.5 w-3.5" />
            <span>Retrieved Chunks ({lastRetrievedSources.length})</span>
          </div>

          <div className="space-y-2">
            {lastRetrievedSources.length === 0 ? (
              <p className="rounded-xl border border-stone-200/70 bg-white/60 px-3 py-4 text-center text-xs text-stone-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
                Ask a question to inspect retrieved FAISS chunks and L2 distances.
              </p>
            ) : (
              lastRetrievedSources.map((chunk) => (
                <ChunkInspectorCard key={`${chunk.rank}-${chunk.source}`} chunk={chunk} />
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}
