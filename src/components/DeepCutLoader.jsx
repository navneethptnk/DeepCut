export function DeepCutLoader({
  size = 48,
  fullscreen = false,
  label = '',
  className = '',
}) {
  const mark = (
    <div
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="deepcut-loader-stage relative block shrink-0 overflow-visible"
    >
      <div className="deepcut-loader-top pointer-events-none absolute inset-0">
        <svg
          viewBox="0 0 100 100"
          fill="none"
          shapeRendering="geometricPrecision"
          className="block h-full w-full"
        >
          <polygon
            fill="currentColor"
            points="10,10 90,10 90,44 82,46 82,18 18,18 18,62 10,64"
          />
        </svg>
      </div>

      <div className="deepcut-loader-bottom pointer-events-none absolute inset-0">
        <svg
          viewBox="0 0 100 100"
          fill="none"
          shapeRendering="geometricPrecision"
          className="block h-full w-full"
        >
          <polygon
            fill="currentColor"
            points="10,64 18,62 18,82 82,82 82,46 90,44 90,90 10,90"
          />
        </svg>
      </div>

      <svg
        viewBox="0 0 100 100"
        fill="none"
        shapeRendering="geometricPrecision"
        className="pointer-events-none absolute inset-0 block h-full w-full overflow-visible"
      >
        <path
          className="deepcut-loader-slice"
          d="M4 65.5 L96 42.5"
          stroke="#FF2A2A"
          strokeWidth="2.5"
          strokeLinecap="butt"
        />
      </svg>
    </div>
  )

  if (fullscreen) {
    return (
      <div
        role="status"
        aria-label={label || 'Loading'}
        className={`fixed inset-0 z-50 flex h-dvh w-full flex-col items-center justify-center overflow-hidden bg-[#000000] px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white ${className}`}
      >
        {mark}
        {label && (
          <span className="mt-5 font-brand text-[10px] tracking-[0.28em] text-[#666666] uppercase">
            {label}
          </span>
        )}
      </div>
    )
  }

  if (label) {
    return (
      <div
        role="status"
        aria-label={label}
        className={`inline-flex flex-col items-center justify-center text-white ${className}`}
      >
        {mark}
        <span className="mt-4 font-brand text-[10px] tracking-[0.28em] text-[#666666] uppercase">
          {label}
        </span>
      </div>
    )
  }

  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
    >
      {mark}
    </span>
  )
}
