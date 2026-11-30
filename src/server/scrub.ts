/** Removes things that look like secrets and caps text size. Applied to everything stored or logged from a build. */
const SECRET_PATTERNS: RegExp[] = [
  /sk-or-v1-[A-Za-z0-9]{10,}/g,
  /sk-[A-Za-z0-9_-]{24,}/g,
  /e2b_[A-Za-z0-9]{16,}/g,
  /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /sb_(secret|publishable)_[A-Za-z0-9_-]{10,}/g,
  /gh[pousr]_[A-Za-z0-9]{30,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /sk_(live|test)_[A-Za-z0-9]{10,}/g,
  /whsec_[A-Za-z0-9]{10,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /(authorization|apikey|api[_-]?key|secret|password|token)(["']?\s*[:=]\s*["']?)[^\s"',;]{8,}/gi,
]

export function scrubSecrets(text: string): string {
  let out = text
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, (_match: string, key?: string, sep?: string) =>
      typeof key === 'string' && typeof sep === 'string' ? `${key}${sep}[redacted]` : '[redacted]',
    )
  }
  return out
}

/** Keeps the END of the text (errors are usually at the end) within a byte budget. */
export function tailBytes(text: string, maxBytes: number): string {
  const bytes = new TextEncoder().encode(text)
  if (bytes.length <= maxBytes) return text
  const cut = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(bytes.length - maxBytes))
  return '…[truncated]\n' + cut.replace(/^�+/, '')
}

export function safeLog(text: string, maxBytes: number): string {
  return tailBytes(scrubSecrets(text), maxBytes)
}
