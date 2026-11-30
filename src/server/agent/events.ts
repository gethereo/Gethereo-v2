import { LIMITS } from '../config/limits'
import { safeLog, scrubSecrets } from '../scrub'
import type { BuildStore } from './types'

type EventInput = Parameters<BuildStore['appendEvent']>[0]

function scrubValue(value: unknown): unknown {
  if (typeof value === 'string') return scrubSecrets(value)
  if (Array.isArray(value)) return value.map(scrubValue)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubValue(v)]))
  }
  return value
}

/** Scrubs secrets and shrinks an oversized payload. */
export function prepareEventPayload(input: Record<string, unknown>): Record<string, unknown> {
  let payload = scrubValue(input) as Record<string, unknown>
  if (new TextEncoder().encode(JSON.stringify(payload)).length > LIMITS.output.maxEventPayloadBytes) {
    const log = typeof payload.log === 'string' ? safeLog(payload.log, LIMITS.output.maxEventPayloadBytes / 2) : undefined
    payload = { ...(log !== undefined ? { log } : {}), truncated: true, id: payload.id, ok: payload.ok }
  }
  return payload
}

/** Writes events with secret scrubbing, a payload size cap and a per-build event count cap. */
export function createEventWriter(store: BuildStore) {
  let count = 0
  return async (event: EventInput): Promise<void> => {
    if (count >= LIMITS.output.maxEventsPerBuild) return
    count += 1
    await store.appendEvent({ type: event.type, payload: prepareEventPayload(event.payload) })
  }
}
