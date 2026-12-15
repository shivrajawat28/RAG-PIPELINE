import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderUp,
  Globe,
  Layers,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import type { SessionStatus, SkippedFile, ThemeMode } from '../types/rag'

interface LeftSidebarProps {
  status: SessionStatus
  isIngesting: boolean
  skippedFiles: SkippedFile[]
  theme: ThemeMode
  onToggleTheme: () => void
  onNewSession: () => void
  onClearSession: () => void
  onUploadFiles: (files: FileList | File[]) => void
  onIngestUrl: (url: string) => void
  onRemoveSource: (sourceId: string) => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function SourceIcon({ type, kind }: { type: string; kind: 'file' | 'link' }) {
  if (kind === 'link') return <Globe className="h-4 w-4 text-sky-600 dark:text-sky-400" />
  if (type === 'csv' || type === 'excel' || type === 'xlsx') {
    return <FileSpreadsheet className="h-4 w-4 text-teal-600 dark:text-teal-400" />
  }
  if (type === 'json') {
    return <FileJson className="h-4 w-4 text-amber-600 dark:text-amber-400" />
  }
  if (['py', 'ts', 'tsx', 'js', 'jsx', 'html', 'css', 'sql'].includes(type)) {
    return <FileCode2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
  }
  return <FileText className="h-4 w-4 text-stone-600 dark:text-zinc-300" />
}

export default function LeftSidebar({
  status,
  isIngesting,
  skippedFiles,
  theme,
  onToggleTheme,
  onNewSession,
  onClearSession,
  onUploadFiles,
  onIngestUrl,
  onRemoveSource,
}: LeftSidebarProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [showUrlForm, setShowUrlForm] = useState(false)
  const [urlInput, setUrlInput] = useState('')

  const memoryPct = Math.min(
    100,
    Math.round((status.memory_bytes / Math.max(1, status.max_memory_bytes)) * 100)
  )

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!urlInput.trim() || isIngesting) return
    onIngestUrl(urlInput.trim())
    setUrlInput('')
    setShowUrlForm(false)
  }

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-r border-stone-200 bg-[#F5F4F0] dark:border-zinc-800 dark:bg-[#14161B]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-stone-200/80 px-4 py-3.5 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white shadow-xs dark:bg-teal-600">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-stone-900 dark:text-zinc-100">
              Vectra RAG
            </h1>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              In-Memory Workspace
            </p>
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={onNewSession}
          title="New Session (Cmd/Ctrl + K)"
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </motion.button>
      </div>

      {/* Scrollable Workspace Controls */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Dropzone & Upload Actions */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            if (!isIngesting && e.dataTransfer.files?.length) {
              onUploadFiles(e.dataTransfer.files)
            }
          }}
          className={`rounded-xl border border-dashed p-3.5 text-center transition-colors ${
            dragOver
              ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/30'
              : 'border-stone-300 bg-white/80 dark:border-zinc-700 dark:bg-zinc-900/50'
          }`}
        >
          <p className="text-xs font-medium text-stone-700 dark:text-zinc-200">
            Drop files here to index in RAM
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-zinc-400">
            PDF, TXT, MD, CSV, DOCX, XLSX, JSON
          </p>

          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) onUploadFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <input
            ref={folderRef}
            type="file"
            webkitdirectory=""
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) onUploadFiles(e.target.files)
              e.target.value = ''
            }}
          />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              disabled={isIngesting}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <Upload className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              Files
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              disabled={isIngesting}
              onClick={() => folderRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <FolderUp className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              Folder
            </motion.button>
          </div>

          <button
            type="button"
            disabled={isIngesting}
            onClick={() => setShowUrlForm((v) => !v)}
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Globe className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            Add Website URL
          </button>

          <AnimatePresence>
            {showUrlForm && (
              <motion.form
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                onSubmit={handleUrlSubmit}
                className="overflow-hidden pt-2.5"
              >
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://docs.example.com"
                    required
                    className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 placeholder-stone-400 outline-none focus:border-teal-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={isIngesting || !urlInput.trim()}
                    className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                  >
                    Add
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        {/* Unsupported / Skipped Files Warning */}
        {skippedFiles.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{skippedFiles.length} file(s) skipped</span>
            </div>
            <ul className="mt-1.5 space-y-1 text-[11px] opacity-90">
              {skippedFiles.slice(0, 4).map((f, i) => (
                <li key={i} className="truncate">
                  • {f.name}: {f.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Uploaded Knowledge Sources */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              Knowledge Sources ({status.sources.length})
            </span>
            {status.sources.length > 0 && (
              <button
                type="button"
                onClick={onClearSession}
                className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <AnimatePresence initial={false}>
              {status.sources.length === 0 ? (
                <p className="rounded-xl border border-stone-200/70 bg-white/60 px-3 py-4 text-center text-xs text-stone-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
                  No documents in this session yet.
                </p>
              ) : (
                status.sources.map((src, idx) => (
                  <motion.div
                    key={src.source_id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.16, delay: Math.min(idx * 0.03, 0.2) }}
                    className="group flex items-start justify-between gap-2 rounded-xl border border-stone-200/80 bg-white p-2.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/70"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        <SourceIcon type={src.file_type} kind={src.kind} />
                      </div>
                      <div className="min-w-0">
                        <p
                          className="truncate text-xs font-medium text-stone-800 dark:text-zinc-100"
                          title={src.name}
                        >
                          {src.name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
                          <span>{formatBytes(src.size_bytes)}</span>
                          <span>·</span>
                          <span>{src.chunk_count} chunks</span>
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-teal-500" />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveSource(src.source_id)}
                      title="Remove source"
                      className="rounded-md p-1 text-stone-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Footer: Memory Bar, Privacy Indicator, Theme Toggle */}
      <div className="space-y-3 border-t border-stone-200/80 p-4 dark:border-zinc-800">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-stone-500 dark:text-zinc-400">
            <span>Session RAM Usage</span>
            <span className="font-mono">
              {formatBytes(status.memory_bytes)} / {formatBytes(status.max_memory_bytes)}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-300 dark:bg-teal-500"
              style={{ width: `${memoryPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-stone-200/50 p-2 text-[11px] leading-snug text-stone-600 dark:bg-zinc-900 dark:text-zinc-400">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
          <span>
            Session-only storage · Documents are not permanently saved. Retrieved excerpts are
            sent to Groq LLM during answer generation.
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClearSession}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Session
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title="Toggle Light / Dark Mode"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                Light
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-stone-600" />
                Dark
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  )
}
