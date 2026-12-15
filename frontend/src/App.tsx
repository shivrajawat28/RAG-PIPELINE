import { useEffect, useState } from 'react'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import ChatWorkspace from './components/ChatWorkspace'
import LeftSidebar from './components/LeftSidebar'
import RightIntelligencePanel from './components/RightIntelligencePanel'
import ToastContainer from './components/ToastContainer'
import { useRagSession } from './hooks/useRagSession'
import { useTheme } from './hooks/useTheme'

export default function App() {
  const { theme, toggleTheme } = useTheme()
  const rag = useRagSession()

  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)

  // Global keyboard shortcut: Cmd/Ctrl + K -> New Session
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        rag.startNewSession()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [rag])

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen w-screen overflow-hidden bg-[#FAF9F6] text-stone-900 transition-colors duration-200 dark:bg-[#0F1115] dark:text-zinc-100">
        <AnimatePresence initial={false}>
          {leftOpen && (
            <motion.div
              key="left-sidebar"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 320, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
              className="h-full overflow-hidden shrink-0"
            >
              <LeftSidebar
                status={rag.status}
                isIngesting={rag.isIngesting}
                skippedFiles={rag.skippedFiles}
                theme={theme}
                onToggleTheme={toggleTheme}
                onNewSession={rag.startNewSession}
                onClearSession={rag.clearSession}
                onUploadFiles={rag.uploadFiles}
                onIngestUrl={rag.ingestUrl}
                onRemoveSource={rag.removeSource}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <ChatWorkspace
          theme={theme}
          leftOpen={leftOpen}
          rightOpen={rightOpen}
          onToggleLeft={() => setLeftOpen((v) => !v)}
          onToggleRight={() => setRightOpen((v) => !v)}
          messages={rag.messages}
          suggestions={rag.suggestions}
          hasVectors={rag.status.total_vectors > 0}
          isGenerating={rag.isGenerating}
          queryProgress={rag.queryProgress}
          onSendQuery={rag.sendQuery}
          onStopGeneration={rag.stopGeneration}
          onRegenerateLast={rag.regenerateLast}
        />

        <AnimatePresence initial={false}>
          {rightOpen && (
            <motion.div
              key="right-panel"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 336, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
              className="hidden h-full overflow-hidden shrink-0 lg:block"
            >
              <RightIntelligencePanel
                status={rag.status}
                ingestStages={rag.ingestStages}
                activeIngestStage={rag.activeIngestStage}
                isIngesting={rag.isIngesting}
                lastRetrievedSources={rag.lastRetrievedSources}
                retrievalLatencyMs={rag.lastRetrievalLatencyMs}
                llmLatencyMs={rag.lastLlmLatencyMs}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <ToastContainer toasts={rag.toasts} onDismiss={rag.dismissToast} />
      </div>
    </MotionConfig>
  )
}
