import { strToU8, zipSync } from 'fflate'

/** Builds a .zip from text files. Paths are kept as given (folders are created from the slashes). */
export function createZip(files: { path: string; content: string }[], rootFolder?: string): Uint8Array {
  const entries: Record<string, Uint8Array> = {}
  for (const f of files) {
    const path = rootFolder ? `${rootFolder}/${f.path}` : f.path
    entries[path] = strToU8(f.content)
  }
  return zipSync(entries, { level: 6 })
}

export function zipName(projectName: string, versionNumber: number): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'project'
  return `${slug}-v${versionNumber}.zip`
}

/** Groups paths into folders for a simple file tree (sorted, folders first inside each level). */
export function treeRows(paths: string[]): { path: string; name: string; depth: number; isFile: boolean }[] {
  const rows: { path: string; name: string; depth: number; isFile: boolean }[] = []
  const seen = new Set<string>()
  const sorted = [...paths].sort((a, b) => {
    const ad = a.split('/'), bd = b.split('/')
    for (let i = 0; i < Math.min(ad.length, bd.length); i++) {
      if (ad[i] !== bd[i]) {
        const aFolder = i < ad.length - 1, bFolder = i < bd.length - 1
        if (aFolder !== bFolder) return aFolder ? -1 : 1
        return ad[i]!.localeCompare(bd[i]!)
      }
    }
    return ad.length - bd.length
  })
  for (const p of sorted) {
    const parts = p.split('/')
    for (let i = 0; i < parts.length - 1; i++) {
      const folder = parts.slice(0, i + 1).join('/')
      if (!seen.has(folder)) {
        seen.add(folder)
        rows.push({ path: folder, name: parts[i]!, depth: i, isFile: false })
      }
    }
    rows.push({ path: p, name: parts[parts.length - 1]!, depth: parts.length - 1, isFile: true })
  }
  return rows
}
