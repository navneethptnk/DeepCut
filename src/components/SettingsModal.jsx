import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Download, Eye, EyeOff, Trash2, Upload, X } from 'lucide-react'

const EASE = [0.22, 1, 0.36, 1]

export function SettingsModal({
  section = 'cinema',
  settings,
  archiveCount,
  gamesCount,
  onSaveSettings,
  onExportBackup,
  onImportBackup,
  onLoadSamples,
  onClearArchive,
  onClose,
}) {
  const isGames = section === 'games'
  const activeCount = isGames ? gamesCount : archiveCount

  const [tab, setTab] = useState('api')
  const [tmdbApiKey, setTmdbApiKey] = useState(settings.tmdbApiKey || '')
  const [omdbApiKey, setOmdbApiKey] = useState(settings.omdbApiKey || '')
  const [rawgApiKey, setRawgApiKey] = useState(settings.rawgApiKey || '')
  const [providerMode, setProviderMode] = useState(settings.providerMode || 'auto')
  const [showTmdb, setShowTmdb] = useState(false)
  const [showOmdb, setShowOmdb] = useState(false)
  const [showRawg, setShowRawg] = useState(false)
  const [statusMessage, setStatusMessage] = useState(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const fileInputRef = useRef(null)

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const notify = (text, tone = 'success') => {
    setStatusMessage({ text, tone })
  }

  const handleSaveKeys = (e) => {
    e.preventDefault()
    onSaveSettings({
      tmdbApiKey: tmdbApiKey.trim(),
      omdbApiKey: omdbApiKey.trim(),
      rawgApiKey: rawgApiKey.trim(),
      providerMode,
    })
    notify('API settings saved.')
  }

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const counts = onImportBackup(text)
      notify(`Restored ${counts.cinema} cinema & ${counts.games} game entries.`)
    } catch (err) {
      notify(err?.message || 'Failed to import JSON backup.', 'error')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#000000]/85 px-3 py-6 sm:px-6 sm:py-10"
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.28, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="my-auto w-full max-w-lg border border-[#242424] bg-[#000000]"
      >
        <div className="flex items-center justify-between border-b border-[#1A1A1A] px-5 py-4">
          <h2 className="font-display text-lg font-bold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-[#2A2A2A] bg-[#000000] text-[#B3B3B3] hover:border-[#FF2A2A] hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-[#1A1A1A] px-5">
          <button
            type="button"
            onClick={() => setTab('api')}
            className={`border-b-2 px-3 py-2.5 text-xs font-semibold ${
              tab === 'api'
                ? 'border-[#FF2A2A] text-white'
                : 'border-transparent text-[#666666] hover:text-white'
            }`}
          >
            API Keys
          </button>
          <button
            type="button"
            onClick={() => setTab('backup')}
            className={`border-b-2 px-3 py-2.5 text-xs font-semibold ${
              tab === 'backup'
                ? 'border-[#FF2A2A] text-white'
                : 'border-transparent text-[#666666] hover:text-white'
            }`}
          >
            Backup &amp; Vault ({archiveCount + gamesCount})
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {statusMessage && (
            <div
              className={`mb-4 border px-3.5 py-2 text-xs font-medium ${
                statusMessage.tone === 'error'
                  ? 'border-rose-500 bg-[#000000] text-rose-300'
                  : 'border-emerald-500 bg-[#000000] text-emerald-300'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {tab === 'api' ? (
            <form onSubmit={handleSaveKeys} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                  TMDB v3 API Key (Movies &amp; TV)
                </label>
                <div className="relative">
                  <input
                    type={showTmdb ? 'text' : 'password'}
                    value={tmdbApiKey}
                    onChange={(e) => setTmdbApiKey(e.target.value)}
                    placeholder="Optional — unlocks TMDB backdrops"
                    className="w-full border border-[#2A2A2A] bg-[#000000] py-2 pr-10 pl-3 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTmdb((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#777777] hover:text-white"
                    aria-label="Toggle TMDB key visibility"
                  >
                    {showTmdb ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                  OMDb API Key (Movies &amp; TV Fallback)
                </label>
                <div className="relative">
                  <input
                    type={showOmdb ? 'text' : 'password'}
                    value={omdbApiKey}
                    onChange={(e) => setOmdbApiKey(e.target.value)}
                    placeholder="Optional fallback"
                    className="w-full border border-[#2A2A2A] bg-[#000000] py-2 pr-10 pl-3 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOmdb((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#777777] hover:text-white"
                    aria-label="Toggle OMDb key visibility"
                  >
                    {showOmdb ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                  RAWG API Key (Optional for Games)
                </label>
                <div className="relative">
                  <input
                    type={showRawg ? 'text' : 'password'}
                    value={rawgApiKey}
                    onChange={(e) => setRawgApiKey(e.target.value)}
                    placeholder="Optional — PC, PS5 & Xbox metadata"
                    className="w-full border border-[#2A2A2A] bg-[#000000] py-2 pr-10 pl-3 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRawg((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#777777] hover:text-white"
                    aria-label="Toggle RAWG key visibility"
                  >
                    {showRawg ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'auto', label: 'Auto' },
                  { id: 'tmdb', label: 'TMDB' },
                  { id: 'omdb', label: 'OMDb' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setProviderMode(opt.id)}
                    className={`border px-3 py-2 text-xs font-medium ${
                      providerMode === opt.id
                        ? 'border-[#FF2A2A] bg-[#000000] text-white'
                        : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <p className="text-[11px] leading-relaxed text-[#666666]">
                Zero-key search for Movies/TV, Anime (AniList), and PC/PS5/Xbox Games (Steam +
                Wikidata) is built in automatically.
              </p>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Save Keys</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    onExportBackup()
                    notify('Exported full Cinema + Games JSON backup.')
                  }}
                  className="flex items-center justify-center gap-2 border border-[#2A2A2A] bg-[#000000] px-4 py-3 text-xs font-semibold text-white hover:border-[#FF2A2A]"
                >
                  <Download className="h-4 w-4 text-emerald-400" />
                  <span>Export JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 border border-[#2A2A2A] bg-[#000000] px-4 py-3 text-xs font-semibold text-white hover:border-[#FF2A2A]"
                >
                  <Upload className="h-4 w-4 text-sky-400" />
                  <span>Import JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1A1A1A] bg-[#000000] px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    onLoadSamples()
                    notify(isGames ? 'Sample games loaded.' : 'Sample suggestions loaded.')
                  }}
                  className="text-xs font-medium text-[#D4D4D4] hover:text-white hover:underline"
                >
                  {isGames ? 'Load sample games' : 'Load sample suggestions'}
                </button>

                {activeCount > 0 &&
                  (!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isGames ? 'Clear Games' : 'Clear Cinema'}</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearArchive()
                          setConfirmClear(false)
                          notify(isGames ? 'Games archive cleared.' : 'Cinema archive cleared.')
                        }}
                        className="border border-rose-500 bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="text-xs text-[#888888] hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
