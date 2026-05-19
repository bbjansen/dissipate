'use client'

import { forwardRef } from 'react'

interface WidgetCardProps {
  title: string
  isEditing?: boolean
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}

export const WidgetCard = forwardRef<HTMLDivElement, WidgetCardProps>(
  function WidgetCard({ title, isEditing = false, children, className, style, ...rest }, ref) {
    return (
      <div
        ref={ref}
        className={`flex flex-col rounded-xl border border-gray-800/60 bg-gray-900/80 overflow-hidden ${
          isEditing ? 'ring-1 ring-cyan-500/20' : ''
        } ${className ?? ''}`}
        style={style}
        {...rest}
      >
        {/* Header with drag handle */}
        <div
          className={`drag-handle flex items-center gap-2 px-4 py-2.5 border-b border-gray-800/50 ${
            isEditing
              ? 'cursor-grab bg-gray-800/40 active:cursor-grabbing'
              : 'bg-gray-900/60'
          }`}
        >
          {isEditing && (
            <svg
              className="h-4 w-4 shrink-0 text-gray-500"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <circle cx="4" cy="3" r="1.2" />
              <circle cx="4" cy="8" r="1.2" />
              <circle cx="4" cy="13" r="1.2" />
              <circle cx="10" cy="3" r="1.2" />
              <circle cx="10" cy="8" r="1.2" />
              <circle cx="10" cy="13" r="1.2" />
            </svg>
          )}
          <span className="text-xs font-semibold tracking-wide text-gray-300 uppercase">
            {title}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4">{children}</div>
      </div>
    )
  },
)
