import { motion } from 'framer-motion'
import { Check, Cpu, Database, FileUp, Scissors, X } from 'lucide-react'

const STAGES = [
  {
    key: 'uploading',
    label: 'Uploading to RAM',
    defaultSub: 'Waiting for files, folder, or link',
    icon: FileUp,
    color: 'from-sky-500 to-indigo-500',
  },
  {
    key: 'chunking',
    label: 'Chunking',
    defaultSub: 'Recursive text splitter (1000 chars)',
    icon: Scissors,
    color: 'from-indigo-500 to-violet-500',
  },
  {
    key: 'embedding',
    label: 'Embedding',
    defaultSub: 'all-MiniLM-L6-v2 (384-dim vectors)',
    icon: Cpu,
    color: 'from-violet-500 to-fuchsia-500',
  },
  {
    key: 'storing',
    label: 'Storing in FAISS',
    defaultSub: 'In-memory IndexFlatL2 (Zero Disk)',
    icon: Database,
    color: 'from-emerald-500 to-teal-400',
  },
]

export default function PipelineVisualizer({ stageStates, badge }) {
  const badgeColors = {
    Idle: 'bg-slate-800/80 text-slate-400 border-slate-700/60',
    Running: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    'Indexed in RAM': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    Error: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    Cleared: 'bg-slate-800/80 text-slate-400 border-slate-700/60',
  }

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 backdrop-blur-md shadow-lg">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Live RAG Pipeline
        </span>
        <motion.span
          key={badge}
          initial={{ scale: 0.9, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
            badgeColors[badge] || badgeColors.Idle
          }`}
        >
          {badge}
        </motion.span>
      </div>

      <div className="relative space-y-2.5">
        {STAGES.map((stage, idx) => {
          const state = stageStates[stage.key] || { status: 'idle', message: stage.defaultSub }
          const Icon = stage.icon
          const isActive = state.status === 'active'
          const isDone = state.status === 'done'
          const isError = state.status === 'error'

          return (
            <div key={stage.key} className="relative">
              {idx < STAGES.length - 1 && (
                <div className="absolute left-[18px] top-[38px] h-3 w-[2px] bg-slate-800 overflow-hidden">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: isDone ? '100%' : isActive ? '55%' : '0%' }}
                    transition={{ duration: 0.35 }}
                    className="w-full bg-gradient-to-b from-indigo-400 to-emerald-400"
                  />
                </div>
              )}

              <motion.div
                layout
                animate={{
                  borderColor: isActive
                    ? 'rgba(245, 158, 11, 0.55)'
                    : isDone
                    ? 'rgba(16, 185, 129, 0.4)'
                    : isError
                    ? 'rgba(244, 63, 94, 0.55)'
                    : 'rgba(30, 41, 59, 0.7)',
                  backgroundColor: isActive
                    ? 'rgba(245, 158, 11, 0.08)'
                    : isDone
                    ? 'rgba(16, 185, 129, 0.06)'
                    : isError
                    ? 'rgba(244, 63, 94, 0.08)'
                    : 'rgba(15, 23, 42, 0.55)',
                }}
                transition={{ duration: 0.25 }}
                className="relative flex items-center gap-3 rounded-xl border px-3 py-2.5 overflow-hidden"
              >
                {isActive && (
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-amber-400/10 to-transparent animate-shimmer" />
                )}

                <div className="relative flex h-7 w-7 shrink-0 items-center justify-center">
                  {isActive && (
                    <motion.span
                      animate={{ scale: [1, 1.5, 1], opacity: [0.6, 0, 0.6] }}
                      transition={{ repeat: Infinity, duration: 1.4 }}
                      className="absolute inset-0 rounded-full bg-amber-400/40"
                    />
                  )}
                  <motion.div
                    animate={isActive ? { rotate: 360 } : { rotate: 0 }}
                    transition={
                      isActive ? { repeat: Infinity, duration: 2.2, ease: 'linear' } : { duration: 0.2 }
                    }
                    className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      isDone
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                        : isActive
                        ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50'
                        : isError
                        ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {isDone ? (
                      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring' }}>
                        <Check className="h-3.5 w-3.5" />
                      </motion.div>
                    ) : isError ? (
                      <X className="h-3.5 w-3.5" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" />
                    )}
                  </motion.div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">{stage.label}</span>
                    {isActive && (
                      <span className="text-[10px] font-medium text-amber-300">Processing...</span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-slate-400">
                    {state.message || stage.defaultSub}
                  </p>
                </div>
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
