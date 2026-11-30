/** Shared checks for the GitHub export form (also used by the server before any network call). */
export const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/
/** Classic (ghp_), fine-grained (github_pat_) and OAuth-style tokens are plain URL-safe text. */
export const TOKEN_SHAPE = /^[A-Za-z0-9_]{20,255}$/

export function repoNameFromProject(name: string): string {
  const slug = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  return slug.length >= 2 ? slug : 'gethereo-project'
}
