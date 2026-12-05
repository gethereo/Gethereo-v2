import { useId } from 'react'

/**
 * The Gethereo seal: a gold engraved emblem. A ring of lettering turns very slowly around a G made of a bright arc
 * and a bar; fine tick marks and double hairlines frame it like the face of a watch. Decorative: the text is the
 * product's own steps, and the whole thing is hidden from screen readers.
 */
export function Seal({ label, className = '' }: { label: string; className?: string }) {
  const id = useId()
  const ticks = Array.from({ length: 72 }, (_, i) => i)
  const text = `${label} · ${label} · `
  return (
    <svg viewBox="0 0 320 320" aria-hidden className={className} role="presentation">
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3cf" />
          <stop offset="0.5" stopColor="#e3c378" />
          <stop offset="1" stopColor="#a87b2f" />
        </linearGradient>
        <radialGradient id={`${id}-d`} cx="50%" cy="38%" r="70%">
          <stop offset="0" stopColor="#2a2113" />
          <stop offset="1" stopColor="#0a0907" />
        </radialGradient>
        <path id={`${id}-p`} d="M160,160 m-118,0 a118,118 0 1,1 236,0 a118,118 0 1,1 -236,0" />
      </defs>
      <circle cx="160" cy="160" r="156" fill="none" stroke={`url(#${id}-g)`} strokeWidth="1.2" opacity="0.85" />
      <circle cx="160" cy="160" r="150" fill="none" stroke="#e3c378" strokeWidth="0.5" opacity="0.4" />
      {ticks.map((i) => (
        <line key={i} x1="160" y1="6" x2="160" y2={i % 6 === 0 ? 16 : 11} stroke="#e3c378" strokeWidth={i % 6 === 0 ? 1.2 : 0.6} opacity={i % 6 === 0 ? 0.9 : 0.5} transform={`rotate(${i * 5} 160 160)`} />
      ))}
      <g className="seal-ring">
        <text fill="#e3c378" fontSize="9.5" fontFamily="'JetBrains Mono Variable', monospace" opacity="0.95">
          <textPath href={`#${id}-p`} textLength="738" lengthAdjust="spacing">{text.toUpperCase()}</textPath>
        </text>
      </g>
      <circle cx="160" cy="160" r="100" fill={`url(#${id}-d)`} stroke={`url(#${id}-g)`} strokeWidth="1.4" />
      <circle cx="160" cy="160" r="94" fill="none" stroke="#e3c378" strokeWidth="0.5" opacity="0.5" />
      <path d="M 229 128 A 72 72 0 1 0 229 192" fill="none" stroke={`url(#${id}-g)`} strokeWidth="15" strokeLinecap="round" />
      <rect x="164" y="152" width="62" height="15" rx="7.5" fill={`url(#${id}-g)`} />
      <path d="M160 52 l5 8 -5 8 -5 -8z" fill="#3fbf95" opacity="0.95" />
    </svg>
  )
}
