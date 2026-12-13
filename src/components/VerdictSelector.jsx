import { motion } from 'framer-motion'
import { RATING_TIERS } from '../utils/ratings'

const TIER_COLORS = {
  skip: { bg: '#E11D48', text: '#FFFFFF', border: '#F43F5E' },
  timepass: { bg: '#F59E0B', text: '#000000', border: '#FBBF24' },
  go_for_it: { bg: '#10B981', text: '#000000', border: '#34D399' },
  perfect: { bg: '#9333EA', text: '#FFFFFF', border: '#A855F7' },
}

export function VerdictSelector({ value, onChange, layoutId = 'verdict-pill', compact = false }) {
  return (
    <div
      role="radiogroup"
      aria-label="Verdict Rating"
      className="grid grid-cols-4 border border-[#1A1A1A] bg-[#000000]"
    >
      {RATING_TIERS.map((tier) => {
        const active = value === tier.id
        const palette = TIER_COLORS[tier.id] || TIER_COLORS.go_for_it

        return (
          <button
            key={tier.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(tier.id)}
            className={`relative flex items-center justify-center gap-1.5 border-r border-[#1A1A1A] last:border-r-0 ${
              compact ? 'px-2 py-2 text-[11px]' : 'px-3 py-2.5 text-xs'
            } font-semibold transition-colors duration-300 focus:outline-none`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                initial={false}
                animate={{ backgroundColor: palette.bg }}
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 32,
                  backgroundColor: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
                }}
                className="absolute inset-0 z-0"
                aria-hidden="true"
              />
            )}

            <span
              className={`relative z-10 h-1.5 w-1.5 transition-colors duration-300 ${
                active ? 'bg-current opacity-85' : tier.dotClass
              }`}
              style={active ? { color: palette.text } : undefined}
              aria-hidden="true"
            />

            <span
              className="relative z-10 truncate transition-colors duration-300"
              style={{ color: active ? palette.text : '#888888' }}
            >
              {tier.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
