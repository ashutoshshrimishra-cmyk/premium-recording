import { memo } from 'react'
import { Settings } from 'lucide-react'
import { useRecorderStore } from './store'

export const Header = memo(function Header() {
  const view = useRecorderStore((state) => state.view)
  const setView = useRecorderStore((state) => state.setView)
  return (
    <header className="flex h-9 items-center gap-2.5">
      <svg className="size-8 shrink-0" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" style={{ fill: 'var(--logo-bg)' }} />
        <path
          d="M5.5 10V5.5H10M22 5.5h4.5V10M26.5 22v4.5H22M10 26.5H5.5V22"
          fill="none"
          style={{ stroke: 'var(--logo-fg-soft)' }}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle
          cx="16"
          cy="16"
          r="8"
          fill="none"
          style={{ stroke: 'var(--logo-fg)' }}
          strokeWidth="1.4"
        />
        <circle cx="16" cy="16" r="5.8" style={{ fill: 'var(--record)' }} />
      </svg>
      <span className="text-sm font-semibold tracking-tight">Premium Recording</span>
      <span className="ml-auto text-[11px] text-[var(--muted)]">v{__APP_VERSION__}</span>
      <button
        type="button"
        onClick={() => setView(view === 'settings' ? 'main' : 'settings')}
        title={view === 'settings' ? 'Back to recording' : 'Settings'}
        aria-label={view === 'settings' ? 'Back to recording' : 'Open settings'}
        aria-pressed={view === 'settings'}
        className={`flex size-8 items-center justify-center rounded-lg border ${
          view === 'settings' ? 'border-[var(--accent)]' : 'border-[var(--border)]'
        }`}
      >
        <Settings className="size-4" aria-hidden="true" />
      </button>
    </header>
  )
})
