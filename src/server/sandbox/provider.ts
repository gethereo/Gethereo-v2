import type { AppEnv } from '../env'
import type { SandboxProvider } from './types'
import { SandboxUnavailableError } from './types'
import { createDaytonaProvider, type DaytonaClient } from './daytona'
import { baseSnapshotName } from './snapshot'
import { browserProvider } from './browser'

/** Default provider: refuses clearly. Builds never run "pretend" in production. */
export const unavailableProvider: SandboxProvider = {
  name: 'unavailable',
  async create() {
    throw new SandboxUnavailableError()
  },
  async connect() {
    throw new SandboxUnavailableError()
  },
  async destroy() {
    /* nothing was ever created */
  },
}

/**
 * Chooses the provider. Default: the in-process "browser" provider (no remote machine, nothing to wait for).
 * SANDBOX_PROVIDER=daytona (with its key) switches the remote Daytona sandbox back on for full type check, lint and build.
 */
export function selectProvider(env: AppEnv, fetchImpl: typeof fetch = fetch): SandboxProvider {
  if (env.SANDBOX_PROVIDER?.trim().toLowerCase() !== 'daytona') return browserProvider
  const apiKey = env.DAYTONA_API_KEY?.trim()
  if (!apiKey) return unavailableProvider
  const override = env.DAYTONA_SNAPSHOT?.trim() || undefined
  // no override: try the ready-made snapshot first ("default" switches that off)
  return createDaytonaProvider({ apiKey, fetchImpl, snapshot: override, fastSnapshot: override ? undefined : baseSnapshotName() })
}

/** True when builds can run: always for the in-process provider, and only with a key for Daytona. */
export function isSandboxReady(env: AppEnv): boolean {
  return selectProvider(env) !== unavailableProvider
}

/** The Daytona client behind the provider (for snapshot management), or null when the sandbox is not set up. */
export function daytonaClient(env: AppEnv, fetchImpl?: typeof fetch): DaytonaClient | null {
  const p = selectProvider(env, fetchImpl) as { client?: DaytonaClient }
  return p.client ?? null
}
