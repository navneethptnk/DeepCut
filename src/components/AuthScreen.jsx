import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Lock, Mail } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../services/supabaseClient'
import { replaceHistoryUrlPreservingState } from '../utils/backNavigation'
import { DeepCutLoader } from './DeepCutLoader'

const EASE = [0.22, 1, 0.36, 1]

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  )
}

function readOAuthErrorFromUrl() {
  if (typeof window === 'undefined') return ''
  const searchParams = new URLSearchParams(window.location.search)
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash
  const hashParams = new URLSearchParams(hashRaw)

  const errDesc =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error')

  return errDesc ? errDesc.trim() : ''
}

export function AuthScreen() {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [googleLoading, setGoogleLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(() => readOAuthErrorFromUrl())
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    document.title = 'DeepCut — Sign In'
    if (typeof window === 'undefined') return
    const search = new URLSearchParams(window.location.search)
    const hashRaw = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash
    const hash = new URLSearchParams(hashRaw)
    const hasErr =
      search.has('error') ||
      search.has('error_description') ||
      hash.has('error') ||
      hash.has('error_description')
    if (hasErr) {
      search.delete('error')
      search.delete('error_description')
      const nextSearch = search.toString()
      replaceHistoryUrlPreservingState(
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
      )
    }
  }, [])

  const handleGoogleSignIn = async () => {
    if (!supabase || googleLoading || submitting) return
    setErrorMsg('')
    setStatusMsg('')
    setGoogleLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      })
      if (error) throw error
    } catch (err) {
      setErrorMsg(err?.message || 'Could not start Google sign-in.')
      setGoogleLoading(false)
    }
  }

  const handleEmailSubmit = async (e) => {
    e.preventDefault()
    if (!supabase || submitting || googleLoading) return
    setErrorMsg('')
    setStatusMsg('')
    setSubmitting(true)

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        })
        if (error) throw error
        if (!data.session) {
          setStatusMsg('Account created. Check your email inbox to confirm before signing in.')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Authentication failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[#000000] px-4 pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] text-white">
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full select-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="auth-blueprint-grid" width="52" height="52" patternUnits="userSpaceOnUse">
            <path
              d="M 52 0.5 L 0.5 0.5 0.5 52"
              fill="none"
              stroke="#6EA6C0"
              strokeOpacity="0.28"
              strokeWidth="1"
            />
          </pattern>

          <pattern
            id="auth-halftone-dark"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="#080808" />
            <circle cx="3" cy="3" r="1.15" fill="#E8380D" fillOpacity="0.48" />
          </pattern>

          <pattern
            id="auth-halftone-red"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="#E8380D" />
            <circle cx="3" cy="3" r="1.25" fill="#080808" fillOpacity="0.82" />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="#000000" />
        <rect width="100%" height="100%" fill="url(#auth-blueprint-grid)" />

        <svg x="50%" y="50%" overflow="visible">
          <g transform="rotate(-10.5)">
            <rect x="-1800" y="-38" width="3600" height="76" fill="url(#auth-halftone-dark)" />
            <rect x="-260" y="-38" width="520" height="76" fill="url(#auth-halftone-red)" />
            <rect x="-1800" y="0" width="1540" height="22" fill="url(#auth-halftone-red)" />
            <rect x="260" y="-22" width="1540" height="22" fill="url(#auth-halftone-red)" />
            <rect x="-260" y="-11" width="520" height="22" fill="url(#auth-halftone-dark)" />
            <rect x="-1800" y="-4" width="1540" height="8" fill="#060606" fillOpacity="0.85" />
            <rect x="260" y="-4" width="1540" height="8" fill="#060606" fillOpacity="0.85" />
          </g>
        </svg>
      </svg>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE }}
        className="relative z-10 my-auto w-full max-w-md border border-[#1A1A1A] bg-[#000000] p-6 sm:p-8"
      >
        <div className="flex items-center gap-2.5">
          <img
            src="/deepcut-logo.png"
            alt="DeepCut logo"
            className="h-7 w-auto object-contain"
          />
          <span className="font-brand text-xl font-normal text-white uppercase">DEEPCUT</span>
        </div>

        <h1 className="mt-6 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Your personal cinema &amp; game vault
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#888888] sm:text-sm">
          Sign in to sync your watched movies, shows, anime, PC/console games, and bucket list.
        </p>

        {!isSupabaseConfigured && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2 border border-rose-500 bg-[#000000] px-3.5 py-2.5 text-xs text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Supabase environment variables (`VITE_SUPABASE_URL` and
              `VITE_SUPABASE_PUBLISHABLE_KEY`) are missing.
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2 border border-rose-500 bg-[#000000] px-3.5 py-2.5 text-xs text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2 border border-emerald-500 bg-[#000000] px-3.5 py-2.5 text-xs text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <button
          type="button"
          disabled={!isSupabaseConfigured || googleLoading || submitting}
          onClick={handleGoogleSignIn}
          className="mt-6 flex w-full items-center justify-center gap-2.5 border border-white bg-white px-4 py-3 text-sm font-bold text-black transition-colors duration-150 hover:border-[#FF2A2A] hover:bg-[#FF2A2A] hover:text-white disabled:opacity-50"
        >
          {googleLoading ? (
            <DeepCutLoader size={16} />
          ) : (
            <GoogleIcon />
          )}
          <span>{googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}</span>
        </button>

        <div className="my-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-[#1A1A1A]" />
          <span className="font-mono text-[10px] tracking-[0.16em] text-[#555555] uppercase">
            OR
          </span>
          <span className="h-px flex-1 bg-[#1A1A1A]" />
        </div>

        <div role="tablist" aria-label="Authentication mode" className="flex border-b border-[#1A1A1A]">
          {[
            { id: 'signin', label: 'Sign In' },
            { id: 'signup', label: 'Create Account' },
          ].map((tab) => {
            const active = mode === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(tab.id)
                  setErrorMsg('')
                  setStatusMsg('')
                }}
                className={`relative flex-1 py-2.5 text-xs font-semibold transition-colors ${
                  active ? 'text-white' : 'text-[#666666] hover:text-white'
                }`}
              >
                {tab.label}
                {active && (
                  <motion.span
                    layoutId="auth-mode-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#FF2A2A]"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.form
            key={mode}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: EASE }}
            onSubmit={handleEmailSubmit}
            className="mt-5 space-y-4"
          >
            <div>
              <label htmlFor="auth-email-input" className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#666666]" />
                <input
                  id="auth-email-input"
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-[#2A2A2A] bg-[#000000] py-2.5 pr-3 pl-9 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password-input" className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#666666]" />
                <input
                  id="auth-password-input"
                  required
                  minLength={6}
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full border border-[#2A2A2A] bg-[#000000] py-2.5 pr-3 pl-9 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!isSupabaseConfigured || submitting || googleLoading}
              className="flex w-full items-center justify-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-4 py-2.5 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#FF2A2A] disabled:opacity-50"
            >
              {submitting && <DeepCutLoader size={16} />}
              <span>{mode === 'signup' ? 'Create Account' : 'Sign In'}</span>
            </button>
          </motion.form>
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
