# Sprint 4 — API Interception & Scenario Engine

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 4                              |
| Duration        | 2 weeks                        |
| Goal            | StateLab intercepts component API requests and lets the developer create scenarios that return fake responses (success, error, loading, empty) |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 2, Sprint 3             |
| Blocks          | Sprint 5, Sprint 6             |

---

## Objective

This is the core value sprint. When a component makes a `fetch` or `XMLHttpRequest` call, StateLab intercepts it and allows the developer to define what response to return — without the request ever reaching the real backend. Developers create reusable "scenarios" that describe these fake responses.

---

## Tech Stack Used This Sprint

| Layer                  | Choice             | Why                                                    |
| ---------------------- | ------------------ | ------------------------------------------------------ |
| API Interception       | MSW 2.x (browser)  | Industry-standard, intercepts at network level         |
| Request Detection      | MSW request handler inspection | Knows which URLs were intercepted     |
| Scenario Storage       | `.state.ts` files   | TypeScript for type safety, lives in repo              |
| Scenario Execution     | Custom engine       | Orchestrates response timing, sequences, retries      |
| Response Delay         | Configurable timer  | Simulate slow networks                                |
| Request Logging        | Custom middleware    | Track all requests for dashboard display               |
| Schema Validation      | Zod                 | Validate scenario file structure                       |

---

## Tasks

### 4.1 — MSW Integration in Iframe

- [ ] Install MSW as a dependency of `@statelab/runtime`
- [ ] Set up MSW browser worker:
  ```ts
  // Inside iframe runtime
  import { setupWorker } from 'msw/browser'

  const worker = setupWorker()
  await worker.start({
    serviceWorkerUrl: '/__statelab/mockServiceWorker.js',
    onUnhandledRequest: 'bypass', // Let real requests through by default
    quiet: true, // Don't log MSW messages to console
  })
  ```
- [ ] Serve `mockServiceWorker.js` from Vite plugin at `/__statelab/mockServiceWorker.js`
- [ ] Worker starts BEFORE component renders (critical: component's first fetch must be interceptable)
- [ ] Dynamic handler registration: dashboard can add/remove handlers at runtime via `postMessage`

**Edge cases:**
- Service worker registration fails (incognito mode) — fall back to `fetch` monkey-patching
- Service worker from previous session still cached — force update with versioned URL
- Component makes requests before worker is ready — queue requests, replay after worker starts
- CORS: iframe is same-origin as Vite server, so MSW works — but external API URLs need passthrough
- MSW and real service workers from user's app — namespace to avoid conflicts
- `Request` objects with `mode: 'no-cors'` — MSW cannot intercept, warn user
- `fetch` abort signals — MSW respects `AbortController`, pass through
- GraphQL requests — detect `POST` to common GraphQL endpoints, support GraphQL-aware mocking
- WebSocket connections — MSW doesn't intercept WebSockets, note as limitation
- `XMLHttpRequest` — MSW handles this, verify
- `navigator.sendBeacon` — MSW does NOT handle this, document as limitation
- Server-sent events (SSE) — MSW handles partially, test and document

### 4.2 — Request Detection & Logging

- [ ] Create request logger middleware:
  ```ts
  interface CapturedRequest {
    id: string
    method: string          // GET, POST, PUT, DELETE, PATCH
    url: string             // full URL
    path: string            // pathname only
    headers: Record<string, string>
    body: unknown           // parsed body (JSON, FormData, etc.)
    timestamp: number
    status: "pending" | "intercepted" | "passed-through" | "failed"
    response?: {
      status: number
      headers: Record<string, string>
      body: unknown
      delay: number
    }
    duration: number        // ms from request to response
  }
  ```
- [ ] Intercept ALL requests (not just mocked ones) to build a log:
  - Use MSW's `onFetch` event or `server.events.on('request:start')`
  - For unhandled requests: log them as "passed-through"
  - For handled requests: log them as "intercepted" with the fake response
- [ ] Send captured requests to dashboard via `postMessage`
- [ ] Dashboard displays request log in bottom panel:
  - Table: Method | URL | Status | Duration | Response
  - Color-coded: 2xx green, 4xx yellow, 5xx red, pending gray
  - Click to expand: see full request/response headers and body
  - Filter by status, method, URL
  - Clear button
  - "Create Scenario" button next to each unhandled request

**Edge cases:**
- Request URL contains auth tokens — mask query params with sensitive-looking names
- Request body is a `File` or `Blob` — show `[File: name, size]` instead of content
- Response body is binary (image, PDF) — show `[Binary: mime-type, size]`
- `FormData` body — serialize as key-value pairs
- Request to data: or blob: URL — skip logging
- Very high request volume (polling every 100ms) — group/collapse repeated identical requests
- Request timing: duration = 0 for intercepted requests — show "mocked" instead of "0ms"

### 4.3 — Scenario Data Model

- [ ] Define scenario types in `@statelab/shared`:
  ```ts
  interface Scenario {
    id: string
    name: string                    // "API Error on Orders"
    description: string             // "Tests error handling when /api/orders returns 500"
    componentId: string             // which component this scenario is for
    steps: ScenarioStep[]           // ordered sequence of mock configurations
    props: Record<string, unknown>  // component props for this scenario
    viewport: { width: number; height: number } | null  // optional viewport override
    tags: string[]                  // "error", "edge-case", "happy-path"
    createdAt: string               // ISO timestamp
    updatedAt: string
  }

  type ScenarioStep =
    | MockResponseStep
    | DelayStep
    | SequenceStep
    | AssertionStep   // future: Sprint 7

  interface MockResponseStep {
    type: "mock-response"
    request: {
      method: string
      url: string             // exact match or glob pattern
      urlMatch: "exact" | "glob" | "regex"
    }
    response: {
      status: number
      headers: Record<string, string>
      body: unknown           // JSON body
      delay: number           // ms to wait before responding (simulate latency)
    }
    times: number | "infinite"  // how many times to return this response
  }

  interface DelayStep {
    type: "delay"
    duration: number    // ms to wait before next step
    label: string       // "Wait for loading state to appear"
  }

  interface SequenceStep {
    type: "sequence"
    request: {
      method: string
      url: string
      urlMatch: "exact" | "glob" | "regex"
    }
    responses: Array<{
      status: number
      headers: Record<string, string>
      body: unknown
      delay: number
    }>
    // First call returns responses[0], second returns responses[1], etc.
    // After all are consumed, falls back to last response
  }
  ```

**Edge cases:**
- Scenario references a component that was renamed/deleted — show "Component not found" warning, offer to reassign
- Scenario URL pattern matches multiple real requests — warn about ambiguity
- Sequence with zero responses — validation error
- Sequence with more calls than responses — last response repeats
- `times: 0` — validation error
- Response body is invalid JSON — allow raw string responses too
- Very large response body (1MB+) — warn about memory, allow but with caution
- Scenario name contains special characters — sanitize for filesystem
- Two scenarios with same name for same component — append number
- Scenario step order matters — drag to reorder, clear numbering

### 4.4 — Scenario Editor UI

- [ ] Right panel transforms into scenario editor when creating/editing a scenario:
  ```
  ┌─────────────────────────────┐
  │ Scenario: API Error         │
  │ Description: [input]        │
  │ Tags: [error] [edge-case]   │
  ├─────────────────────────────┤
  │ Component Props             │
  │  variant: [primary ▼]       │
  │  showHeader: [✓]            │
  ├─────────────────────────────┤
  │ Mock Responses              │
  │                             │
  │ ① GET /api/orders           │
  │   Status: [500 ▼]           │
  │   Delay: [0ms]              │
  │   Body: { "error": "..." }  │
  │   Times: [1]                │
  │                             │
  │ ② GET /api/orders (retry)   │
  │   Status: [200 ▼]           │
  │   Delay: [300ms]            │
  │   Body: [{ orders... }]     │
  │   Times: [infinite]         │
  │                             │
  │ [+ Add Mock Response]       │
  ├─────────────────────────────┤
  │ Viewport: [Mobile 320px ▼]  │
  ├─────────────────────────────┤
  │ [▶ Run Scenario] [Save]     │
  └─────────────────────────────┘
  ```
- [ ] "Quick Scenario" buttons from detected requests:
  - User sees a `GET /api/orders` in the request log
  - Clicks "Create Scenario" on that row
  - Scenario editor pre-fills with the URL and method
  - Pre-built presets: "Success (200)", "Empty (200 + [])", "Server Error (500)", "Not Found (404)", "Unauthorized (401)", "Slow (200 + 3s delay)"
- [ ] Response body editor:
  - JSON editor with syntax highlighting (Monaco, lazy-loaded)
  - "Use sample response" — if we captured a real response, pre-fill it
  - Template variables: `{{randomId}}`, `{{timestamp}}`, `{{index}}`
  - Validate JSON on blur, show error inline
- [ ] Common HTTP status presets:
  - 200 OK, 201 Created, 204 No Content
  - 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 422 Unprocessable Entity, 429 Too Many Requests
  - 500 Internal Server Error, 502 Bad Gateway, 503 Service Unavailable
- [ ] Sequence builder:
  - Visual timeline showing call 1 → response A, call 2 → response B
  - Drag to reorder responses
  - "Add response to sequence" button

**Edge cases:**
- User edits scenario while it's running — show warning, offer to restart
- User deletes a step that's currently executing — stop execution, show confirmation
- Response body is not valid JSON — allow, treat as raw string response with `Content-Type: text/plain`
- URL pattern with path params: `/api/users/:id` — support Express-style patterns
- URL contains query parameters — allow matching with or without query string
- Headers contain sensitive values — don't persist auth headers by default
- User pastes massive JSON body — warn if > 100KB, still allow
- Empty scenario (no steps) — disable "Run" button, show "Add at least one mock response"

### 4.5 — Scenario Execution Engine

- [ ] Create `ScenarioRunner` in `@statelab/runtime`:
  ```ts
  class ScenarioRunner {
    private activeHandlers: Map<string, RequestHandler>
    private callCounts: Map<string, number>
    
    async run(scenario: Scenario): Promise<ScenarioRunResult> {
      // 1. Set component props
      // 2. Register MSW handlers based on scenario steps
      // 3. Reload/remount the component
      // 4. Track request matches and responses
      // 5. Report results to dashboard
    }
    
    stop(): void {
      // Remove all handlers, reset state
    }
  }
  ```
- [ ] Execution flow:
  1. Clear existing MSW handlers
  2. For each `MockResponseStep`: register MSW `http.get()` / `http.post()` handler
  3. For each `SequenceStep`: register handler that tracks call count and rotates responses
  4. Apply component props from scenario
  5. Remount the component (destroy + create iframe content)
  6. Component makes its API calls → MSW intercepts → returns configured responses
  7. Dashboard shows live execution status
- [ ] Execution status indicators:
  ```
  Step 1: GET /api/orders → 500 ✓ (matched, responded)
  Step 2: GET /api/orders → 200 ⏳ (waiting for retry)
  ```
- [ ] Response delay simulation:
  - `delay: 0` — respond immediately
  - `delay: 1000` — wait 1 second before responding
  - `delay: "random:500-2000"` — random delay in range (simulates real network)

**Edge cases:**
- Component makes unexpected requests (analytics, logging) — pass through unmatched requests
- Component makes the same request but from different code paths — sequence handles this
- Scenario step never fires (component doesn't make expected request) — show "waiting" status, timeout after 30s
- Two scenarios registered for same URL — last wins, warn user
- Component retries with exponential backoff — sequence handles multiple calls naturally
- Request URL has dynamic segments (IDs) — URL pattern matching (glob/regex) handles this
- Component sends request body that doesn't match — URL match only by default, optional body matching
- Running scenario then switching component — stop previous scenario first
- Network timeout simulation — use very large delay + AbortController timeout
- Infinite loop: component retries forever on error — sequence `times: "infinite"` prevents this from exhausting responses
- Browser back/forward — iframe URL doesn't change, no navigation issues

### 4.6 — Request URL Pattern Matching

- [ ] Support three matching modes:
  - **Exact**: `/api/orders` matches only `/api/orders`
  - **Glob**: `/api/orders/*` matches `/api/orders/123`, `/api/orders/abc`
  - **Regex**: `^/api/orders/\\d+$` matches only numeric IDs
- [ ] URL normalization:
  - Strip trailing slash before matching
  - Strip query string for path matching (optional: query param matching)
  - Handle relative vs absolute URLs
  - Handle URLs with base path prefix
- [ ] Visual match tester in UI: type a URL, see which patterns match

**Edge cases:**
- URL with encoded characters: `/api/orders/hello%20world` — decode before matching
- URL with hash: `/api/orders#section` — strip hash before matching
- Regex with capture groups — capture groups available in response template variables
- Invalid regex — validate on input, show error
- Glob `**` (any depth) vs `*` (single segment) — support both, explain difference
- Base URL differs between dev and prod — allow relative paths or configurable base
- Origin-only matching: different API origins (CORS) — match on full URL including origin

### 4.7 — Predefined Scenario Templates

- [ ] Built-in templates accessible from "New Scenario" dropdown:
  ```
  📋 Templates
    ✅ Happy Path — 200 with sample data
    ⏳ Loading State — 200 with 3-second delay
    📭 Empty State — 200 with empty array/null
    🔴 Server Error — 500 with error message
    🔒 Unauthorized — 401 with redirect hint
    🚫 Forbidden — 403 with permission error
    🔍 Not Found — 404 for missing resource
    ⚡ Rate Limited — 429 with Retry-After header
    🐌 Slow Connection — 200 with 5-second delay
    📶 Timeout — No response (connection timeout)
    🔄 Retry Success — 500 first, then 200 on retry
    📄 Paginated — 200 with pagination headers
  ```
- [ ] Each template pre-fills:
  - Scenario name
  - Response status
  - Response headers (including appropriate ones like `Retry-After`)
  - Response body template
  - Suggested delay
- [ ] Templates adapt to the detected request:
  - If request returns an array, "Empty State" uses `[]`
  - If request returns an object, "Empty State" uses `null`

**Edge cases:**
- User modifies a template and saves — saved as custom scenario, template unchanged
- Template body has placeholder variables — resolve at save time or leave as template markers
- Template doesn't match API (e.g., GraphQL) — provide GraphQL-specific templates too

---

## Definition of Done

- [ ] MSW intercepts `fetch` calls from component inside iframe
- [ ] Request log shows all component HTTP requests with status, timing, body
- [ ] Developer can create a scenario with one or more mock responses
- [ ] Running a scenario: component receives fake responses and renders accordingly
- [ ] Sequence scenarios work: first call returns 500, retry returns 200
- [ ] Response delay works: component shows loading state during delay
- [ ] URL pattern matching works for exact, glob, and regex modes
- [ ] Scenario templates create valid pre-filled scenarios
- [ ] "Quick Scenario" from request log works
- [ ] Scenario editor validates inputs (JSON body, URL pattern, status code)
- [ ] Stopping a scenario removes all mock handlers
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                          |
| --------------------------------------------- | --------------------------------------------------- |
| MSW service worker caching issues             | Force worker update on each dev server start        |
| Some fetch APIs bypass MSW (WebSocket, SSE)   | Document limitations clearly                        |
| Complex sequence logic is hard to get right    | Extensive unit tests for ScenarioRunner             |
| URL pattern matching false positives           | Visual match tester, conservative defaults          |
| Scenario editor becomes too complex            | Start simple, add advanced features incrementally   |
