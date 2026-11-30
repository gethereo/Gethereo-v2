/** Short project name taken from the first line of the idea. */
export function nameFromIdea(idea: string): string {
  const first = idea.trim().split(/\r?\n/)[0] ?? ''
  const cleaned = first.replace(/\s+/g, ' ').trim()
  return (cleaned.length > 60 ? cleaned.slice(0, 57).trimEnd() + '…' : cleaned) || 'Untitled'
}

/** Case-insensitive search in a project's name and idea. An empty query keeps everything. */
export function filterProjects<T extends { name: string; idea: string }>(projects: T[], query: string, locale = 'en'): T[] {
  const q = query.trim().toLocaleLowerCase(locale)
  if (!q) return projects
  return projects.filter((p) => `${p.name}\n${p.idea}`.toLocaleLowerCase(locale).includes(q))
}

export type ProjectFilter = 'all' | 'built' | 'draft'

/** "Built" = the project has at least one saved version. Nothing is called "live" because nothing is published yet. */
export function filterByStatus<T extends { current_version_id: string | null }>(projects: T[], filter: ProjectFilter): T[] {
  if (filter === 'all') return projects
  return projects.filter((p) => (filter === 'built') === Boolean(p.current_version_id))
}
