/**
 * @statelab/shared
 *
 * Shared types, constants, and utilities for StateLab.
 */

import { z } from 'zod'

// ── Zod Schema ────────────────────────────────────────────────────────

const viewportSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})

export const configSchema = z.object({
  include: z.array(z.string()).optional(),
  exclude: z.array(z.string()).optional(),
  port: z.number().int().min(1).max(65535).optional(),
  scenarioDir: z.string().optional(),
  screenshotDir: z.string().optional(),
  viewports: z.record(viewportSchema).optional(),
  vite: z.record(z.unknown()).optional(),
})

// ── Types ──────────────────────────────────────────────────────────────

export interface StatelabConfig {
  /** Glob patterns to find component files */
  include: string[]
  /** Glob patterns to exclude */
  exclude: string[]
  /** Port for dev server */
  port: number
  /** Directory for scenario files */
  scenarioDir: string
  /** Directory for screenshots */
  screenshotDir: string
  /** Viewport presets */
  viewports: Record<string, { width: number; height: number }>
  /** Custom Vite config overrides */
  vite: Record<string, unknown>
}

// ── Defaults ────────────────────────────────────────────────────────────

export const DEFAULTS: StatelabConfig = {
  include: ['src/**/*.{tsx,jsx}'],
  exclude: ['**/*.test.*', '**/*.spec.*', '**/node_modules/**'],
  port: 5173,
  scenarioDir: 'statelab',
  screenshotDir: 'statelab/screenshots',
  viewports: {
    mobile: { width: 320, height: 568 },
    tablet: { width: 768, height: 1024 },
    desktop: { width: 1440, height: 900 },
  },
  vite: {},
}

// ── Helpers ──────────────────────────────────────────────────────────────

export function defineConfig(
  config: Partial<StatelabConfig>,
): StatelabConfig {
  return { ...DEFAULTS, ...config }
}

export const VERSION = '0.1.0'
