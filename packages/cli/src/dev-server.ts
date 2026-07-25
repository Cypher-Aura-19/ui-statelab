/**
 * @statelab/cli — Dev server
 *
 * Starts a Vite dev server programmatically for the StateLab dashboard.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { StatelabConfig } from '@statelab/shared'
import detect from 'detect-port'
import openBrowser from 'open'
import {
  createServer,
  type InlineConfig,
  type PluginOption,
} from 'vite'


const __dirname = dirname(fileURLToPath(import.meta.url))

export interface DevServerOptions {
  port: number
  host: string
  open: boolean
  config?: Partial<StatelabConfig> | null
}

export async function startDevServer(options: DevServerOptions) {
  const { port, host, open, config } = options

  // Detect available port
  const resolvedPort = await detect(port)
  if (resolvedPort !== port) {
    console.log(`  Port ${port} in use, using ${resolvedPort}`)
  }

  // Point to the dashboard package as the Vite root
  const dashboardRoot = resolve(__dirname, '../../dashboard')

  // Build Vite config programmatically
  const viteConfig: InlineConfig = {
    root: dashboardRoot,
    server: {
      port: resolvedPort,
      host,
    },
    plugins: [dashboardPlugin(), apiPlugin(config)],
  }

  // Merge user vite overrides
  if (config?.vite) {
    Object.assign(viteConfig, config.vite)
  }

  const server = await createServer(viteConfig)

  await server.listen()

  const resolvedHost = host === '0.0.0.0' ? 'localhost' : host
  const url = `http://${resolvedHost}:${resolvedPort}`
  console.log(`\n  Dashboard ready at ${url}\n`)

  if (open) {
    try {
      await openBrowser(url)
    } catch {
      // No default browser available — just print URL
    }
  }

  // Graceful shutdown
  function shutdown() {
    console.log('\n  Shutting down...')
    server.close().then(() => process.exit(0)).catch(() => process.exit(1))
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

// ── Vite Plugins ──────────────────────────────────────────────────────

function dashboardPlugin(): PluginOption {
  return {
    name: 'statelab:dashboard',
    configureServer() {
      // Placeholder — will serve dashboard HTML later
    },
  }
}

function apiPlugin(
  config?: Partial<StatelabConfig> | null,
): PluginOption {
  return {
    name: 'statelab:api',
    configureServer(server) {
      server.middlewares.use(
        '/__statelab/api/health',
        (_req: IncomingMessage, res: ServerResponse) => {
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ status: 'ok' }))
        },
      )

      server.middlewares.use(
        '/__statelab/api/config',
        (_req: IncomingMessage, res: ServerResponse) => {
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(config ?? {}))
        },
      )
    },
  }
}
