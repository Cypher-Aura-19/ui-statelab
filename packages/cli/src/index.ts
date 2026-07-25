#!/usr/bin/env node

/**
 * @statelab/cli
 *
 * StateLab CLI entry point — `statelab dev` starts the dev server.
 */

import { VERSION, DEFAULTS } from '@statelab/shared'
import { cac } from 'cac'


import { loadConfig } from './config.js'
import { startDevServer } from './dev-server.js'

const cli = cac('statelab')

cli
  .command('dev', 'Start the StateLab dev server')
  .option('--port <number>', 'Port for dev server', {
    default: String(DEFAULTS.port),
  })
  .option('--host <string>', 'Host for dev server', {
    default: 'localhost',
  })
  .option('--open', 'Open browser automatically', {
    default: true,
  })
  .option('--no-open', 'Do not open browser')
  .option('--config <path>', 'Path to config file', {
    default: 'statelab.config.ts',
  })
  .action(async (options: Record<string, unknown>) => {
    const port = Number(options.port) || DEFAULTS.port
    const host = typeof options.host === 'string' ? options.host : 'localhost'
    const shouldOpen = options.open !== false
    const configPath =
      typeof options.config === 'string'
        ? options.config
        : 'statelab.config.ts'

    console.log(`\n  StateLab v${VERSION} — starting dev server...\n`)

    try {
      const userConfig = await loadConfig(configPath)
      const resolvedPort = userConfig?.port ?? port

      await startDevServer({
        port: resolvedPort,
        host,
        open: shouldOpen,
        config: userConfig,
      })
    } catch (err) {
      console.error('Failed to start:', (err as Error).message)
      process.exit(1)
    }
  })

cli.version(VERSION)
cli.help()

const parsed = cli.parse()

// No command given and not asking for help/version — show help
if (
  parsed.args.length === 0 &&
  (cli.options as Record<string, unknown>).help !== true &&
  (cli.options as Record<string, unknown>).version !== true
) {
  cli.outputHelp()
}
