# Sprint 0 — Project Setup & Tooling Foundation

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 0                              |
| Duration        | 1 week                         |
| Goal            | Repo, tooling, CI, and monorepo structure ready for feature work |
| Status          | [ ] Not Started                |
| Depends On      | Nothing                        |
| Blocks          | Sprint 1, Sprint 2             |

---

## Objective

Set up the entire project skeleton so that every future sprint starts from a working build, lint, test, and publish pipeline. No features ship here — this is pure infrastructure.

---

## Tech Stack Decisions Locked In This Sprint

| Layer               | Choice         | Why                                                    |
| ------------------- | -------------- | ------------------------------------------------------ |
| Language            | TypeScript 5.x | Type safety across CLI, dashboard, and runtime         |
| Monorepo Manager    | pnpm workspaces + Turborepo | Fast installs, parallel builds, shared deps |
| Linter              | ESLint 9 (flat config) | Consistent code style                         |
| Formatter           | Prettier 3     | No style arguments                                     |
| Test Runner         | Vitest         | Fast, native ESM, same config surface as Vite          |
| Git Hooks           | Husky + lint-staged | Pre-commit quality gate                           |
| CI                  | GitHub Actions  | Standard for open-source, free for public repos       |
| Package Registry    | npm (public)   | Target `npx statelab dev` from day one                |
| Changelog           | changesets     | Per-package versioning for monorepo                    |
| Node Version        | >=18.17.0      | Baseline for native fetch, ESM, and Vite 5             |
| License             | MIT            | Standard open-source permissive license                |

---

## Tasks

### 0.1 — Initialize Repository

- [ ] Create GitHub repo `statelab/statelab` (public)
- [ ] Add `.gitignore` (Node, IDE files, `.env`, `dist/`, `.turbo/`)
- [ ] Add `LICENSE` (MIT)
- [ ] Add root `package.json` with `"private": true`, pnpm workspace config
- [ ] Add `pnpm-workspace.yaml` pointing to `packages/*`
- [ ] Add `.npmrc` with `shamefully-hoist=false`, `strict-peer-dependencies=true`
- [ ] Add `.nvmrc` or `.node-version` with `18.17.0`
- [ ] Add root `turbo.json` with `build`, `test`, `lint`, `typecheck` pipelines

**Edge cases:**
- Windows CRLF vs Unix LF — add `.gitattributes` with `* text=auto eol=lf`
- pnpm version mismatch — pin via `packageManager` field in root `package.json`
- Node version drift — add `engines` field to root `package.json`

### 0.2 — Create Package Stubs

Create empty but buildable packages:

```
packages/
  cli/            # The `statelab` CLI binary
    package.json  # name: "@statelab/cli", bin: { statelab: "./dist/index.js" }
    src/
      index.ts    # console.log("statelab cli placeholder")
    tsconfig.json

  dashboard/      # React dashboard UI
    package.json  # name: "@statelab/dashboard"
    src/
      index.ts
    tsconfig.json

  runtime/        # iframe runtime, MSW setup, scenario execution
    package.json  # name: "@statelab/runtime"
    src/
      index.ts
    tsconfig.json

  shared/         # Shared types, constants, utilities
    package.json  # name: "@statelab/shared"
    src/
      index.ts
    tsconfig.json
```

- [ ] Each package has its own `tsconfig.json` extending a root `tsconfig.base.json`
- [ ] Each package has a `build` script that outputs to `dist/`
- [ ] Each package has a minimal `vitest.config.ts`
- [ ] `@statelab/shared` is a dependency of all other packages

**Edge cases:**
- Circular dependencies between packages — enforce with `eslint-plugin-import` `no-cycle` rule
- TypeScript project references — set up `composite: true` and `references` array
- Package resolution — use `"exports"` field in each `package.json` for proper ESM resolution

### 0.3 — Configure TypeScript

- [ ] Root `tsconfig.base.json`:
  - `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "bundler"`
  - `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`
  - `declaration: true`, `declarationMap: true`, `sourceMap: true`
  - `skipLibCheck: true`
- [ ] Per-package `tsconfig.json` extends base, sets `rootDir`, `outDir`, `include`
- [ ] Add `typecheck` script to each package: `tsc --noEmit`
- [ ] Verify `pnpm turbo typecheck` passes from root

**Edge cases:**
- Path aliases (`@statelab/shared` imports) — use TypeScript `paths` + bundler resolution, NOT `@` aliases that conflict with scoped packages
- `.d.ts` generation — ensure `declaration: true` works across package boundaries

### 0.4 — Configure Linting & Formatting

- [ ] Root `eslint.config.js` (flat config):
  - `@typescript-eslint/recommended-type-checked`
  - `eslint-plugin-react-hooks` (for dashboard package)
  - `eslint-plugin-import` with `no-cycle`, `order`
  - Ignore `dist/`, `node_modules/`, `.turbo/`
- [ ] Root `.prettierrc`: `semi: false`, `singleQuote: true`, `trailingComma: "all"`, `printWidth: 100`
- [ ] Root `.prettierignore`: `dist/`, `pnpm-lock.yaml`
- [ ] Add `lint` and `format:check` scripts to root
- [ ] Verify `pnpm turbo lint` passes

### 0.5 — Configure Testing

- [ ] Root `vitest.workspace.ts` pointing to each package
- [ ] Each package gets a `vitest.config.ts` with `globals: true` and package-specific setup
- [ ] Add a single placeholder test per package (e.g., `src/__tests__/placeholder.test.ts`)
- [ ] Verify `pnpm turbo test` runs all packages and passes
- [ ] Add coverage config: `c8` provider, output to `coverage/`, 0% threshold initially

### 0.6 — Configure Git Hooks

- [ ] Install `husky` and `lint-staged`
- [ ] `pre-commit` hook: `lint-staged`
- [ ] `lint-staged` config: `*.{ts,tsx}` → `eslint --fix`, `prettier --write`
- [ ] Verify: make a file with a lint error, attempt commit, confirm it is blocked

**Edge cases:**
- Husky not running on Windows — verify with Git Bash
- Husky not running in CI — add `HUSKY=0` env var to CI steps

### 0.7 — Configure CI (GitHub Actions)

- [ ] `.github/workflows/ci.yml`:
  - Trigger on push to `main`, pull requests
  - Matrix: Node 18, 20, 22 on ubuntu-latest
  - Steps: checkout, pnpm install, turbo build, turbo lint, turbo typecheck, turbo test
  - Cache pnpm store and turbo cache
- [ ] `.github/workflows/release.yml` (stub, runs on tag push):
  - Placeholder for future `changesets publish`
- [ ] Add branch protection rules to `main`: require CI pass, require review

**Edge cases:**
- pnpm corepack — CI must run `corepack enable` before `pnpm install`
- Turborepo remote cache — skip for now, add when builds get slow
- Flaky tests in CI — add `retry: 2` to Vitest config for CI environment

### 0.8 — Configure Changesets

- [ ] Initialize changesets: `pnpm changeset init`
- [ ] Configure `.changeset/config.json`: `access: "public"`, `baseBranch: "main"`
- [ ] Add `release` script to root package.json
- [ ] Document the release process in `CONTRIBUTING.md`

### 0.9 — Documentation Stubs

- [ ] `README.md` — project name, one-paragraph description, "under development" badge, contributing link
- [ ] `CONTRIBUTING.md` — clone, install, build, test, PR process, changeset process
- [ ] `CODE_OF_CONDUCT.md` — Contributor Covenant
- [ ] `ARCHITECTURE.md` — package diagram, data flow placeholder (to be filled in Sprint 1)

---

## Definition of Done

- [ ] `pnpm install` completes without warnings on a fresh clone
- [ ] `pnpm turbo build` builds all four packages
- [ ] `pnpm turbo lint` passes with zero errors
- [ ] `pnpm turbo typecheck` passes
- [ ] `pnpm turbo test` runs placeholder tests and passes
- [ ] CI pipeline runs on a PR and passes (green check)
- [ ] A commit with a lint error is blocked by the pre-commit hook
- [ ] `README.md`, `CONTRIBUTING.md`, `ARCHITECTURE.md` exist
- [ ] Another developer can clone, run `pnpm install && pnpm turbo build`, and succeed

---

## Risks

| Risk                                  | Mitigation                                      |
| ------------------------------------- | ----------------------------------------------- |
| pnpm workspace resolution bugs        | Pin pnpm version via `packageManager` field     |
| TypeScript project references are fragile | Test cross-package imports in CI            |
| Turborepo cache invalidation issues   | Delete `.turbo/` in CI, rely on pnpm store cache |
| Husky not running on some setups      | Document manual hook install in CONTRIBUTING.md |
