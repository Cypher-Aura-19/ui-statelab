import { useCallback, useState } from 'react'

interface HeaderBarProps {
  connectionStatus?: 'connected' | 'disconnected'
}

export function HeaderBar({ connectionStatus = 'connected' }: HeaderBarProps) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    // Check localStorage first, then fall back to OS preference
    const stored = globalThis.localStorage?.getItem('sl-theme')
    if (stored === 'dark' || stored === 'light') return stored
    return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  })

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      globalThis.localStorage?.setItem('sl-theme', next)
      globalThis.document.documentElement.setAttribute('data-theme', next)
      return next
    })
  }, [])

  const projectName = getProjectName()

  return (
    <header className="sl-header" role="banner">
      <div className="sl-header-left">
        <svg
          className="sl-logo"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect width="24" height="24" rx="4" fill="currentColor" opacity="0.2" />
          <path
            d="M7 8l5 4-5 4M12 16h5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="sl-project-name" title={projectName}>
          {projectName}
        </span>
      </div>

      <div className="sl-header-right">
        <div
          className={`sl-connection-dot ${connectionStatus}`}
          title={
            connectionStatus === 'connected'
              ? 'Server connected'
              : 'Server disconnected'
          }
          aria-label={
            connectionStatus === 'connected'
              ? 'Server connected'
              : 'Server disconnected'
          }
        />

        <button
          className="sl-icon-btn"
          onClick={toggleTheme}
          aria-label={
            theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
          }
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {theme === 'dark' ? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5L13 13M3 13l1.5-1.5M11.5 4.5L13 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M14 8.5A6.5 6.5 0 017.5 2 6.5 6.5 0 1014 8.5z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>

        <button
          className="sl-icon-btn"
          aria-label="Settings"
          title="Settings"
          onClick={() => {
            // Settings dialog stub — will be implemented in a later sprint
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5L13 13M3 13l1.5-1.5M11.5 4.5L13 3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </header>
  )
}

function getProjectName(): string {
  try {
    // Try to read from a meta tag injected by the server
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="sl-project-name"]',
    )
    if (meta?.content) return meta.content
  } catch {
    // Ignore
  }
  return 'StateLab'
}
