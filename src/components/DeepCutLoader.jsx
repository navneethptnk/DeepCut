export function DeepCutLoader({
  size = 48,
  fullscreen = false,
  label = '',
  className = '',
}) {
  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      shapeRendering="geometricPrecision"
      className="deepcut-loader-svg block shrink-0"
    >
      <polygon
        className="deepcut-loader-top"
        fill="currentColor"
        points="10,10 90,10 90,44 82,46 82,18 18,18 18,62 10,64"
      />
      <polygon
        className="deepcut-loader-bottom"
        fill="currentColor"
        points="10,64 18,62 18,82 82,82 82,46 90,44 90,90 10,90"
      />
      <line
        className="deepcut-loader-slice"
        x1="4"
        y1="65.5"
        x2="96"
        y2="42.5"
        stroke="#FF2A2A"
        strokeWidth="2"
        strokeLinecap="butt"
        pathLength="100"
        strokeDasharray="100"
      />
    </svg>
  )

  if (fullscreen) {
    return (
      <div
        role="status"
        aria-label={label || 'Loading'}
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#000000] px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white ${className}`}
      >
        {svg}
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
        {svg}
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
      {svg}
    </span>
  )
}
