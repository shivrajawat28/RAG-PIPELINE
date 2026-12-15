import { useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism'
import 'katex/dist/katex.min.css'
import type { RetrievedSource, ThemeMode } from '../types/rag'

interface MarkdownRendererProps {
  content: string
  theme: ThemeMode
  sources?: RetrievedSource[]
  activeCitationRank?: number | null
  onSelectCitation?: (rank: number) => void
  streaming?: boolean
}

function CodeBlock({
  language,
  code,
  theme,
}: {
  language: string
  code: string
  theme: ThemeMode
}) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-stone-200 dark:border-zinc-800">
      <div className="flex items-center justify-between border-b border-stone-200 bg-stone-100/90 px-3.5 py-2 text-[11px] font-medium text-stone-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
        <span className="font-mono lowercase">{language || 'text'}</span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition hover:bg-stone-200/80 dark:hover:bg-zinc-800"
        >
          {copied ? <Check className="h-3 w-3 text-teal-600" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <SyntaxHighlighter
        language={language || 'text'}
        style={theme === 'dark' ? oneDark : oneLight}
        customStyle={{
          margin: 0,
          padding: '0.95rem 1.1rem',
          fontSize: '0.82rem',
          lineHeight: '1.6',
          background: theme === 'dark' ? '#111318' : '#FAF9F6',
        }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  )
}

function normalizeSegment(segment: string, maxRank: number): string {
  // Process line-by-line so table rows don't break when <br> is normalized
  const lines = segment.split('\n')
  const normalizedLines = lines.map((line) => {
    const isTableRow = line.trimStart().startsWith('|')
    let out = line.replace(/<br\s*\/?>/gi, isTableRow ? '; ' : '  \n')
    out = out.replace(/<\/?(?:p|div|span|table|thead|tbody|tr|td|th)[^>]*>/gi, isTableRow ? ' ' : '\n')
    return out
  })

  let text = normalizedLines.join('\n')

  // Convert [Source N] or [N] (when matching a valid retrieved source rank) into clickable citation links
  if (maxRank > 0) {
    text = text.replace(/\[Source\s+(\d+)\]/gi, (match, numStr) => {
      const n = Number(numStr)
      if (n >= 1 && n <= maxRank) {
        return `[${n}](#citation-${n})`
      }
      return match
    })
  }

  return text
}

function normalizeMarkdownContent(raw: string, maxRank: number): string {
  if (!raw) return ''
  // Preserve fenced code blocks untouched while normalizing prose & tables
  const parts = raw.split(/(```[\s\S]*?```)/g)
  return parts
    .map((part, idx) => (idx % 2 === 1 ? part : normalizeSegment(part, maxRank)))
    .join('')
}

export default function MarkdownRenderer({
  content,
  theme,
  sources = [],
  activeCitationRank,
  onSelectCitation,
  streaming = false,
}: MarkdownRendererProps) {
  const maxRank = sources.length
  const normalized = useMemo(
    () => normalizeMarkdownContent(content, maxRank),
    [content, maxRank]
  )

  return (
    <div className="max-w-[72ch] text-[15.5px] leading-[1.72] text-stone-800 break-words dark:text-zinc-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-6 mb-3 border-b border-stone-200 pb-1.5 text-xl font-bold tracking-tight text-stone-900 first:mt-0 dark:border-zinc-800 dark:text-zinc-50">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-6 mb-2.5 text-lg font-semibold tracking-tight text-stone-900 first:mt-0 dark:text-zinc-50">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-5 mb-2 text-[15.5px] font-semibold text-stone-900 first:mt-0 dark:text-zinc-100">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-4 mb-1.5 text-sm font-semibold uppercase tracking-wide text-stone-700 first:mt-0 dark:text-zinc-300">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="my-3.5 leading-[1.72] first:mt-0 last:mb-0">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="my-3.5 list-disc space-y-1.5 pl-6 marker:text-stone-400 dark:marker:text-zinc-500">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-3.5 list-decimal space-y-1.5 pl-6 marker:text-stone-500 dark:marker:text-zinc-400">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="pl-1 leading-[1.7]">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-stone-900 dark:text-white">{children}</strong>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-4 rounded-r-lg border-l-2 border-teal-600/70 bg-stone-50/80 py-2 pl-4 pr-3 italic text-stone-600 dark:border-teal-500/70 dark:bg-zinc-900/50 dark:text-zinc-300">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-6 border-stone-200 dark:border-zinc-800" />,
          table: ({ children }) => (
            <div className="my-5 w-full overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-2xs dark:border-zinc-800 dark:bg-zinc-950/60">
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-stone-200 bg-stone-100/90 dark:border-zinc-800 dark:bg-zinc-900/90">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-stone-200/80 dark:divide-zinc-800/80">
              {children}
            </tbody>
          ),
          tr: ({ children }) => (
            <tr className="transition-colors hover:bg-stone-50/70 dark:hover:bg-zinc-900/40">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-zinc-300">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="min-w-[120px] px-4 py-3 align-top text-sm leading-relaxed text-stone-700 break-words dark:text-zinc-200">
              {children}
            </td>
          ),
          a: ({ href, children }) => {
            if (href?.startsWith('#citation-')) {
              const rank = Number(href.replace('#citation-', ''))
              const src = sources.find((s) => s.rank === rank)
              const isSelected = activeCitationRank === rank
              return (
                <button
                  type="button"
                  onClick={() => onSelectCitation?.(rank)}
                  title={src ? `${src.source}${src.page ? ` (p.${src.page})` : ''}` : `Source ${rank}`}
                  className={`mx-0.5 inline-flex -translate-y-0.5 items-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none transition ${
                    isSelected
                      ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500 dark:text-zinc-950'
                      : 'border-teal-600/30 bg-teal-50 text-teal-800 hover:border-teal-600/60 hover:bg-teal-100 dark:border-teal-500/30 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60'
                  }`}
                >
                  {children}
                </button>
              )
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-sky-700 underline decoration-sky-600/40 underline-offset-2 transition hover:text-sky-800 dark:text-sky-400 dark:hover:text-sky-300"
              >
                {children}
              </a>
            )
          },
          code: ({ className, children, ...props }) => {
            const match = /language-(\w+)/.exec(className || '')
            const raw = String(children).replace(/\n$/, '')
            const isBlock = Boolean(match) || raw.includes('\n')
            if (isBlock) {
              return (
                <CodeBlock language={match?.[1] || 'text'} code={raw} theme={theme} />
              )
            }
            return (
              <code
                className="rounded-md border border-stone-200/80 bg-stone-100 px-1.5 py-0.5 font-mono text-[0.85em] text-stone-800 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-200"
                {...props}
              >
                {children}
              </code>
            )
          },
        }}
      >
        {normalized}
      </ReactMarkdown>

      {streaming && content && (
        <span className="ml-1 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-xs bg-teal-600 dark:bg-teal-400" />
      )}
    </div>
  )
}
