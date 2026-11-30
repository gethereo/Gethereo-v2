import type { AppEnv } from '../env'
import type { SandboxProvider } from './types'
import { SandboxUnavailableError } from './types'
import { createDaytonaProvider } from './daytona'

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
  return createDaytonaProvider({ apiKey, fetchImpl, snapshot: env.DAYTONA_SNAPSHOT?.trim() || undefined })
}

export function isSandboxReady(env: AppEnv): boolean {
  return Boolean(env.DAYTONA_API_KEY?.trim())
}
