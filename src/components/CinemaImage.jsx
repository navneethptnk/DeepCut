import { useState } from 'react'

function CinemaImageContent({ sources, alt, className, imgClassName }) {
  const [loaded, setLoaded] = useState(false)
  const [index, setIndex] = useState(0)

  const activeSrc = sources[index] || null

  if (!activeSrc) {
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
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (index + 1 < sources.length) {
            setIndex((prev) => prev + 1)
            setLoaded(false)
          } else {
            setIndex(sources.length)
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
  const fallbacks = Array.isArray(fallbackSrc) ? fallbackSrc : [fallbackSrc]
  const sources = Array.from(new Set([src, ...fallbacks].filter(Boolean)))
  return (
    <CinemaImageContent
      key={sources.join('|') || 'empty'}
      sources={sources}
      alt={alt}
      className={className}
      imgClassName={imgClassName}
    />
  )
}
