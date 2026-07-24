# Sprint 10 — Edge Case Data Generator

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 10                             |
| Duration        | 1.5 weeks                     |
| Goal            | StateLab automatically generates edge-case data values for component props and API responses, making it easy to test how components handle extreme, missing, or malformed data |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 3 (Props Editor), Sprint 4 (API Scenarios) |
| Blocks          | Sprint 11                      |

---

## Objective

Developers often forget to test edge cases: empty strings, null values, extremely long text, negative numbers, missing fields, and special characters. This sprint builds a data generator that can produce edge-case values for any prop or API response shape. With one click, a developer can transform a "success" scenario into an "edge case" scenario that tests their component's resilience.

The generator analyzes the component's prop types and API response schema (inferred from real responses or TypeScript types) and offers tailored edge cases for each field.

---

## Tech Stack Used This Sprint

| Layer                  | Choice                    | Why                                                  |
| ---------------------- | ------------------------- | ---------------------------------------------------- |
| Data Generation        | Custom + `faker`          | Fake data library for realistic but fake values      |
| Type Analysis          | TypeScript Compiler API (reuse Sprint 3) | Reuse prop type extraction for response types |
| Mutation Engine        | Custom                    | Apply controlled mutations to existing data          |
| Schema Inference       | From captured responses   | Learn API response shape from real traffic           |
| JSON Schema Conversion | `typescript-json-schema` or custom | Bridge TS types to JSON Schema for generation |

---

## Tasks

### 10.1 — Edge Case Library

- [ ] Define the core edge case catalog in `@statelab/shared`:
  ```ts
  interface EdgeCaseDefinition {
    id: string
    name: string                        // "Null Value"
    description: string                 // "Sets the field to null to test null handling"
    category: "null" | "boundary" | "type-mismatch" | "extreme" | "missing" | "special"
    applicableTypes: string[]           // ["string", "number", "array", "object", "boolean"]
    apply<T>(value: T, path?: string): T  // transforms a normal value into edge case
    severity: "low" | "medium" | "high"
  }
  ```

- [ ] Built-in edge cases by category:

  **Null/Undefined:**
  | Edge Case | Applicable To | Description |
  | --------- | ------------- | ----------- |
  | Null Value | all types | Replace with `null` |
  | Undefined Value | all types | Remove the field entirely |
  | Empty String | `string` | Set to `""` |
  | Empty Array | `array` | Set to `[]` |

  **Boundary:**
  | Edge Case | Applicable To | Description |
  | --------- | ------------- | ----------- |
  | Minimum Value | `number` | Set to `0` or `Number.MIN_SAFE_INTEGER` |
  | Maximum Value | `number` | Set to `Number.MAX_SAFE_INTEGER` |
  | Negative Value | `number` | Set to `-1` |
  | Zero Value | `number` | Set to `0` |
  | Maximum Length | `string` | 10,000 character string |
  | Single Character | `string` | Set to `"a"` |
  | Very Large Array | `array` | Array with 1,000 items |

  **Type Mismatch:**
  | Edge Case | Applicable To | Description |
  | --------- | ------------- | ----------- |
  | String in Number Field | `number` | Set to `"not-a-number"` |
  | Number in String Field | `string` | Set to `42` |
  | Boolean in String Field | `string` | Set to `true` |
  | Object in Array Field | `array` | Replace array with `{}` |
  | Array in Object Field | `object` | Replace object with `[]` |
  | NaN in Number Field | `number` | Set to `NaN` |
  | Infinity in Number Field | `number` | Set to `Infinity` |

  **Extreme Values:**
  | Edge Case | Applicable To | Description |
  | --------- | ------------- | ----------- |
  | Very Long String | `string` | 10KB of lorem ipsum text |
  | Very Long Number | `number` | A 100-digit number |
  | Very Large Decimal | `number` | `0.0000001` |
  | Unicode/Special Characters | `string` | `👋🔥ñüñö💻🚀` with emoji, RTL text |
  | HTML Injection | `string` | `<script>alert('xss')</script>` |
  | SQL Injection | `string` | `'; DROP TABLE orders; --` |
  | JSON Injection | `string` | Malformed JSON within a string |
  | Negative Array Index | `array` | Array with negative indices |
  | Deeply Nested Object | `object` | 10+ levels of nesting |

  **Missing/Partial:**
  | Edge Case | Applicable To | Description |
  | --------- | ------------- | ----------- |
  | Missing Required Field | `object` | Remove a required-looking field |
  | Extra Unknown Field | `object` | Add an unexpected field name |
  | Partial Object | `object` | Only include half the fields |
  | Missing Nested Field | `object` | Remove a nested sub-field |
  | Extra Nested Field | `object` | Add unexpected nested data |
  | Optional Field Omitted | all types | Skip an optional field |

  **Special Formats:**
  | Edge Case | Applicable To | Description |
  | --------- | ------------- | ----------- |
  | Future Date | `string` (date-like) | Year 2099 date |
  | Past Date | `string` (date-like) | Year 1900 date |
  | Invalid Date | `string` (date-like) | `"not-a-date"` or `"2024-13-01"` |
  | Invalid Email | `string` (email-like) | `"not-an-email"` |
  | Invalid URL | `string` (url-like) | `"not-a-url"` |
  | Malformed JSON | `string` (JSON-like) | `"{badly: formed"` |
  | Base64 Image | `string` (image url-like) | Invalid base64 string |

- [ ] Each edge case can be applied to any prop or API response field
- [ ] Each edge case includes a description of what the developer should verify when using it

**Edge cases for the edge case generator itself:**
- Field is marked as `required` in TypeScript but edge case removes it — that's the point; note it in the description
- Field has validation (min/max, pattern) — edge cases should deliberately violate these
- Field is of type `unknown` or `any` — show all possible edge cases
- Field is a union of multiple types — edge cases for each constituent type
- Recursive type (tree, nested comments) — limit depth when applying edge cases, detect cycles

### 10.2 — Prop Edge Case Generation

- [ ] "Edge Cases" section in the Props panel:
  ```
  ┌──────────────────────────────┐
  │ 🧪 Edge Cases           [⚡ Auto-Fill] │
  ├──────────────────────────────┤
  │                              │
  │ String props:                │
  │  [ ] title → Empty String    │
  │  [✓] title → Very Long      │
  │  [ ] title → HTML Injection │
  │  [ ] title → Unicode        │
  │                              │
  │ Number props:                │
  │  [ ] price  → 0              │
  │  [ ] price  → Negative (-1)  │
  │  [ ] price  → Very Large     │
  │  [ ] price  → NaN            │
  │                              │
  │ Array props:                 │
  │  [ ] items → Empty Array     │
  │  [✓] items → 1000 items    │
  │                              │
  │ [Apply Selected] [Reset]    │
  └──────────────────────────────┘
  ```
- [ ] "⚡ Auto-Fill" button — applies ALL edge cases one at a time across multiple renders:
  1. Take current props
  2. For each edge case, apply it, render component, capture screenshot
  3. Run a11y check on each edge case render
  4. Report problems: "Title with HTML caused XSS warning" or "Items with 1000 items froze for 2 seconds"
  5. Generate a summary report

- [ ] Per-prop edge case menu: right-click a prop in the editor → "Apply Edge Cases" → submenu
- [ ] When edge case is applied, prop value is changed, component re-renders, and result is highlighted
- [ ] "Revert" button next to each applied edge case to restore original value

**Edge cases:**
- Component doesn't have any editable props — show "No props to apply edge cases to"
- Prop value is complex (nested object) — show edge cases for each nested field
- Applying NaN to a number input — the input field may show empty; that's the test
- Applying null to a required prop — component should handle it; if it crashes, that's a finding
- Auto-fill takes too long (> 30 seconds) — show progress, allow cancel mid-way
- Edge case causes infinite render — detect and kill, mark as "Crashed — infinite render loop"

### 10.3 — API Response Edge Case Generation

- [ ] For any captured API response, generate edge case variants:
  ```ts
  // Original response
  { "orders": [{ "id": 1, "name": "Widget", "price": 29.99 }] }

  // Generated edge case variants
  [
    { "orders": null },                                    // Null root
    { "orders": [] },                                      // Empty array
    { "orders": [{ "id": null, "name": null, "price": null }] },  // Null fields
    { "orders": [{ "id": 1, "name": "A".repeat(10000), "price": 29.99 }] },  // Very long name
    { "orders": [{ "id": 1, "name": "<script>...</script>", "price": 29.99 }] },  // HTML injection
    { "orders": [{ "id": 1, "name": "Widget", "price": -100 }] },  // Negative price
    { "orders": [{ "id": 1, "name": "Widget", "price": 0.0000001 }] },  // Very small price
    { "orders": [{ "id": 1, "name": "Widget", "price": NaN }] },  // Invalid price
    { },                                                      // Missing field
    { "orders": [{ "id": 1 }] },                              // Missing optional fields
    { "orders": [{ "id": 1, "name": "Widget", "price": 29.99, "_unexpected": true }] },  // Extra field
  ]
  ```

- [ ] "Generate Edge Cases" button in scenario editor — creates a new scenario for each variant:
  ```
  Generated Edge Case Scenarios (12):
    [✓] Orders: Null Response
    [✓] Orders: Empty Array
    [ ] Orders: Null Fields
    [ ] Orders: Very Long Name
    [ ] Orders: HTML Injection
    [ ] ... (7 more)
  
  [Run All] [Save Selected] [Reject All]
  ```
- [ ] Each generated edge case scenario:
  - Inherits from the original scenario's setup (same URL, method, delay)
  - Modifies the response body to the edge case variant
  - Has name prefixed with "🧪 "
  - Is tagged with "edge-case"

- [ ] Schema inference from captured responses (no TypeScript types? No problem):
  - Use the real API response body to infer the shape
  - Walk the response object recursively
  - Infer field types from actual values
  - Mark required/optional heuristically (always-present fields = required)
  - Store inferred schema alongside scenario for future edge case generation

- [ ] "Fuzz mode" — generate 50+ random edge case combinations:
  - Randomly apply 2-3 edge cases simultaneously
  - Run component with each combination
  - Report which combinations cause crashes or console errors
  - Warning: "Fuzz mode may generate many scenarios. Continue? (Est. 2 minutes)"

**Edge cases:**
- API response is binary (image, PDF) — cannot generate meaningful edge cases; show "Binary response — edge cases not available"
- API response is very large (1MB+) — sample structure, only generate edges for structure, not content
- API response is deeply nested (10+ levels) — generate edge cases for top 3 levels, collapse rest
- Response contains `id` fields — preserve unique IDs, don't mutate them to `null` (would break component keys)
- Response field name suggests sensitive data (password, token, secret) — consider not logging visible values
- Fuzz mode creates too many scenarios (50+) — cap at 10, group related mutations
- API has pagination — generate edge cases for pagination fields: negative page number, invalid cursor, etc.

### 10.4 — "What If" Generator

- [ ] "What If" mode — natural language or template-driven edge case creation:
  ```
  ┌──────────────────────────────────┐
  │ What If...                       │
  │                                  │
  │ [the API returns nothing    ▼]  │
  │ [the user's name is empty   ▼]  │
  │ [the price is negative      ▼]  │
  │ [the list has 10,000 items  ▼]  │
  │ [Custom...                     ] │
  │                                  │
  │ [Generate Scenario]              │
  └──────────────────────────────────┘
  ```
- [ ] Pre-built "What If" prompts:
  - "the API returns an empty object"
  - "the API returns null"
  - "the list has 10,000 items"
  - "all fields are empty strings"
  - "the response takes 30 seconds"
  - "the response never comes (timeout)"
  - "the image URL is broken"
  - "the date is in the year 1900"
  - "the price is negative"
  - "the user's email is invalid"
  - "the name contains HTML/script tags"
  - "the name is 10,000 characters long"
  - "the number field contains 'N/A'"
  - "the array is empty"
  - "the object is missing the ID field"
  - "two users have the same ID"
  - "the status code is 418 (I'm a Teapot)"

- [ ] Custom "What If" — free text input that maps to an edge case:
  - "return an empty array" → empty array edge case
  - "make the name really long" → max length edge case
  - "send back a 429 status" → rate limit edge case (ties into Sprint 4)
  - Uses keyword matching + simple NLP to map intent → edge case

**Edge cases:**
- "What If" phrase doesn't match any known edge case — show "Sorry, I don't understand. Try one of the suggestions above."
- Custom input is ambiguous ("make it fail") — show clarification: "What kind of failure? [Network Error] [Server Error] [Bad Data]"
- "What If" generates a scenario that already exists — offer to open existing scenario instead of creating duplicate

### 10.5 — Edge Case Scenario Runner

- [ ] "Run All" for edge case scenarios:
  ```ts
  interface EdgeCaseRunResult {
    scenarioName: string
    passed: boolean           // did the component render without crash?
    consoleErrors: string[]   // errors logged during render
    a11yViolations: number    // new a11y violations introduced
    visualChanges: boolean    // did the component look broken?
    duration: number          // render time
    screenshot: string        // path to captured screenshot
  }
  ```

- [ ] Results summary dashboard:
  ```
  ┌──────────────────────────────────────────────────┐
  │ 🧪 Edge Case Results — OrdersPage (12 scenarios) │
  ├──────────────────────────────────────────────────┤
  │                                                  │
  │ ✅ Passed (8)                                    │
  │   ✓ Null Response     — No errors, renders empty │
  │   ✓ Empty Array       — Shows "No orders" state  │
  │   ✓ Very Long Name    — Truncated with ellipsis  │
  │   ✓ HTML Injection    — Escaped, shown as text   │
  │                                                  │
  │ ⚠️ Console Warnings (2)                          │
  │   ⚠ Missing Price     — Console warning:        │
  │     "Missing price, defaulting to $0.00"         │
  │   ⚠ NaN Price         — Console error:          │
  │     "Invalid price format"                       │
  │                                                  │
  │ ❌ Failed (2)                                     │
  │   ✗ Null Fields       — Component crashed        │
  │     TypeError: Cannot read property 'toFixed'    │
  │     of null                                      │
  │   ✗ 10,000 Items      — Page unresponsive for   │
  │     8 seconds                                    │
  │                                                  │
  │ [Open All Scenarios] [Save Report] [Re-run All]  │
  └──────────────────────────────────────────────────┘
  ```
- [ ] Each result is clickable → opens the scenario in the editor, showing the specific state
- [ ] "Save Report" → exports as Markdown/JSON for sharing

**Edge cases:**
- All edge cases pass — show "Component handles all tested edge cases! 🎉 — but there may be more to discover"
- All edge cases fail — don't overwhelm the developer; show "Your component has difficulty handling edge cases. Let's look at the most critical ones first."
- Edge case causes browser tab to freeze — detect via heartbeat, kill iframe, report as crash
- Edge case passes now but fails after component update — re-run against new version
- Results from different viewports/themes — show breakdown: "Passes in desktop but fails in mobile"

### 10.6 — Faker Integration for Realistic Edge Data

- [ ] Integrate `@faker-js/faker` for generating realistic-but-edge data:
  ```ts
  // Instead of "test" for a name, use faker to generate near-boundary names
  faker.person.fullName()  // realistic name
  faker.string.alphanumeric(255)  // extremely long but realistic-looking
  faker.string.special(100)  // special characters
  ```

- [ ] "Realistic Edge Data" toggle — when on, edge cases use faker-generated values at boundaries:
  - Instead of empty string: string that is just whitespace
  - Instead of `"test"`: a realistic name that's 255 characters
  - Instead of `0`: a small decimal like `0.001`
  - Instead of `999999`: a realistic-looking large number within domain context
  - Instead of `<script>alert('xss')</script>`: realistic HTML-like input that could break rendering
- [ ] Domain-aware faker:
  - `price` field → faker.commerce.price
  - `email` field → faker.internet.email
  - `name` field → faker.person.fullName
  - `description` field → faker.lorem.paragraph
  - `date` field → faker.date
  - Detect field names from prop names and API response keys

**Edge cases:**
- Field name doesn't match any faker domain — fall back to generic faker, or boundary value
- Faker locale — respect user's locale from config or system (default: `en`)
- Deterministic faker — allow seed for reproducible edge case generation: `faker.seed(42)`
- Faker generates a value that accidentally passes validation (a "test" name that's exactly 3 chars) — still valid as an edge case

---

## Definition of Done

- [ ] Prop panel shows Edge Cases section with checkboxes for each applicable mutation
- [ ] Selecting and applying an edge case changes the prop and re-renders the component
- [ ] "Auto-Fill" applies all edge cases sequentially and reports results
- [ ] API response edge cases can be generated from any captured response
- [ ] Schema inference works from real API response data (no TypeScript needed)
- [ ] Edge case scenarios are created with correct naming and tags
- [ ] "What If" mode generates scenarios from natural-language prompts
- [ ] Edge Case Runner shows pass/fail/warning results with screenshots
- [ ] Faker integration produces realistic edge data
- [ ] Edge case results report can be exported as Markdown/JSON
- [ ] All applicable edge cases handle deeply nested objects (up to 4 levels)
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                        |
| --------------------------------------------- | ------------------------------------------------- |
| Too many edge cases overwhelm developer       | Group by category, recommend starting with "high severity" only |
| Faker generation is non-deterministic         | Support seed parameter for reproducibility        |
| Edge cases that crash the browser             | Sandbox in iframe, kill if unresponsive           |
| Schema inference is inaccurate                | Let user edit inferred schema manually            |
| "What If" natural language parsing is fragile | Use template-driven approach as primary, free-text as fallback |
| Component with no props or API calls          | Show "No edge cases to generate — add props or API responses" |