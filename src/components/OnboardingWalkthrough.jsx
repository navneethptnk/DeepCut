import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { markOnboardingCompleted } from '../services/archiveRepository'
import { RATING_TIERS } from '../utils/ratings'

const EASE = [0.22, 1, 0.36, 1]

const TOUR_STEPS = [
  {
    id: 'add-title',
    title: 'Log Anything in Seconds',
    targets: [
      '[data-tour="add-trigger"]',
      '[data-tour="add-trigger-mobile"]',
      '[data-tour="empty-add-trigger"]',
    ],
    what: 'Search movies, TV shows, anime (AniList), or add manually—HD posters, synopses, and age ratings fill automatically.',
    why: 'Builds a visual archive with zero manual metadata cleanup.',
    how: 'Click Add anytime to search or log an entry.',
  },
  {
    id: 'verdicts',
    title: 'Rate With Four Honest Verdicts',
    targets: ['[data-tour="hero-feature"]', '[data-tour="empty-add-trigger"]'],
    what: 'Replace cluttered 10-point decimals with four clear verdicts: Skip, Timepass, Go For It, and Perfect.',
    why: 'Makes it effortless to see what is truly worth rewatching or recommending.',
    how: 'Select any title to assign your verdict and save personal memory notes.',
    showVerdictsPreview: true,
  },
  {
    id: 'games-vault',
    title: 'Dedicated PC & Console Games Vault',
    targets: ['[data-tour="games-switch"]'],
    what: 'Switch to a separate /games space built exclusively for PC, PS5, and Xbox games—no mobile clutter.',
    why: 'Keeps played games, platforms, developers, and ESRB ratings isolated from your cinema list.',
    how: 'Tap Games in the top bar anytime to switch between Cinema and Games.',
  },
  {
    id: 'categories',
    title: 'Self-Segregating Categories',
    targets: ['[data-tour="nav-categories"]', '[data-tour="mobile-categories"]'],
    what: 'Entries automatically sort into specific moods and genres—like Psychological Thriller, Raunchy Comedy, Soulslike, and exclusive Anime.',
    why: 'Find exact vibes instantly without manually organizing folders.',
    how: 'Open Categories once your archive has titles to filter by mood.',
  },
  {
    id: 'bucket-list',
    title: 'Quiet Bucket List Subsection',
    targets: ['[data-tour="bucket-list"]'],
    what: 'Keep upcoming movies, shows, or games you plan to watch or play cleanly tucked below your main archive.',
    why: 'Separates future watchlists from your finished archive—and collapses with one click.',
    how: 'Use Add to queue titles, Hide/Show to tuck it away, or Watched/Played to promote them.',
  },
  {
    id: 'settings-backup',
    title: 'Cloud Account, Keys & Backups',
    targets: ['[data-tour="settings-trigger"]'],
    what: 'Manage your Google/Email account, optional TMDB/OMDb/RAWG keys, and full JSON Export/Import backups.',
    why: 'Your vaults sync privately across devices and remain portable anytime.',
    how: 'Open Settings to export JSON, import local data, or restart this walkthrough.',
  },
]

function findVisibleTarget(selectors) {
  if (typeof document === 'undefined') return null
  for (const selector of selectors) {
    const el = document.querySelector(selector)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      return { el, rect }
    }
  }
  return null
}

function measureStepTarget(stepIndex) {
  const step = TOUR_STEPS[stepIndex]
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  if (!step) return { rect: null, vw, vh }

  const match = findVisibleTarget(step.targets)
  if (!match) return { rect: null, vw, vh }

  const pad = 6
  const left = Math.max(4, match.rect.left - pad)
  const top = Math.max(4, match.rect.top - pad)
  const right = Math.min(vw - 4, match.rect.right + pad)
  const bottom = Math.min(vh - 4, match.rect.bottom + pad)

  return {
    rect: {
      left,
      top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
      right,
      bottom,
    },
    vw,
    vh,
  }
}

function computeTooltipPosition(rect, vw, vh) {
  const isNarrow = vw < 640
  const width = isNarrow ? Math.min(vw - 24, 420) : 370
  const gap = 14
  const edgePad = isNarrow ? 12 : 20

  if (!rect) {
    return {
      width,
      left: Math.round((vw - width) / 2),
      top: '50%',
      transform: 'translateY(-50%)',
      maxHeight: vh - edgePad * 2,
    }
  }

  let left = isNarrow
    ? Math.round((vw - width) / 2)
    : Math.round(rect.left + rect.width / 2 - width / 2)
  left = Math.max(edgePad, Math.min(vw - width - edgePad, left))

  const spaceBelow = vh - rect.bottom - gap - edgePad
  const spaceAbove = rect.top - gap - edgePad

  if (spaceBelow >= 280 || spaceBelow >= spaceAbove) {
    return {
      width,
      left,
      top: Math.max(edgePad, Math.round(rect.bottom + gap)),
      maxHeight: Math.max(180, Math.round(spaceBelow)),
    }
  }

  return {
    width,
    left,
    bottom: Math.max(edgePad, Math.round(vh - rect.top + gap)),
    maxHeight: Math.max(180, Math.round(spaceAbove)),
  }
}

function OnboardingContent({ onClose }) {
  const [phase, setPhase] = useState('welcome')
  const [stepIndex, setStepIndex] = useState(0)
  const [measurement, setMeasurement] = useState(() => ({
    rect: null,
    vw: typeof window !== 'undefined' ? window.innerWidth : 1280,
    vh: typeof window !== 'undefined' ? window.innerHeight : 800,
  }))

  const finishAndClose = useCallback(() => {
    markOnboardingCompleted()
    onClose()
  }, [onClose])

  useEffect(() => {
    if (phase !== 'tour') return undefined

    window.dispatchEvent(new CustomEvent('deepcut:show-navbar'))

    const step = TOUR_STEPS[stepIndex]
    const found = step ? findVisibleTarget(step.targets) : null
    if (found) {
      const style = window.getComputedStyle(found.el)
      const inView = found.rect.top >= 76 && found.rect.bottom <= window.innerHeight - 84
      if (style.position !== 'fixed' && !inView) {
        found.el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
      }
    }

    const sync = () => setMeasurement(measureStepTarget(stepIndex))
    const raf = window.requestAnimationFrame(sync)
    const t1 = window.setTimeout(sync, 180)
    const t2 = window.setTimeout(sync, 420)
    const t3 = window.setTimeout(sync, 650)

    window.addEventListener('resize', sync)
    window.addEventListener('scroll', sync, { passive: true })

    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      window.removeEventListener('resize', sync)
      window.removeEventListener('scroll', sync)
    }
  }, [phase, stepIndex])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        finishAndClose()
      } else if (phase === 'tour' && e.key === 'ArrowRight') {
        if (stepIndex + 1 < TOUR_STEPS.length) {
          setStepIndex((prev) => prev + 1)
        } else {
          markOnboardingCompleted()
          setPhase('complete')
        }
      } else if (phase === 'tour' && e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((prev) => prev - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, stepIndex, finishAndClose])

  if (phase === 'welcome') {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22, ease: EASE }}
        className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#000000]/85 px-4 py-6"
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to DeepCut"
      >
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.28, ease: EASE }}
          className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto border border-[#242424] bg-[#000000] p-6 sm:p-8"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/deepcut-logo.png"
                alt="DeepCut logo"
                className="h-6 w-auto object-contain"
              />
              <span className="font-brand text-base font-normal text-white uppercase">
                DEEPCUT
              </span>
            </div>
            <span className="inline-flex items-center gap-1 border border-[#242424] px-2 py-0.5 font-mono text-[10px] tracking-widest text-[#888888] uppercase">
              <Compass className="h-3 w-3 text-[#FF2A2A]" /> Quick Tour
            </span>
          </div>

          <h2 className="mt-5 font-display text-2xl font-extrabold text-white sm:text-3xl">
            Welcome to DeepCut
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">
            Your private vault for watched movies, series, anime, and played PC/console games—built
            around clean 4-tier verdicts instead of noisy star averages.
          </p>

          <div className="mt-5 space-y-2 border-t border-b border-[#1A1A1A] py-4 text-xs text-[#CCCCCC]">
            <p className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-[#FF2A2A]" />
              <span>Real-time posters, synopses, and age certifications</span>
            </p>
            <p className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-emerald-400" />
              <span>Dedicated Cinema &amp; /games archives with auto-categories</span>
            </p>
            <p className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-purple-400" />
              <span>Private cloud sync + Bucket List &amp; JSON backup</span>
            </p>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={finishAndClose}
              className="border border-[#242424] bg-[#000000] px-4 py-2.5 text-xs font-semibold text-[#888888] transition-colors hover:border-[#444444] hover:text-white"
            >
              Skip Tutorial
            </button>
            <button
              type="button"
              onClick={() => setPhase('tour')}
              className="inline-flex items-center justify-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      </motion.div>
    )
  }

  if (phase === 'complete') {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22, ease: EASE }}
        className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#000000]/85 px-4 py-6"
        role="dialog"
        aria-modal="true"
        aria-label="Walkthrough Complete"
      >
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.28, ease: EASE }}
          className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto border border-[#242424] bg-[#000000] p-6 sm:p-8"
        >
          <div className="inline-flex h-10 w-10 items-center justify-center border border-emerald-500 bg-[#000000] text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>

          <h2 className="mt-4 font-display text-2xl font-extrabold text-white">
            You’re ready to build your vault
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">
            Start logging titles you’ve watched or switch to Games anytime. You can restart this
            walkthrough later from <span className="text-white">Settings → Account</span>.
          </p>

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => {
                setStepIndex(0)
                setPhase('tour')
              }}
              className="inline-flex items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-4 py-2.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#444444] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restart Tutorial</span>
            </button>
            <button
              type="button"
              onClick={finishAndClose}
              className="inline-flex items-center justify-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Start Archiving</span>
            </button>
          </div>
        </motion.div>
      </motion.div>
    )
  }

  const step = TOUR_STEPS[stepIndex]
  const { rect, vw, vh } = measurement
  const tooltipPos = computeTooltipPosition(rect, vw, vh)
  const isLastStep = stepIndex === TOUR_STEPS.length - 1

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE }}
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label={`Walkthrough step ${stepIndex + 1} of ${TOUR_STEPS.length}: ${step.title}`}
    >
      <svg
        className="pointer-events-auto fixed inset-0 h-full w-full"
        width={vw}
        height={vh}
        aria-hidden="true"
      >
        <defs>
          <mask id="deepcut-tour-spotlight-mask">
            <rect x="0" y="0" width={vw} height={vh} fill="white" />
            {rect && (
              <motion.rect
                initial={false}
                animate={{
                  x: rect.left,
                  y: rect.top,
                  width: rect.width,
                  height: rect.height,
                }}
                transition={{ duration: 0.3, ease: EASE }}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={vw}
          height={vh}
          fill="rgba(0, 0, 0, 0.82)"
          mask="url(#deepcut-tour-spotlight-mask)"
        />
      </svg>

      {rect && (
        <motion.div
          initial={false}
          animate={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }}
          transition={{ duration: 0.3, ease: EASE }}
          className="pointer-events-none fixed border border-[#FF2A2A]"
          aria-hidden="true"
        />
      )}

      <div style={tooltipPos} className="fixed z-10">
        <motion.div
          key={step.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE }}
          style={{ maxHeight: tooltipPos.maxHeight }}
          className="overflow-y-auto border border-[#242424] bg-[#000000] p-4 sm:p-5"
        >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[#FF2A2A] uppercase">
            Step {stepIndex + 1} of {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={finishAndClose}
            aria-label="Skip Tutorial"
            className="flex h-6 w-6 items-center justify-center border border-[#1A1A1A] text-[#777777] transition-colors hover:border-[#FF2A2A] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-6 gap-1" aria-hidden="true">
          {TOUR_STEPS.map((s, idx) => (
            <span
              key={s.id}
              className={`h-[2px] transition-colors duration-200 ${
                idx <= stepIndex ? 'bg-[#FF2A2A]' : 'bg-[#1A1A1A]'
              }`}
            />
          ))}
        </div>

        <h3 className="mt-3 font-display text-lg font-bold text-white">{step.title}</h3>

        <div className="mt-2.5 space-y-1.5 text-xs leading-relaxed">
          <p className="text-[#D4D4D4]">{step.what}</p>
          <p className="text-[#888888]">
            <span className="font-semibold text-[#B3B3B3]">Why: </span>
            {step.why}
          </p>
          <p className="text-[#888888]">
            <span className="font-semibold text-[#FF2A2A]">Try it: </span>
            {step.how}
          </p>
        </div>

        {step.showVerdictsPreview && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#1A1A1A] pt-2.5">
            {RATING_TIERS.map((tier) => (
              <span
                key={tier.id}
                className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                {tier.label}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#1A1A1A] pt-3">
          <button
            type="button"
            onClick={finishAndClose}
            className="text-xs font-medium text-[#777777] hover:text-white"
          >
            Skip
          </button>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => prev - 1)}
                className="inline-flex items-center gap-1 border border-[#242424] bg-[#000000] px-3 py-1.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#444444] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLastStep) {
                  markOnboardingCompleted()
                  setPhase('complete')
                } else {
                  setStepIndex((prev) => prev + 1)
                }
              }}
              className="inline-flex items-center gap-1 border border-[#FF2A2A] bg-[#E50914] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
            >
              <span>{isLastStep ? 'Finish' : 'Next'}</span>
              {!isLastStep && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        </motion.div>
      </div>
    </motion.div>
  )
}

export function OnboardingWalkthrough({ open, onClose }) {
  return (
    <AnimatePresence>
      {open && <OnboardingContent onClose={onClose} />}
    </AnimatePresence>
  )
}
