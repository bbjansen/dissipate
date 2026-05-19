'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

/**
 * Minimal markdown-to-HTML converter.
 * Supports: ## headings, **bold**, *italic*, `code`, - lists, [links](url), paragraphs.
 *
 * Content is user-authored local notes stored in localStorage, not external input.
 * HTML entities are escaped before inline formatting is applied.
 */
function markdownToHtml(md: string): string {
  const lines = md.split('\n')
  const html: string[] = []
  let inList = false

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]

    // Close list if we're in one and this line doesn't start with -
    if (inList && !line.match(/^\s*-\s/)) {
      html.push('</ul>')
      inList = false
    }

    // Headings
    const h3Match = line.match(/^###\s+(.+)/)
    if (h3Match) {
      html.push(`<h3 class="text-sm font-semibold text-white mt-3 mb-1">${inlineFormat(h3Match[1])}</h3>`)
      continue
    }
    const h2Match = line.match(/^##\s+(.+)/)
    if (h2Match) {
      html.push(`<h2 class="text-base font-bold text-white mt-4 mb-1">${inlineFormat(h2Match[1])}</h2>`)
      continue
    }
    const h1Match = line.match(/^#\s+(.+)/)
    if (h1Match) {
      html.push(`<h1 class="text-lg font-bold text-white mt-4 mb-2">${inlineFormat(h1Match[1])}</h1>`)
      continue
    }

    // List items
    const listMatch = line.match(/^\s*-\s+(.+)/)
    if (listMatch) {
      if (!inList) {
        html.push('<ul class="list-disc list-inside space-y-0.5 text-sm text-gray-300">')
        inList = true
      }
      html.push(`<li>${inlineFormat(listMatch[1])}</li>`)
      continue
    }

    // Empty line = break
    if (line.trim() === '') {
      html.push('<br />')
      continue
    }

    // Paragraph
    html.push(`<p class="text-sm text-gray-300 leading-relaxed">${inlineFormat(line)}</p>`)
  }

  if (inList) {
    html.push('</ul>')
  }

  return html.join('\n')
}

/** Apply inline formatting: bold, italic, code, links. HTML entities are escaped first. */
function inlineFormat(text: string): string {
  // Escape HTML entities first to prevent injection
  let result = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  // Inline code
  result = result.replace(/`([^`]+)`/g, '<code class="rounded bg-gray-800 px-1 py-0.5 text-xs font-mono text-cyan-400">$1</code>')

  // Links [text](url)
  result = result.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-cyan-400 underline hover:text-cyan-300">$1</a>',
  )

  // Bold
  result = result.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-white">$1</strong>')

  // Italic
  result = result.replace(/\*([^*]+)\*/g, '<em class="italic text-gray-200">$1</em>')

  return result
}

interface Props {
  campaignId: string
  onNoteSaved?: () => void
}

function getStorageKey(campaignId: string): string {
  return `dissipate:notes:${campaignId}`
}

export function CampaignNotesPanel({ campaignId, onNoteSaved }: Props) {
  const [notes, setNotes] = useState('')
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onSaveRef = useRef(onNoteSaved)
  onSaveRef.current = onNoteSaved

  // Load from localStorage on mount / campaignId change
  useEffect(() => {
    const key = getStorageKey(campaignId)
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const parsed = JSON.parse(raw) as { content: string; savedAt: string }
        setNotes(parsed.content ?? '')
        setLastSaved(parsed.savedAt ?? null)
      } else {
        // Migrate old format keys
        const oldContent = localStorage.getItem(`dissipate_notes_${campaignId}`)
        const oldTs = localStorage.getItem(`dissipate_notes_ts_${campaignId}`)
        if (oldContent) {
          setNotes(oldContent)
          setLastSaved(oldTs)
          // Migrate to new format
          localStorage.setItem(key, JSON.stringify({ content: oldContent, savedAt: oldTs }))
          localStorage.removeItem(`dissipate_notes_${campaignId}`)
          localStorage.removeItem(`dissipate_notes_ts_${campaignId}`)
        } else {
          setNotes('')
          setLastSaved(null)
        }
      }
    } catch {
      setNotes('')
      setLastSaved(null)
    }
  }, [campaignId])

  const saveNotes = useCallback(
    (value: string) => {
      const now = new Date().toISOString()
      localStorage.setItem(
        getStorageKey(campaignId),
        JSON.stringify({ content: value, savedAt: now }),
      )
      setLastSaved(now)
      onSaveRef.current?.()
    },
    [campaignId],
  )

  const handleChange = useCallback(
    (value: string) => {
      setNotes(value)
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => saveNotes(value), 500)
    },
    [saveNotes],
  )

  // Clean up debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  const formatTimestamp = (iso: string | null): string => {
    if (!iso) return 'Not yet saved'
    const d = new Date(iso)
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }

  return (
    <section
      aria-label="Investigation notes"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg
            className="h-4 w-4 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
            />
          </svg>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
            Investigation Notes
          </h3>
        </div>
        <span className="text-xs text-gray-500">
          {lastSaved ? `Saved ${formatTimestamp(lastSaved)}` : 'Not yet saved'}
        </span>
      </div>

      {/* Split view: editor left, preview right */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Editor */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-gray-500">
            Markdown
          </p>
          <textarea
            value={notes}
            onChange={e => handleChange(e.target.value)}
            placeholder="Write investigation notes in Markdown..."
            className="h-64 w-full resize-y rounded-md border border-gray-700 bg-gray-800/60 px-3 py-2.5 text-sm text-gray-200 placeholder-gray-600 transition-colors focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-mono"
            spellCheck
          />
        </div>

        {/* Preview — content is user-authored local notes with HTML entities escaped */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-gray-500">
            Preview
          </p>
          <div
            className="h-64 overflow-y-auto rounded-md border border-gray-700 bg-gray-800/30 px-3 py-2.5 space-y-1"
            dangerouslySetInnerHTML={{ __html: markdownToHtml(notes) }}
          />
        </div>
      </div>

      {/* Hint */}
      <p className="text-[10px] text-gray-600">
        Supports **bold**, *italic*, `code`, ## headings, - lists, and [links](url). Auto-saves as you type.
      </p>
    </section>
  )
}

/**
 * Retrieve stored notes for a campaign (used by report export).
 */
export function getStoredNotes(campaignId: string): string {
  if (typeof window === 'undefined') return ''
  return localStorage.getItem(getStorageKey(campaignId)) ?? ''
}
