import type { AppEnv } from '../env'
import type { SandboxProvider } from './types'
import { SandboxUnavailableError } from './types'

/** Default provider: refuses clearly. Builds never run "pretend" in production. */
export const unavailableProvider: SandboxProvider = {
  name: 'unavailable',
  async create() {
    throw new SandboxUnavailableError()
  },
}

/**
 * Chooses the provider from the environment. Today only "unavailable" is real:
 * the E2B connection is a separate, owner-approved step (ROADMAP, Block 4 gate).
 */
export function selectProvider(env: AppEnv): SandboxProvider {
  void env
  return unavailableProvider
}

export function isSandboxReady(env: AppEnv): boolean {
  return selectProvider(env).name !== 'unavailable'
}
