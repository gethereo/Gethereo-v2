import { createServerFn } from '@tanstack/react-start'
import { LIMITS } from './config/limits'
import { estimateSandboxUsd } from './config/pricing'
import { getEnv } from './env'
import { DaytonaClient, DAYTONA_API_URL, createDaytonaProvider } from './sandbox/daytona'
import { sandboxErrorDetail } from './sandbox/types'
import { scrubSecrets } from './scrub'
import { requireUser } from './supabase'

const SIZE = { vcpus: LIMITS.sandbox.vcpus, memoryGib: LIMITS.sandbox.memoryMb / 1024, diskGib: LIMITS.sandbox.diskGb }

async function assertAdmin() {
  const { supabase, userId } = await requireUser()
  const { data, error } = await supabase.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle()
  return !error && Boolean(data) ? { supabase, userId } : null
}

export type AdminInfo =
  | { isAdmin: false }
  | { isAdmin: true; providerReady: boolean; recent: { id: string; status: string; sandboxSeconds: number; estimatedUsd: number; startedAt: string }[] }

export const getAdminInfo = createServerFn({ method: 'GET' }).handler(async (): Promise<AdminInfo> => {
  const admin = await assertAdmin()
  if (!admin) return { isAdmin: false }
  const { data } = await admin.supabase
    .from('builds').select('id, status, sandbox_seconds, started_at').order('started_at', { ascending: false }).limit(10)
  return {
    isAdmin: true,
    providerReady: Boolean(getEnv().DAYTONA_API_KEY?.trim()),
    recent: ((data ?? []) as { id: string; status: string; sandbox_seconds: number; started_at: string }[]).map((b) => ({
      id: b.id, status: b.status, sandboxSeconds: b.sandbox_seconds,
      estimatedUsd: estimateSandboxUsd(b.sandbox_seconds, SIZE), startedAt: b.started_at,
    })),
  }
})

export type SandboxCheckResult = {
  ok: boolean
  steps: { name: string; ok: boolean; ms: number; note?: string }[]
  sandboxSeconds: number
  estimatedUsd: number
  deleted: boolean
  usageBefore: string | null
  usageAfter: string | null
  error?: string
}

async function readUsage(client: DaytonaClient, orgId: string | undefined): Promise<string | null> {
  if (!orgId) return null
  try {
    const res = await client.request(`${DAYTONA_API_URL}/organizations/${encodeURIComponent(orgId)}/usage`, { timeoutMs: 15_000 })
    if (!res.ok) return null
    return scrubSecrets(JSON.stringify(await res.json())).slice(0, 1200)
  } catch {
    return null
  }
}

/**
 * Owner-only: creates one small sandbox, runs one command, ALWAYS deletes it, and proves it is gone.
 * Costs a fraction of a cent. The key never leaves the server.
 */
export const runSandboxCheck = createServerFn({ method: 'POST' }).handler(async (): Promise<SandboxCheckResult> => {
  const empty: SandboxCheckResult = { ok: false, steps: [], sandboxSeconds: 0, estimatedUsd: 0, deleted: false, usageBefore: null, usageAfter: null }
  if (!(await assertAdmin())) return { ...empty, error: 'not_admin' }
  const apiKey = getEnv().DAYTONA_API_KEY?.trim()
  if (!apiKey) return { ...empty, error: 'not_configured' }

  const provider = createDaytonaProvider({ apiKey })
  const client = provider.client
  const steps: SandboxCheckResult['steps'] = []
  const step = async <T>(name: string, fn: () => Promise<T>, note?: (v: T) => string): Promise<T | undefined> => {
    const t0 = Date.now()
    try {
      const v = await fn()
      steps.push({ name, ok: true, ms: Date.now() - t0, note: note?.(v) })
      return v
    } catch (err) {
      steps.push({ name, ok: false, ms: Date.now() - t0, note: scrubSecrets(sandboxErrorDetail(err) ?? 'error') })
      return undefined
    }
  }

  const startedAt = Date.now()
  let sandboxId: string | undefined
  let orgId: string | undefined
  let usageBefore: string | null = null
  let deleted = false
  try {
    const created = await step('create', () =>
      client.createSandbox({ ttlMs: 10 * 60_000, memoryMb: LIMITS.sandbox.memoryMb, vcpus: LIMITS.sandbox.vcpus, snapshot: LIMITS.sandbox.snapshot, autoStopMinutes: LIMITS.sandbox.autoStopMinutes }),
    )
    if (created) {
      sandboxId = created.id
      orgId = created.organizationId
      usageBefore = await readUsage(client, orgId)
      const started = await step('start', () => client.waitUntilStarted(created.id, 90_000, 1000))
      if (started) {
        const sb = await step('attach', () => provider.connect(created.id))
        if (sb) {
          await step('run command', () => sb.exec('node -v && npm -v', { timeoutMs: 30_000 }), (r) => r.stdout.trim().replace(/\s+/g, ' ').slice(0, 60))
          await step('write and read file', async () => {
            await sb.writeFiles([{ path: 'hello.txt', content: 'hello' }])
            const text = await sb.readFile('hello.txt')
            if (text !== 'hello') throw new Error('file round trip failed')
          })
        }
      }
    }
  } finally {
    if (sandboxId) {
      await step('delete', () => client.deleteSandbox(sandboxId!))
      // prove it is gone
      try {
        const info = await client.getSandbox(sandboxId)
        deleted = info.state === 'destroyed' || info.state === 'destroying'
      } catch (err) {
        deleted = (err as { code?: string }).code === 'not_found'
      }
      steps.push({ name: 'verify deleted', ok: deleted, ms: 0 })
    }
  }
  const sandboxSeconds = Math.ceil((Date.now() - startedAt) / 1000)
  const usageAfter = await readUsage(client, orgId)
  return {
    ok: steps.length > 0 && steps.every((s) => s.ok) && deleted,
    steps, sandboxSeconds, estimatedUsd: estimateSandboxUsd(sandboxSeconds, SIZE), deleted, usageBefore, usageAfter,
  }
})
