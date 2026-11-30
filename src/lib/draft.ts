// Per-viewer convenience only: remembers the idea typed on the landing page until the user is signed in.
const KEY = 'gh_idea_draft'

export function saveDraft(text: string): void {
  try {
    if (text.trim()) localStorage.setItem(KEY, text)
  } catch {
    /* storage can be blocked; the app works without it */
  }
}

export function takeDraft(): string {
  try {
    const v = localStorage.getItem(KEY) ?? ''
    return v
  } catch {
    return ''
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
