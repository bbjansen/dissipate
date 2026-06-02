'use client'

import { Square, icons, type LucideIcon as LucideIconType } from 'lucide-react'

interface Props {
  name: string
  className?: string
  strokeWidth?: number
}

function toPascalCase(kebab: string): string {
  return kebab
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('')
}

export function LucideIcon({ name, className, strokeWidth = 1.5 }: Props) {
  const pascal = toPascalCase(name) as keyof typeof icons
  const Component: LucideIconType = (icons[pascal] as LucideIconType) ?? Square
  return <Component className={className} strokeWidth={strokeWidth} />
}
