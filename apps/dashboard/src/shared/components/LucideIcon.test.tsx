import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { LucideIcon } from './LucideIcon'

describe('LucideIcon', () => {
  it('renders known lucide name as svg', () => {
    const { container } = render(<LucideIcon name="shield-alert" className="h-4 w-4" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeTruthy()
    expect(svg?.getAttribute('class')).toContain('h-4 w-4')
  })

  it('renders fallback square for unknown name', () => {
    const { container } = render(<LucideIcon name="not-a-real-icon-name" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeTruthy()
  })
})
