/**
 * @statelab/cli — Config loader
 *
 * Loads and validates user config files (statelab.config.ts, .statelabrc.ts, etc.)
 */

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { type StatelabConfig, DEFAULTS, configSchema } from '@statelab/shared'
import { bundleRequire } from 'bundle-require'


const CONFIG_PRIORITY = [
  'statelab.config.ts',
  '.statelabrc.ts',
  'statelab.config.js',
  '.statelabrc.js',
]

export interface LoadResult {
  path: string
  config: Partial<StatelabConfig>
}

/**
 * Load the user's StateLab config file.
 * Searches in priority order, deep merges with defaults.
 */
export async function loadConfig(
  explicitPath?: string,
): Promise<StatelabConfig | null> {
  const cwd = process.cwd()

  // If an explicit path was given, try that
  if (explicitPath) {
    const absPath = resolve(cwd, explicitPath)
    if (existsSync(absPath)) {
      const result = await loadSingleConfig(absPath)
      if (result) {
        console.log(`  Config: ${result.path}`)
        return { ...DEFAULTS, ...result.config }
      }
    }
    // If specific path given but doesn't exist, that's fine — no config
    return null
  }

  // Search priority list
  for (const filename of CONFIG_PRIORITY) {
    const absPath = resolve(cwd, filename)
    if (existsSync(absPath)) {
      const result = await loadSingleConfig(absPath)
      if (result) {
        console.log(`  Config: ${result.path}`)
        return { ...DEFAULTS, ...result.config }
      }
    }
  }

  return null
}

async function loadSingleConfig(
  filePath: string,
): Promise<LoadResult | null> {
  try {
    const result = await bundleRequire({
      filepath: filePath,
    })

    const mod = result.mod as Record<string, unknown>
    const rawConfig: unknown = mod.default ?? mod.config ?? {}

    if (!rawConfig || typeof rawConfig !== 'object') {
      console.warn(
        `  Warning: Config file must use 'export default'. Using defaults.`,
      )
      return null
    }

    // Validate with zod
    const parsed = configSchema.safeParse(rawConfig)
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map(
          (i: { path: (string | number)[]; message: string }) =>
            `    - ${i.path.join('.')}: ${i.message}`,
        )
        .join('\n')
      console.error(`  Invalid config:\n${issues}`)
      process.exit(1)
    }

    return {
      path: filePath,
      config: parsed.data as unknown as Partial<StatelabConfig>,
    }
  } catch (err) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code: string }).code === 'MODULE_NOT_FOUND'
    ) {
      return null
    }
    console.error(
      `  Error loading config ${filePath}:`,
      (err as Error).message,
    )
    process.exit(1)
  }
}
