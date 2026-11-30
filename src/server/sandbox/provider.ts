import type { AppEnv } from '../env'
import type { SandboxProvider } from './types'
import { SandboxUnavailableError } from './types'
import { createDaytonaProvider, type DaytonaClient } from './daytona'
import { baseSnapshotName } from './snapshot'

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

/** Chooses the provider from the environment: Daytona when its key is present, otherwise "unavailable". */
export function selectProvider(env: AppEnv, fetchImpl: typeof fetch = fetch): SandboxProvider {
  const apiKey = env.DAYTONA_API_KEY?.trim()
  if (!apiKey) return unavailableProvider
  const override = env.DAYTONA_SNAPSHOT?.trim() || undefined
  // no override: try the ready-made snapshot first ("default" switches that off)
  return createDaytonaProvider({ apiKey, fetchImpl, snapshot: override, fastSnapshot: override ? undefined : baseSnapshotName() })
}

export function isSandboxReady(env: AppEnv): boolean {
  return Boolean(env.DAYTONA_API_KEY?.trim())
}

/** The Daytona client behind the provider (for snapshot management), or null when the sandbox is not set up. */
export function daytonaClient(env: AppEnv, fetchImpl?: typeof fetch): DaytonaClient | null {
  const p = selectProvider(env, fetchImpl) as { client?: DaytonaClient }
  return p.client ?? null
}
