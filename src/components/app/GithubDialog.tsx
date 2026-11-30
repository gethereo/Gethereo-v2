import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '~/components/ui/button'
import { Dialog } from '~/components/ui/dialog'
import { Input, Label } from '~/components/ui/input'
import { useT } from '~/i18n/context'
import type { MessageKey } from '~/i18n'
import { exportToGithub } from '~/server/connect'
import { repoNameFromProject } from '~/lib/repo-name'

const ERRORS: Record<string, MessageKey> = {
  bad_token: 'github.err.bad_token', forbidden: 'github.err.forbidden', repo_exists: 'github.err.repo_exists', too_large: 'github.err.too_large',
  bad_files: 'github.err.github_error', github_error: 'github.err.github_error', bad_input: 'github.err.bad_input', rate_limited: 'github.err.rate_limited',
  no_version: 'github.err.no_version', not_found: 'github.err.github_error',
}

export function GithubDialog({ open, onClose, projectId, projectName }: { open: boolean; onClose: () => void; projectId: string; projectName: string }) {
  const t = useT()
  const [token, setToken] = useState('')
  const [repo, setRepo] = useState(() => repoNameFromProject(projectName))
  const [isPrivate, setPrivate] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setToken('') // the token never outlives the dialog
      setError(null)
    }
  }, [open])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await exportToGithub({ data: { projectId, token: token.trim(), repoName: repo.trim(), isPrivate } })
      setToken('')
      if (res.ok) setDone(res.url)
      else setError(t(ERRORS[res.code] ?? 'github.err.github_error'))
    } catch {
      setError(t('github.err.github_error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={t('github.title')}>
      {done ? (
        <div className="flex flex-col gap-3" role="status">
          <p className="text-sm">{t('github.done')}</p>
          <a href={done} target="_blank" rel="noopener noreferrer" className="num break-all rounded-lg border bg-surface-subtle px-3 py-2 text-sm text-primary underline-offset-2 hover:underline">{done.replace('https://', '')}</a>
          <Button type="button" variant="outline" onClick={onClose}>{t('dialog.close')}</Button>
        </div>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t('github.intro')}</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="gh-token">{t('github.token')}</Label>
            <Input id="gh-token" type="password" autoComplete="off" spellCheck={false} required minLength={20} value={token} onChange={(e) => setToken(e.target.value)} placeholder="ghp_…" />
            <p className="text-xs text-muted-foreground">{t('github.token.help')}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="gh-repo">{t('github.repo')}</Label>
            <Input id="gh-repo" required maxLength={100} pattern="[A-Za-z0-9._\-]{1,100}" value={repo} onChange={(e) => setRepo(e.target.value)} />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={isPrivate} onChange={(e) => setPrivate(e.target.checked)} className="size-5 accent-[var(--primary)]" />
            {t('github.private')}
          </label>
          {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" disabled={busy || token.trim().length < 20 || repo.trim().length < 1} aria-busy={busy}>
            {busy ? t('github.pushing') : t('github.submit')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('github.note')}</p>
        </form>
      )}
    </Dialog>
  )
}
