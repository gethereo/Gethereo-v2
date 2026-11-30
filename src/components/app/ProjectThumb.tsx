/** A calm blueprint drawing for a project card. Deterministic from the project name, so a card always looks the same. */
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function ProjectThumb({ name, built }: { name: string; built: boolean }) {
  const h = hash(name)
  const hue = 215 + (h % 70) // sapphire to iris
  const layout = h % 3
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toLocaleUpperCase() ?? '').join('') || '·'
  const line = `oklch(0.72 0.12 ${hue} / ${built ? 0.55 : 0.28})`
  return (
    <div
      aria-hidden
      className="relative h-28 overflow-hidden rounded-t-2xl border-b"
      style={{ backgroundImage: `radial-gradient(120% 90% at 20% 0%, oklch(0.32 0.1 ${hue} / 0.55), transparent 60%), linear-gradient(180deg, oklch(0.18 0.02 ${hue}), oklch(0.14 0.014 265))` }}
    >
      <svg viewBox="0 0 200 112" className="absolute inset-0 size-full" fill="none" stroke={line} strokeWidth="1.2">
        <rect x="14" y="12" width="172" height="12" rx="3" />
        {layout === 0 && (<><rect x="14" y="34" width="104" height="62" rx="4" /><rect x="126" y="34" width="60" height="28" rx="4" /><rect x="126" y="68" width="60" height="28" rx="4" /></>)}
        {layout === 1 && (<><rect x="14" y="34" width="52" height="62" rx="4" /><rect x="74" y="34" width="52" height="62" rx="4" /><rect x="134" y="34" width="52" height="62" rx="4" /></>)}
        {layout === 2 && (<><rect x="14" y="34" width="172" height="26" rx="4" /><rect x="14" y="68" width="82" height="28" rx="4" /><rect x="104" y="68" width="82" height="28" rx="4" /></>)}
      </svg>
      <span className="absolute bottom-2 right-3 text-2xl font-semibold tracking-tight text-foreground/70">{initials}</span>
    </div>
  )
}
