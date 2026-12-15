import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FileText, FolderOpen, Globe, Link2, Trash2, UploadCloud } from 'lucide-react'

export default function SourceUploader({
  busy,
  onFilesUpload,
  onUrlIngest,
  onClear,
  stats,
}) {
  const fileRef = useRef(null)
  const folderRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [url, setUrl] = useState('')

  const handleDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    if (!busy && e.dataTransfer.files?.length) {
      onFilesUpload(e.dataTransfer.files)
    }
  }

  const submitUrl = (e) => {
    e.preventDefault()
    if (!url.trim() || busy) return
    onUrlIngest(url.trim())
    setUrl('')
  }

  return (
    <div className="space-y-4">
      {/* Upload Files / Folder Card */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 backdrop-blur-md shadow-lg">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            1. Upload Files or Folder
          </span>
          <span className="text-[10px] font-medium text-emerald-400">RAM Only</span>
        </div>

        <motion.div
          whileHover={{ scale: busy ? 1 : 1.01 }}
          whileTap={{ scale: busy ? 1 : 0.99 }}
          onClick={() => !busy && fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`group relative cursor-pointer overflow-hidden rounded-xl border border-dashed p-4 text-center transition-colors ${
            dragOver
              ? 'border-indigo-400 bg-indigo-500/15'
              : 'border-slate-700 bg-slate-950/50 hover:border-indigo-500/60 hover:bg-indigo-500/5'
          } ${busy ? 'pointer-events-none opacity-60' : ''}`}
        >
          <motion.div
            animate={dragOver ? { y: -4, scale: 1.08 } : { y: 0, scale: 1 }}
            className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-400"
          >
            <UploadCloud className="h-5 w-5" />
          </motion.div>
          <p className="text-xs font-semibold text-slate-200">
            Drop files here or click to browse
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            PDF, TXT, MD, CSV, XLSX, DOCX, JSON, Code
          </p>
        </motion.div>

        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onFilesUpload(e.target.files)
            e.target.value = ''
          }}
        />
        <input
          ref={folderRef}
          type="file"
          webkitdirectory=""
          directory=""
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onFilesUpload(e.target.files)
            e.target.value = ''
          }}
        />

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-indigo-500/50 hover:bg-slate-800 disabled:opacity-45"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-400" />
            Select Files
          </motion.button>
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            disabled={busy}
            onClick={() => folderRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-indigo-500/50 hover:bg-slate-800 disabled:opacity-45"
          >
            <FolderOpen className="h-3.5 w-3.5 text-violet-400" />
            Select Folder
          </motion.button>
        </div>
      </div>

      {/* Paste Link Card */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 backdrop-blur-md shadow-lg">
        <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Globe className="h-3.5 w-3.5 text-sky-400" />
          <span>2. Or Ingest Link (URL)</span>
        </div>
        <form onSubmit={submitUrl} className="flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/docs or .pdf"
            disabled={busy}
            required
            className="min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-indigo-500"
          />
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            type="submit"
            disabled={busy || !url.trim()}
            className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 disabled:opacity-45"
          >
            Fetch
          </motion.button>
        </form>
      </div>

      {/* In-Memory Knowledge Base Stats */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 backdrop-blur-md shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            In-Memory Knowledge Base
          </span>
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={onClear}
            className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/20"
          >
            <Trash2 className="h-3 w-3" />
            Clear RAM
          </motion.button>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-2">
          {[
            { label: 'Sources', val: stats.sources.length, color: 'text-sky-400' },
            { label: 'Chunks', val: stats.total_chunks, color: 'text-indigo-400' },
            { label: 'FAISS Vectors', val: stats.total_vectors, color: 'text-emerald-400' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-center"
            >
              <motion.div
                key={item.val}
                initial={{ scale: 1.2, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`text-base font-bold ${item.color}`}
              >
                {item.val}
              </motion.div>
              <div className="text-[10px] text-slate-400">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
          <AnimatePresence initial={false}>
            {stats.sources.length === 0 ? (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-xs text-slate-500"
              >
                No documents loaded in RAM yet.
              </motion.p>
            ) : (
              stats.sources.map((src, idx) => (
                <motion.div
                  key={`${src.name}-${idx}`}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    {src.kind === 'link' ? (
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    )}
                    <span className="truncate text-slate-200" title={src.name}>
                      {src.name}
                    </span>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-400">{src.docs} doc</span>
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
