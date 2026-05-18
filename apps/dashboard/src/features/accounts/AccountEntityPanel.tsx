'use client'

import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { useAccountEntities } from './hooks/useAccounts'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

const ENTITY_TYPE_STYLE: Record<string, { bg: string; text: string }> = {
  person:       { bg: 'bg-blue-900/40',    text: 'text-blue-300' },
  organization: { bg: 'bg-purple-900/40',  text: 'text-purple-300' },
  hashtag:      { bg: 'bg-green-900/40',   text: 'text-green-300' },
  location:     { bg: 'bg-amber-900/40',   text: 'text-amber-300' },
  event:        { bg: 'bg-pink-900/40',    text: 'text-pink-300' },
  product:      { bg: 'bg-cyan-900/40',    text: 'text-cyan-300' },
  url:          { bg: 'bg-orange-900/40',  text: 'text-orange-300' },
  topic:        { bg: 'bg-indigo-900/40',  text: 'text-indigo-300' },
}

const DEFAULT_TYPE_STYLE = { bg: 'bg-gray-700/40', text: 'text-gray-400' }

const ENTITY_TYPE_ICON: Record<string, string> = {
  person:       'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  organization: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  hashtag:      'M7 20l4-16m2 16l4-16M6 9h14M4 15h14',
  location:     'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z',
  event:        'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  product:      'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  url:          'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  topic:        'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
}

const DEFAULT_ICON = 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'

function getMentionBarWidth(count: number, maxCount: number): string {
  if (maxCount === 0) return '0%'
  return `${Math.max(8, (count / maxCount) * 100)}%`
}

export function AccountEntityPanel({ accountId }: Props) {
  const router = useRouter()
  const { data: entities, isLoading, isError, refetch } = useAccountEntities(accountId)

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-400">Entity Mentions</h3>
        <LoadingSkeleton count={4} className="h-10" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5 text-center">
        <p className="text-sm text-red-400">Failed to load entities.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    )
  }

  const list = entities ?? []
  const maxCount = list.length > 0 ? Math.max(...list.map((e) => e.mention_count)) : 0

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
      <div className="mb-4 flex items-center gap-2">
        <svg className="h-4 w-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
        </svg>
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">Entity Mentions</h3>
        {list.length > 0 && (
          <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-medium text-gray-500">
            {list.length}
          </span>
        )}
      </div>

      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-600">No entity mentions extracted yet</p>
      ) : (
        <div className="space-y-1.5">
          {list.map((entity) => {
            const typeStyle = ENTITY_TYPE_STYLE[entity.entity_type] ?? DEFAULT_TYPE_STYLE
            const icon = ENTITY_TYPE_ICON[entity.entity_type] ?? DEFAULT_ICON

            return (
              <button
                key={entity.entity_id}
                onClick={() => router.push(`/entities/${entity.entity_id}`)}
                className="group flex w-full items-center gap-3 rounded-lg bg-gray-800/30 px-3 py-2.5 text-left transition-all hover:bg-gray-800/50"
              >
                {/* Icon */}
                <svg className={clsx('h-4 w-4 flex-shrink-0', typeStyle.text)} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
                </svg>

                {/* Name + Type */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm text-white group-hover:text-cyan-300 transition-colors">
                      {entity.name}
                    </span>
                    <span className={clsx('flex-shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium', typeStyle.bg, typeStyle.text)}>
                      {entity.entity_type}
                    </span>
                  </div>
                  {/* Bar */}
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-gray-800">
                    <div
                      className="h-full rounded-full bg-indigo-500/60 transition-all"
                      style={{ width: getMentionBarWidth(entity.mention_count, maxCount) }}
                    />
                  </div>
                </div>

                {/* Count */}
                <span className="flex-shrink-0 font-mono text-xs font-semibold text-gray-400">
                  {entity.mention_count}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
