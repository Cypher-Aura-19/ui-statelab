import { useCallback, useState } from 'react'
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from 'react-resizable-panels'

import { HeaderBar } from './components/HeaderBar.js'

export function App() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [bottomCollapsed, setBottomCollapsed] = useState(false)

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((c) => !c)
  }, [])

  const toggleBottom = useCallback(() => {
    setBottomCollapsed((c) => !c)
  }, [])

  // Keyboard shortcuts
  useState(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault()
        toggleSidebar()
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'j') {
        e.preventDefault()
        toggleBottom()
      }
    }
    globalThis.addEventListener('keydown', handler)
    return () => globalThis.removeEventListener('keydown', handler)
  })

  return (
    <div className="sl-root">
      <HeaderBar />

      <div className="sl-main">
        <PanelGroup direction="horizontal" autoSaveId="statelab-main">
          {!sidebarCollapsed && (
            <>
              <Panel
                defaultSize={18}
                minSize={10}
                maxSize={30}
                id="sidebar"
                order={1}
              >
                <div
                  className="sl-panel sl-panel-sidebar"
                  role="navigation"
                  aria-label="Component list"
                >
                  <div className="sl-panel-header">Components</div>
                  <div className="sl-panel-body sl-empty-state">
                    <p>No components detected</p>
                    <p className="sl-text-muted">
                      Add components to your project and restart.
                    </p>
                  </div>
                </div>
              </Panel>
              <PanelResizeHandle
                className="sl-resize-handle sl-resize-handle-h"
                aria-label="Resize sidebar"
              />
            </>
          )}

          <Panel defaultSize={55} minSize={20} id="preview" order={2}>
            <div className="sl-panel sl-panel-center">
              <div className="sl-panel-header">Preview</div>
              <div className="sl-panel-body sl-empty-state">
                <p>Select a component</p>
                <p className="sl-text-muted">
                  Choose a component from the sidebar to preview it here.
                </p>
              </div>
            </div>
          </Panel>

          <PanelResizeHandle
            className="sl-resize-handle sl-resize-handle-h"
            aria-label="Resize right panel"
          />

          <Panel defaultSize={27} minSize={10} maxSize={40} id="scenarios" order={3}>
            <div className="sl-panel sl-panel-right">
              <div className="sl-panel-header">Scenarios</div>
              <div className="sl-panel-body sl-empty-state">
                <p>No scenarios yet</p>
                <p className="sl-text-muted">
                  Create scenarios to test your components in different states.
                </p>
              </div>
            </div>
          </Panel>
        </PanelGroup>
      </div>

      {!bottomCollapsed && (
        <>
          <PanelResizeHandle
            className="sl-resize-handle sl-resize-handle-v"
            aria-label="Resize bottom panel"
          />
          <div className="sl-bottom">
            <div className="sl-panel-header">
              Console
              <button
                className="sl-collapse-btn"
                onClick={toggleBottom}
                aria-label="Close console"
              >
                ✕
              </button>
            </div>
            <div className="sl-panel-body sl-empty-state">
              <p className="sl-text-muted">Console output appears here</p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
