/** Filters and ranks command palette entries: a plain "contains every word" match, prefix matches first. */
export type PaletteItem = { id: string; label: string; hint?: string }

export function filterPalette<T extends PaletteItem>(items: T[], query: string): T[] {
  const words = query.toLocaleLowerCase('tr').split(/\s+/).filter(Boolean)
  if (words.length === 0) return items
  const hay = (i: T) => `${i.label} ${i.hint ?? ''}`.toLocaleLowerCase('tr')
  return items
    .filter((i) => words.every((w) => hay(i).includes(w)))
    .sort((a, b) => Number(b.label.toLocaleLowerCase('tr').startsWith(words[0]!)) - Number(a.label.toLocaleLowerCase('tr').startsWith(words[0]!)))
}
