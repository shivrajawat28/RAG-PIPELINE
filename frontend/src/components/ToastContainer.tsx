import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react'
import type { ToastItem } from '../types/rag'

interface ToastContainerProps {
  toasts: ToastItem[]
  onDismiss: (id: string) => void
}

export default function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur-sm ${
              t.type === 'error'
                ? 'border-red-200 bg-red-50/95 text-red-900 dark:border-red-900/60 dark:bg-red-950/90 dark:text-red-100'
                : t.type === 'success'
                ? 'border-teal-200 bg-teal-50/95 text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/90 dark:text-teal-100'
                : 'border-stone-200 bg-white/95 text-stone-900 dark:border-zinc-800 dark:bg-zinc-900/95 dark:text-zinc-100'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {t.type === 'error' ? (
                <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
              ) : t.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              ) : (
                <Info className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{t.title}</p>
              <p className="mt-0.5 text-xs opacity-85">{t.message}</p>
              {t.retryAction && (
                <button
                  type="button"
                  onClick={() => {
                    onDismiss(t.id)
                    t.retryAction?.()
                  }}
                  className="mt-2 inline-flex items-center gap-1 rounded-md border border-current/20 px-2 py-1 text-[11px] font-medium transition hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="rounded p-0.5 opacity-60 transition hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
