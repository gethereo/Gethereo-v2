import { getScaffoldFiles } from '../templates/scaffold'

/**
 * A Daytona snapshot of the starter project with its packages ALREADY installed.
 * A build then starts from it and "npm install" only checks, instead of downloading about 300 packages (about 23 s).
 * It is built once from a Dockerfile made here, and its name contains a hash of the starter's package list, so changing
 * the starter's packages makes a new snapshot automatically. Until it is ready, builds simply use the normal start.
 */
export type SnapshotState = 'missing' | 'building' | 'active' | 'failed'

interface SnapshotClient {
  getSnapshot(name: string): Promise<{ state?: string; errorReason?: string } | null>
  createSnapshot(body: Record<string, unknown>): Promise<unknown>
}

function starterPackageJson(): string {
  const f = getScaffoldFiles('app').find((x) => x.path === 'package.json')
  if (!f) throw new Error('starter has no package.json')
  return f.content
}

/** The part of package.json that decides what gets installed (not the project name). */
function dependencyPart(json: string): string {
  const p = JSON.parse(json) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }
  const sort = (o: Record<string, string> = {}) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))
  return JSON.stringify({ dependencies: sort(p.dependencies), devDependencies: sort(p.devDependencies) })
}

function hash(s: string): string {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** The snapshot name for a package.json: the same package list always gives the same name, a changed list a new one. */
export function snapshotNameFor(packageJson: string): string {
  return `gethereo-base-${hash(dependencyPart(packageJson))}`
}

export function baseSnapshotName(): string {
  return snapshotNameFor(starterPackageJson())
}

/** Dockerfile of the snapshot. The package list travels base64-encoded, so no character can break the file. */
export function baseDockerfile(): string {
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(starterPackageJson())))
  return [
    'FROM daytonaio/sandbox',
    'USER root',
    'RUN mkdir -p /home/daytona/app',
    `RUN echo '${b64}' | base64 -d > /home/daytona/app/package.json`,
    'WORKDIR /home/daytona/app',
    'RUN npm install --no-audit --no-fund --ignore-scripts',
    'RUN chown -R daytona:daytona /home/daytona',
    '',
  ].join('\n')
}

export function mapSnapshotState(raw: string | undefined): SnapshotState {
  const s = (raw ?? '').toLowerCase()
  if (s === 'active') return 'active'
  if (s.includes('error') || s.includes('fail')) return 'failed'
  return 'building'
}

export async function snapshotState(client: SnapshotClient): Promise<SnapshotState> {
  const snap = await client.getSnapshot(baseSnapshotName())
  return snap ? mapSnapshotState(snap.state) : 'missing'
}

/**
 * Makes sure the snapshot exists: creates it when it is missing, never again once it exists (also not after a failed
 * build, so a problem cannot turn into a loop of new snapshots; the state is visible at /api/health?deep=1).
 */
export async function ensureBaseSnapshot(client: SnapshotClient): Promise<SnapshotState> {
  const state = await snapshotState(client)
  if (state !== 'missing') return state
  await client.createSnapshot({
    name: baseSnapshotName(),
    buildInfo: { dockerfileContent: baseDockerfile() },
    cpu: 1,
    memory: 2,
    disk: 5,
  })
  return 'building'
}
