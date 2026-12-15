import { motion } from 'framer-motion'
import {
  Check,
  Cpu,
  Database,
  FileCheck2,
  FileSearch,
  FileUp,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react'
import type { IngestStageKey, IngestStageState } from '../types/rag'

interface ProcessingPipelineProps {
  stages: Record<IngestStageKey, IngestStageState>
  activeStage: IngestStageKey | null
  isIngesting: boolean
}

const STAGE_DEFS: {
  key: IngestStageKey
  label: string
  icon: typeof FileUp
}[] = [
  { key: 'receiving', label: 'Receiving knowledge sources', icon: FileUp },
  { key: 'loading', label: 'Loading & extracting content', icon: FileSearch },
  { key: 'cleaning', label: 'Cleaning & preparing text', icon: Sparkles },
  { key: 'chunking', label: 'Splitting into chunks', icon: Scissors },
  { key: 'embedding', label: 'Generating vector embeddings', icon: Cpu },
  { key: 'indexing', label: 'Indexing vectors in FAISS', icon: Database },
  { key: 'ready', label: 'Knowledge base ready', icon: FileCheck2 },
]

function StageVisualCue({ stageKey, active }: { stageKey: IngestStageKey; active: boolean }) {
  if (!active) return null

  if (stageKey === 'loading' || stageKey === 'cleaning') {
    return (
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800">
        <div className="h-full w-1/3 rounded-full bg-teal-600/70 animate-scan dark:bg-teal-400/70" />
      </div>
    )
  }

  if (stageKey === 'chunking') {
    return (
      <div className="mt-1.5 flex items-center gap-1">
        {[0, 1, 2, 3].map((i) => (
          <motion.span
            key={i}
            initial={{ scaleX: 0.3, opacity: 0.4 }}
            animate={{ scaleX: 1, opacity: [0.4, 1, 0.4] }}
            transition={{ repeat: Infinity, duration: 1.1, delay: i * 0.14 }}
            className="h-1.5 flex-1 rounded-sm bg-teal-600/75 dark:bg-teal-400/75"
          />
        ))}
      </div>
    )
  }

  if (stageKey === 'embedding') {
    return (
      <div className="mt-1.5 flex items-end gap-1 h-3">
        {[0.4, 0.9, 0.6, 1, 0.5, 0.8].map((h, i) => (
          <motion.span
            key={i}
            animate={{ scaleY: [0.35, h, 0.35] }}
            transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.1 }}
            className="h-full w-1.5 origin-bottom rounded-full bg-sky-600/80 dark:bg-sky-400/80"
          />
        ))}
      </div>
    )
  }

  if (stageKey === 'indexing') {
    return (
      <div className="mt-1.5 grid grid-cols-6 gap-1">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <motion.span
            key={i}
            animate={{ opacity: [0.25, 1, 0.25] }}
            transition={{ repeat: Infinity, duration: 1.0, delay: i * 0.12 }}
            className="h-1.5 rounded-sm bg-teal-600/80 dark:bg-teal-400/80"
          />
        ))}
      </div>
    )
  }

  return null
}

export default function ProcessingPipeline({
  stages,
  activeStage,
  isIngesting,
}: ProcessingPipelineProps) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
          Processing Pipeline
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
            isIngesting
              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
              : activeStage === 'ready'
              ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
              : 'bg-stone-100 text-stone-500 dark:bg-zinc-800 dark:text-zinc-400'
          }`}
        >
          {isIngesting ? 'Running' : activeStage === 'ready' ? 'Ready' : 'Idle'}
        </span>
      </div>

      <div className="space-y-2">
        {STAGE_DEFS.map((def) => {
          const st = stages[def.key]
          const Icon = def.icon
          const isActive = st.status === 'active'
          const isDone = st.status === 'done'
          const isError = st.status === 'error'

          return (
            <motion.div
              key={def.key}
              layout
              className={`rounded-lg border px-2.5 py-2 transition-colors ${
                isActive
                  ? 'border-sky-300 bg-sky-50/70 dark:border-sky-800/70 dark:bg-sky-950/30'
                  : isDone
                  ? 'border-teal-200/80 bg-teal-50/40 dark:border-teal-900/50 dark:bg-teal-950/20'
                  : isError
                  ? 'border-red-300 bg-red-50/60 dark:border-red-900/60 dark:bg-red-950/30'
                  : 'border-stone-200/70 bg-stone-50/60 dark:border-zinc-800/80 dark:bg-zinc-950/40'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    isDone
                      ? 'bg-teal-600 text-white dark:bg-teal-500'
                      : isActive
                      ? 'bg-sky-600 text-white dark:bg-sky-500'
                      : isError
                      ? 'bg-red-600 text-white dark:bg-red-500'
                      : 'bg-stone-200 text-stone-500 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}
                >
                  {isDone ? (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>
                      <Check className="h-3 w-3" />
                    </motion.span>
                  ) : isError ? (
                    <X className="h-3 w-3" />
                  ) : isActive ? (
                    <motion.span
                      animate={{ opacity: [0.5, 1, 0.5] }}
                      transition={{ repeat: Infinity, duration: 1.1 }}
                    >
                      <Icon className="h-3 w-3" />
                    </motion.span>
                  ) : (
                    <Icon className="h-3 w-3" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-stone-800 dark:text-zinc-100">
                      {def.label}
                    </span>
                    {typeof st.progress === 'number' && isActive && (
                      <span className="text-[10px] font-mono text-sky-700 dark:text-sky-300">
                        {Math.round(st.progress * 100)}%
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-stone-500 dark:text-zinc-400">
                    {st.message}
                  </p>

                  {typeof st.progress === 'number' && isActive ? (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.round(st.progress * 100)}%` }}
                        transition={{ duration: 0.2 }}
                        className="h-full rounded-full bg-sky-600 dark:bg-sky-400"
                      />
                    </div>
                  ) : (
                    <StageVisualCue stageKey={def.key} active={isActive} />
                  )}
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
