import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      animation: {
        'pulse-subtle': 'pulse-subtle 2s ease-in-out 3',
      },
      keyframes: {
        'pulse-subtle': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.85' },
        },
      },
      colors: {
        'state-candidate': '#64748b',
        'state-detected': '#3b82f6',
        'state-under-review': '#f59e0b',
        'state-confirmed': '#22c55e',
        'state-disputed': '#f97316',
        'state-retracted': '#ef4444',
        'state-archived': '#374151',
        'state-superseded': '#8b5cf6',
      },
    },
  },
  plugins: [],
}

export default config
