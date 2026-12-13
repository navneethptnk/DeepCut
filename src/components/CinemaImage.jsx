import { useState } from 'react'

function CinemaImageContent({ src, fallbackSrc, alt, className, imgClassName }) {
  const [loaded, setLoaded] = useState(false)
  const [useFallback, setUseFallback] = useState(false)
  const [failed, setFailed] = useState(false)

  const activeSrc = useFallback && fallbackSrc ? fallbackSrc : src

  if (!activeSrc || failed) {
    return (
      <div
        className={`flex items-center justify-center border border-[#1A1A1A] bg-[#000000] font-mono text-[11px] uppercase tracking-[0.1em] text-[#444444] ${className}`}
      >
        NO IMAGE
      </div>
    )
  }

  return (
    <div className={`relative overflow-hidden bg-[#000000] ${className}`}>
      {!loaded && <div className="absolute inset-0 bg-[#0A0A0A]" aria-hidden="true" />}
      <img
        ref={(el) => {
          if (el && el.complete && el.naturalWidth > 0 && !loaded) {
            setLoaded(true)
          }
        }}
        src={activeSrc}
        alt={alt || ''}
        loading="eager"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (!useFallback && fallbackSrc && fallbackSrc !== src) {
            setUseFallback(true)
            setLoaded(false)
          } else {
            setFailed(true)
            setLoaded(true)
          }
        }}
        className={`h-full w-full object-cover ${loaded ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
      />
    </div>
  )
}

export function CinemaImage({
  src,
  fallbackSrc = null,
  alt = '',
  className = '',
  imgClassName = '',
}) {
  return (
    <CinemaImageContent
      key={`${src || 'empty'}-${fallbackSrc || 'none'}`}
      src={src}
      fallbackSrc={fallbackSrc}
      alt={alt}
      className={className}
      imgClassName={imgClassName}
    />
  )
}
