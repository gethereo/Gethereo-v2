import { ImageOff } from 'lucide-react'
import { useState } from 'react'

type PhotoProps = { src: string; alt: string; className?: string }

/**
 * An image that can never show a broken-picture icon: while it loads it is a soft gradient, and if the address
 * does not load it stays a calm placeholder with an icon. Use it for every picture in the app.
 */
export default function Photo({ src, alt, className = '' }: PhotoProps) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div role="img" aria-label={alt} className={`flex items-center justify-center bg-gradient-to-br from-white/10 to-white/0 text-white/40 ${className}`}>
        <ImageOff aria-hidden className="size-6" />
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`bg-gradient-to-br from-white/10 to-white/0 ${className}`}
    />
  )
}
