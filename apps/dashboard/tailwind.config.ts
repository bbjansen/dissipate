import type { Config } from 'tailwindcss';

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
        // Campaign state colors (static)
        'state-candidate': '#64748b',
        'state-detected': '#3b82f6',
        'state-under-review': '#f59e0b',
        'state-confirmed': '#22c55e',
        'state-disputed': '#f97316',
        'state-retracted': '#ef4444',
        'state-archived': '#374151',
        'state-superseded': '#8b5cf6',
        // Theme-aware semantic colors (CSS variables)
        surface: {
          DEFAULT: 'var(--bg-primary)',
          secondary: 'var(--bg-secondary)',
          card: 'var(--bg-card)',
          'card-hover': 'var(--bg-card-hover)',
          subtle: 'var(--bg-subtle)',
        },
        border: {
          DEFAULT: 'var(--border-primary)',
          accent: 'var(--border-accent)',
        },
        content: {
          DEFAULT: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        accent: {
          DEFAULT: 'var(--accent-primary)',
          success: 'var(--accent-success)',
          warning: 'var(--accent-warning)',
          danger: 'var(--accent-danger)',
        },
        threat: {
          high: 'var(--threat-high)',
          medium: 'var(--threat-medium)',
          low: 'var(--threat-low)',
        },
      },
    },
  },
  plugins: [],
};

export default config;
