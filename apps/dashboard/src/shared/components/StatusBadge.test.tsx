import { render, screen } from '@testing-library/react'
import { StatusBadge } from './StatusBadge'

describe('StatusBadge', () => {
  it.each([
    ['candidate',   'Candidate',    'bg-slate-500'],
    ['detected',    'Detected',     'bg-blue-500'],
    ['under_review','Under Review', 'bg-amber-500'],
    ['confirmed',   'Confirmed',    'bg-green-500'],
    ['disputed',    'Disputed',     'bg-orange-500'],
    ['retracted',   'Retracted',    'bg-red-500'],
    ['archived',    'Archived',     'bg-gray-700'],
    ['superseded',  'Superseded',   'bg-violet-500'],
  ] as const)('renders %s with correct label and color class', (state, label, cls) => {
    const { container } = render(<StatusBadge status={state} />)
    expect(screen.getByText(label)).toBeInTheDocument()
    expect(container.firstChild).toHaveClass(cls)
  })
})
