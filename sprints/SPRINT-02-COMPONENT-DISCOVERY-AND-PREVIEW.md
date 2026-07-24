# Sprint 2 — Component Discovery & Preview Rendering

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 2                              |
| Duration        | 2 weeks                        |
| Goal            | Sidebar lists components from the project, clicking one renders it live in the center panel inside an iframe |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 1                       |
| Blocks          | Sprint 3, Sprint 4             |

---

## Objective

The developer runs `npx statelab dev`. The sidebar populates with their React/Next.js components. Clicking a component name renders the real, interactive component inside an isolated iframe in the center panel. The component is fully functional — state, hooks, context all work.

---

## Tech Stack Used This Sprint

| Layer                  | Choice             | Why                                                  |
| ---------------------- | ------------------ | ---------------------------------------------------- |
| Component Discovery    | `fast-glob` + AST  | Find files matching patterns, detect exports         |
| AST Parsing            | `@swc/core`        | Fast TypeScript/JSX parsing for export detection     |
| Iframe Isolation       | `<iframe>`         | Full CSS/JS isolation, sandboxed execution           |
| Iframe Communication   | `postMessage` API  | Typed message protocol between dashboard and preview |
| Component Compilation  | Vite (dev server)  | Compile TSX on the fly with HMR                      |
| Error Boundary         | Custom React       | Catch component crashes, show recovery UI            |
| File Watching          | `chokidar`         | Detect new/changed/deleted component files           |

---

## Tasks

### 2.1 — Component File Discovery

- [ ] Create `ComponentDiscovery` service in `@statelab/runtime`:
  ```ts
  interface DiscoveredComponent {
    id: string                    // unique hash of file path
    filePath: string              // absolute path to file
    relativePath: string          // relative to project root
    exportName: string            // "default" or named export
    displayName: string           // inferred component name
    group: string                 // directory-based grouping
    hasDefaultExport: boolean
    namedExports: string[]        // all named exports that look like components
    lastModified: number          // timestamp for cache invalidation
  }
  ```
- [ ] Scan algorithm:
  1. Read `include` and `exclude` patterns from config
  2. Use `fast-glob` to find matching files
  3. Parse each file with `@swc/core` (fast, handles TypeScript + JSX)
  4. Detect exports: `export default`, `export function ComponentName`, `export const ComponentName`
  5. Filter to likely React components:
     - Function/arrow function that starts with uppercase letter
     - Returns JSX (detected from AST)
     - Skip: utility functions, constants, types, hooks (start with `use`)
  6. Build `DiscoveredComponent[]` array
  7. Group by directory structure
- [ ] Expose via API: `GET /__statelab/api/components`
  - Returns array of `DiscoveredComponent`
  - Cached in memory, invalidated on file change

**Edge cases:**
- File has multiple component exports — list each as a separate entry
- File re-exports from another file (`export { Button } from './Button'`) — follow one level of re-exports
- File has no React components (only utilities) — skip it, don't list
- File has a syntax error — skip it, log warning, don't crash the scanner
- File is a `.jsx` file (no TypeScript) — must still be parsed
- File uses `React.memo()`, `forwardRef()` — detect wrapped components
- File uses `export default memo(function Name() {})` — extract "Name"
- Display name: `UserProfileCard.tsx` → "User Profile Card" (split on caps and dots)
- Components in `node_modules` — always excluded
- Components in test files (`*.test.tsx`, `*.spec.tsx`) — always excluded
- Thousands of components in a large project — scan must complete in < 3 seconds
- `index.tsx` files — use parent directory name as display name
- Barrel files (`index.ts` that re-exports) — follow re-exports, attribute to original file
- Dynamic imports / lazy components — detect `React.lazy()` wrapper, note as lazy
- Server Components (Next.js) — detect `"use server"` directive, flag as server-only (cannot preview in browser)
- Client Components (Next.js) — detect `"use client"` directive, these are previewable

### 2.2 — File Watcher

- [ ] Watch project files using `chokidar`:
  - Watch paths from `include` config
  - Ignore paths from `exclude` config
  - Events: `add`, `change`, `unlink`
- [ ] On file change:
  1. Re-parse only the changed file
  2. Update the component list
  3. Push update to dashboard via WebSocket: `{ type: "components:updated", components: [...] }`
  4. If a currently-previewed component changed, trigger iframe reload
- [ ] Debounce rapid changes (300ms)

**Edge cases:**
- File saved but content identical — skip re-parse (compare hash)
- Rename file — `unlink` + `add` events, component ID changes
- Move file to excluded path — remove from list
- Delete the only component file — sidebar shows empty state
- Watch limit hit on Linux — print warning: `Increase fs.inotify.max_user_watches`
- `.git` operations (branch switch) — many files change at once, batch updates
- Symlinked files — resolve to real path, don't double-list

### 2.3 — Sidebar Component List

- [ ] Fetch component list from `/__statelab/api/components` on mount
- [ ] Subscribe to WebSocket for live updates
- [ ] Render grouped tree:
  ```
  📁 components/
    📄 Button (default)
    📄 Input (default)
    📄 Select (default)
  📁 pages/
    📄 OrdersPage (default)
    📄 ProfilePage (default)
  📁 features/auth/
    📄 LoginForm (default)
    📄 SignupForm (default)
  ```
- [ ] Each item shows:
  - Component name
  - Export type badge: "default" or "named"
  - File path (on hover tooltip)
  - Last modified indicator (dot for recently changed)
- [ ] Search/filter input at top:
  - Real-time filtering as user types
  - Matches component name and file path
  - Keyboard navigable: arrow keys + Enter
  - `Cmd/Ctrl+K` focuses search
- [ ] Selected component highlighted
- [ ] Groups collapsible, state persisted to localStorage
- [ ] Empty state: "No components found. Check your `include` patterns in statelab.config.ts"

**Edge cases:**
- Search returns zero results — show "No components match '<query>'"
- Component name is very long (`SuperLongComponentNameThatDoesNotFitInSidebar`) — truncate with ellipsis, full name in tooltip
- 500+ components — virtualize list with `@tanstack/react-virtual`
- Special characters in file path — encode properly
- Component added while search is active — re-filter against current query
- Group has only one component — still show the group header

### 2.4 — Iframe Preview System

- [ ] Architecture:
  ```
  Dashboard (host)
    ↕ postMessage
  Iframe (preview)
    → Loads Vite-compiled component
    → Runs in isolated DOM
    → MSW intercepts API calls (future sprint)
  ```
- [ ] Iframe serves from `/__statelab/preview?component=<id>&export=<name>`
- [ ] Preview page structure:
  ```html
  <!DOCTYPE html>
  <html>
  <head>
    <script type="module" src="/__statelab/runtime.js"></script>
  </head>
  <body>
    <div id="statelab-root"></div>
  </body>
  </html>
  ```
- [ ] Runtime script (`@statelab/runtime`):
  1. Parse URL params for component ID and export name
  2. Dynamically import the component file
  3. Render it into `#statelab-root` using `createRoot`
  4. Wrap in `ErrorBoundary`
  5. Set up `postMessage` listener for commands from dashboard
  6. Report render status back to dashboard

**Edge cases:**
- Component import fails — show error message inside iframe, report to dashboard
- Component throws during render — ErrorBoundary catches, shows crash details
- Component has unhandled promise rejection — global handler catches, reports
- Component needs React context (ThemeProvider, Router) — provide generic wrappers (configurable)
- Component imports CSS modules — Vite handles this
- Component imports images/assets — Vite handles with correct base path
- Component uses `window.location` — iframe has its own location, may need shimming
- Component calls `fetch` — passes through (no interception yet, that's Sprint 4)
- Component uses `next/image` — needs a Next.js image loader shim
- Component uses `next/link` — needs a Router shim
- Component uses `next/router` or `next/navigation` — provide mock router context
- Infinite render loop — detect via render count, kill after 100 renders in 1 second
- Memory leak in component — iframe can be fully destroyed and recreated
- Component uses portal (`createPortal`) — portal target is inside iframe, works naturally
- Multiple components selected rapidly — cancel pending loads, only render latest

### 2.5 — Dashboard ↔ Iframe Communication Protocol

- [ ] Define typed message protocol in `@statelab/shared`:
  ```ts
  // Dashboard → Iframe
  type DashboardMessage =
    | { type: "render"; componentId: string; exportName: string; props: Record<string, unknown> }
    | { type: "update-props"; props: Record<string, unknown> }
    | { type: "set-viewport"; width: number; height: number }
    | { type: "get-state" }
    | { type: "reload" }

  // Iframe → Dashboard
  type PreviewMessage =
    | { type: "ready" }
    | { type: "rendered"; success: boolean; error?: string }
    | { type: "error"; message: string; stack?: string }
    | { type: "console"; level: "log" | "warn" | "error"; args: unknown[] }
    | { type: "state"; componentState: Record<string, unknown> }
    | { type: "resize"; contentWidth: number; contentHeight: number }
  ```
- [ ] Origin validation on both sides
- [ ] Timeout handling: if iframe doesn't send `ready` within 5 seconds, show error
- [ ] Message queue: if dashboard sends messages before iframe is ready, queue them

**Edge cases:**
- Iframe navigates away (component has a link click) — detect, offer to reload
- Iframe crashes (out of memory) — detect via heartbeat, show error
- Multiple iframes from tabs — messages routed by unique iframe ID
- Serialization: props must be JSON-serializable — validate before sending, warn on functions/symbols
- Large props object — warn if > 1MB serialized

### 2.6 — Error Boundary & Crash Recovery

- [ ] Create `StatelabErrorBoundary` component for iframe:
  ```tsx
  class StatelabErrorBoundary extends React.Component {
    state = { hasError: false, error: null, errorInfo: null }
    
    static getDerivedStateFromError(error) { return { hasError: true, error } }
    componentDidCatch(error, errorInfo) { 
      // Report to dashboard via postMessage
    }
    
    render() {
      if (this.state.hasError) {
        return <ErrorDisplay error={this.state.error} onRetry={this.reset} />
      }
      return this.props.children
    }
  }
  ```
- [ ] Error display shows:
  - Error message
  - Component stack trace
  - File path and line number
  - "Retry" button that remounts the component
  - "Copy Error" button
- [ ] Dashboard shows error state in center panel header:
  - Red banner: "Component crashed — see preview for details"
  - Error count badge

**Edge cases:**
- Error in event handler (not caught by ErrorBoundary) — use global `window.onerror`
- Error in async code (Promise rejection) — use `window.onunhandledrejection`
- Error in `useEffect` cleanup — caught by ErrorBoundary
- Error during hydration — caught by ErrorBoundary
- Infinite error loop (error in error boundary itself) — detect, show minimal fallback

### 2.7 — Console Capture

- [ ] Inside iframe, intercept console methods:
  ```ts
  const originalConsole = { ...console }
  ;["log", "warn", "error", "info", "debug"].forEach(method => {
    console[method] = (...args) => {
      originalConsole[method](...args) // Still log to real console
      postMessage({ type: "console", level: method, args: serializeArgs(args) })
    }
  })
  ```
- [ ] Dashboard bottom panel shows captured console output:
  - Color-coded: log (gray), warn (yellow), error (red)
  - Timestamp
  - Expandable object inspection
  - Clear button
  - Filter by level
  - Count badges on panel tab
- [ ] Serialize complex objects safely (handle circular references, DOM nodes, etc.)

**Edge cases:**
- Console output is extremely high volume — throttle to last 500 entries, show "N entries hidden"
- Circular object in console.log — use `JSON.stringify` with circular reference handler
- DOM node in console.log — serialize as `<div class="...">`
- `console.table` — show as formatted table
- `console.group` / `console.groupEnd` — show nested
- Error objects — serialize `message`, `stack`, `cause`
- Arguments include functions — show as `[Function: name]`

---

## Definition of Done

- [ ] Sidebar shows all React components from a sample test project
- [ ] Search filters components in real-time
- [ ] Clicking a component renders it live in the center iframe
- [ ] Component is interactive (clicks, state changes work)
- [ ] Component file changes trigger hot reload in preview
- [ ] Adding a new component file appears in sidebar within 1 second
- [ ] Deleting a component file removes it from sidebar
- [ ] Component render errors show clear error UI with retry option
- [ ] Console output from component appears in bottom panel
- [ ] Next.js `"use client"` components work in preview
- [ ] Server components are flagged as non-previewable
- [ ] CI passes with all new tests

---

## Risks

| Risk                                         | Mitigation                                        |
| -------------------------------------------- | ------------------------------------------------- |
| SWC parsing misses exotic export patterns     | Add fallback regex-based detection               |
| Large projects slow to scan                   | Parallelize with worker threads, cache results   |
| Component needs app-level providers           | Sprint 3 adds provider configuration            |
| Next.js components need framework-specific shims | Build shim library, test against Next.js app  |
| Iframe sandboxing blocks needed APIs          | Use `sandbox="allow-scripts allow-same-origin"`  |
| Vite HMR in iframe is unreliable              | Fall back to full reload on HMR failure          |
