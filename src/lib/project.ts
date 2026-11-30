/** Short project name taken from the first line of the idea. */
export function nameFromIdea(idea: string): string {
  const first = idea.trim().split(/\r?\n/)[0] ?? ''
  const cleaned = first.replace(/\s+/g, ' ').trim()
  return (cleaned.length > 60 ? cleaned.slice(0, 57).trimEnd() + '…' : cleaned) || 'Untitled'
}
