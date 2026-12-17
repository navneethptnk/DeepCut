import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Check,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  Film,
  Globe,
  Link2,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react'
import {
  deleteSharedList,
  fetchOwnSharedLists,
  normalizeLandingShelves,
  readLegacyLocalBackup,
} from '../services/archiveRepository'
import { useRatingDisplayMode } from '../hooks/useRatingDisplayMode'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { BACKFILL_GENRES, normalizePreferredGenres } from '../utils/backfillGenres'
import { LANGUAGE_OPTIONS, normalizeLanguageCode } from '../utils/languages'
import { setRatingDisplayPreference } from '../utils/ratings'
import { copyShareText } from '../utils/shareLink'
import { DeepCutLoader } from './DeepCutLoader'

const EASE = [0.22, 1, 0.36, 1]

export function SettingsModal({
  section = 'cinema',
  user,
  settings,
  archiveCount,
  gamesCount,
  bucketCount = 0,
  availableSpotlightCategories = [],
  onSaveSettings,
  onExportBackup,
  onImportBackup,
  onMigrateLegacyBackup,
  onClearArchive,
  onRestartOnboarding,
  onLaunchRapidBackfill,
  onOpenMigration,
  onSignOut,
  onClose,
}) {
  const isGames = section === 'games'
  const activeCount = isGames ? gamesCount : archiveCount
  const totalVaultCount = archiveCount + gamesCount + bucketCount

  const [tab, setTab] = useState('account')
  const [tmdbApiKey, setTmdbApiKey] = useState(settings.tmdbApiKey || '')
  const [omdbApiKey, setOmdbApiKey] = useState(settings.omdbApiKey || '')
  const [rawgApiKey, setRawgApiKey] = useState(settings.rawgApiKey || '')
  const [providerMode, setProviderMode] = useState(settings.providerMode || 'auto')
  const [showTmdb, setShowTmdb] = useState(false)
  const [showOmdb, setShowOmdb] = useState(false)
  const [showRawg, setShowRawg] = useState(false)
  const [statusMessage, setStatusMessage] = useState(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [editingLanguages, setEditingLanguages] = useState(false)
  const [sharedLists, setSharedLists] = useState([])
  const [loadingSharedLists, setLoadingSharedLists] = useState(false)
  const [confirmRevokeId, setConfirmRevokeId] = useState(null)
  const fileInputRef = useRef(null)
  const ratingDisplayMode = useRatingDisplayMode()

  const rawPreferredLanguages = settings?.preferredLanguages
  const preferredLanguages = useMemo(
    () =>
      Array.isArray(rawPreferredLanguages)
        ? rawPreferredLanguages.map(normalizeLanguageCode).filter(Boolean)
        : [],
    [rawPreferredLanguages]
  )

  const rawPreferredGenres = settings?.preferredGenres
  const preferredGenres = useMemo(
    () => normalizePreferredGenres(rawPreferredGenres),
    [rawPreferredGenres]
  )
  const [localGenres, setLocalGenres] = useState(() =>
    normalizePreferredGenres(rawPreferredGenres)
  )
  const [syncedGenresKey, setSyncedGenresKey] = useState(() =>
    normalizePreferredGenres(rawPreferredGenres).join(',')
  )
  const nextGenresKey = preferredGenres.join(',')
  if (syncedGenresKey !== nextGenresKey && busyAction !== 'genres') {
    setSyncedGenresKey(nextGenresKey)
    setLocalGenres(preferredGenres)
  }
  const latestGenresRef = useRef(localGenres)
  const genreSaveChainRef = useRef(Promise.resolve())
  const settingsRef = useRef(settings)
  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  const rawLandingShelves = settings?.landingShelves
  const landingShelves = useMemo(
    () => normalizeLandingShelves(rawLandingShelves),
    [rawLandingShelves]
  )

  const legacyBackup = useMemo(() => readLegacyLocalBackup(), [])
  const legacyItemCount =
    legacyBackup.archive.length +
    legacyBackup.gamesArchive.length +
    legacyBackup.bucketList.length +
    legacyBackup.gamesBucketList.length

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'DeepCut Member'
  const avatarUrl = user?.user_metadata?.avatar_url || user?.user_metadata?.picture || ''
  const authProvider = user?.app_metadata?.provider === 'google' ? 'Google' : 'Email'

  useEffect(() => acquireBodyScrollLock(), [])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      const activeEl = document.activeElement
      const tag = activeEl?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        e.preventDefault()
        activeEl.blur()
        return
      }
      if (confirmClear) {
        e.preventDefault()
        setConfirmClear(false)
        return
      }
      if (confirmRevokeId) {
        e.preventDefault()
        setConfirmRevokeId(null)
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose, confirmClear, confirmRevokeId])

  const handleSelectTab = (nextTab) => {
    setTab(nextTab)
    if (nextTab === 'backup' && user?.id) {
      setLoadingSharedLists(true)
      fetchOwnSharedLists(user.id)
        .then((rows) => {
          setSharedLists(rows)
        })
        .catch(() => {})
        .finally(() => {
          setLoadingSharedLists(false)
        })
    }
  }

  const notify = (text, tone = 'success') => {
    setStatusMessage({ text, tone })
  }

  const handleSaveKeys = async (e) => {
    e.preventDefault()
    setBusyAction('keys')
    try {
      await onSaveSettings({
        ...settings,
        tmdbApiKey: tmdbApiKey.trim(),
        omdbApiKey: omdbApiKey.trim(),
        rawgApiKey: rawgApiKey.trim(),
        providerMode,
      })
      notify('API settings synced to your account.')
    } catch (err) {
      notify(err?.message || 'Could not save settings.', 'error')
    } finally {
      setBusyAction('')
    }
  }

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setBusyAction('import')
    try {
      const text = await file.text()
      const counts = await onImportBackup(text)
      notify(
        `Synced ${counts.cinema} cinema, ${counts.games} games & ${counts.bucketList} bucket items.`
      )
    } catch (err) {
      notify(err?.message || 'Failed to import JSON backup.', 'error')
    } finally {
      setBusyAction('')
      e.target.value = ''
    }
  }

  const handleMigrateLegacy = async () => {
    if (!onMigrateLegacyBackup || busyAction) return
    setBusyAction('legacy')
    try {
      const counts = await onMigrateLegacyBackup()
      notify(
        `Migrated ${counts.cinema} cinema, ${counts.games} games & ${counts.bucketList} bucket items to cloud.`
      )
    } catch (err) {
      notify(err?.message || 'Failed to migrate local browser data.', 'error')
    } finally {
      setBusyAction('')
    }
  }

  const handleSignOutClick = async () => {
    if (!onSignOut || busyAction) return
    setBusyAction('signout')
    try {
      await onSignOut()
    } catch (err) {
      notify(err?.message || 'Could not sign out.', 'error')
      setBusyAction('')
    }
  }

  const handleTogglePreferredLanguage = async (code) => {
    if (busyAction) return
    const exists = preferredLanguages.includes(code)
    const next = exists
      ? preferredLanguages.filter((c) => c !== code)
      : [...preferredLanguages, code]
    setBusyAction('languages')
    try {
      await onSaveSettings({
        ...settings,
        preferredLanguages: next,
      })
      notify('Preferred cinema languages updated.')
    } catch (err) {
      notify(err?.message || 'Could not save language preferences.', 'error')
    } finally {
      setBusyAction('')
    }
  }

  const persistPreferredGenres = (nextGenres, successMsg) => {
    latestGenresRef.current = nextGenres
    setLocalGenres(nextGenres)
    setSyncedGenresKey(nextGenres.join(','))
    setBusyAction('genres')
    genreSaveChainRef.current = genreSaveChainRef.current
      .catch(() => {})
      .then(async () => {
        await onSaveSettings({
          ...settingsRef.current,
          preferredGenres: nextGenres,
        })
        notify(successMsg)
      })
      .catch((err) => {
        setLocalGenres(preferredGenres)
        setSyncedGenresKey(preferredGenres.join(','))
        notify(err?.message || 'Could not save genre preferences.', 'error')
      })
      .finally(() => {
        setBusyAction((curr) => (curr === 'genres' ? '' : curr))
      })
  }

  const handleSelectAllGenres = () => {
    if (latestGenresRef.current.length === 0) return
    persistPreferredGenres([], 'Preferred genres set to All.')
  }

  const handleTogglePreferredGenre = (slug) => {
    const current = latestGenresRef.current
    const exists = current.includes(slug)
    const next = exists ? current.filter((g) => g !== slug) : [...current, slug]
    persistPreferredGenres(
      next,
      next.length === 0 ? 'Preferred genres set to All.' : 'Preferred genres updated.'
    )
  }

  const handleUpdateShelves = async (nextShelves) => {
    if (busyAction) return
    const normalized = normalizeLandingShelves(nextShelves)
    setBusyAction('shelves')
    try {
      await onSaveSettings({
        ...settings,
        landingShelves: normalized,
      })
      notify('Landing shelves updated.')
    } catch (err) {
      notify(err?.message || 'Could not save shelf preferences.', 'error')
    } finally {
      setBusyAction('')
    }
  }

  const handleToggleShelfEnabled = (shelfId) => {
    const enabledCount = landingShelves.filter((s) => s.enabled).length
    const target = landingShelves.find((s) => s.id === shelfId)
    if (target?.enabled && enabledCount <= 1) {
      notify('Keep at least 1 shelf enabled on your landing page.', 'error')
      return
    }
    const next = landingShelves.map((s) => (s.id === shelfId ? { ...s, enabled: !s.enabled } : s))
    handleUpdateShelves(next)
  }

  const handleMoveShelf = (index, direction) => {
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= landingShelves.length) return
    const next = [...landingShelves]
    const [moved] = next.splice(index, 1)
    next.splice(targetIdx, 0, moved)
    handleUpdateShelves(next)
  }

  const handleHallOfFameModeChange = (mode) => {
    const next = landingShelves.map((s) => (s.id === 'hall_of_fame' ? { ...s, mode } : s))
    handleUpdateShelves(next)
  }

  const handleSpotlightChange = (value) => {
    const spotlightCategory = value === '__recent__' ? null : value
    const next = landingShelves.map((s) =>
      s.id === 'recent' ? { ...s, spotlightCategory } : s
    )
    handleUpdateShelves(next)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-hidden bg-[#000000]/85 px-2.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:items-center sm:px-6 sm:py-10"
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
        className="flex max-h-full w-full max-w-lg flex-col overflow-hidden border border-[#242424] bg-[#000000] sm:my-auto sm:max-h-[86dvh]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#1A1A1A] px-5 py-4">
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

        <div className="no-scrollbar flex shrink-0 overflow-x-auto border-b border-[#1A1A1A] px-5">
          {[
            { id: 'account', label: 'Account' },
            { id: 'shelves', label: 'Landing Shelves' },
            { id: 'api', label: 'API Keys' },
            { id: 'backup', label: `Backup (${totalVaultCount})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`shrink-0 border-b-2 px-3 py-2.5 text-xs font-semibold ${
                tab === item.id
                  ? 'border-[#FF2A2A] text-white'
                  : 'border-transparent text-[#666666] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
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

          {tab === 'account' ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3.5 border border-[#1A1A1A] bg-[#000000] p-4">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 border border-[#242424] object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#242424] bg-[#0A0A0A] text-[#888888]">
                    <User className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-display text-base font-bold text-white">
                      {displayName}
                    </p>
                    <span className="border border-[#242424] px-1.5 py-0.5 font-mono text-[10px] text-[#888888] uppercase">
                      {authProvider}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#888888]">{user?.email || 'Signed in'}</p>
                </div>
              </div>

              {legacyBackup.hasData && (
                <div className="border border-[#242424] bg-[#000000] p-4">
                  <p className="text-xs font-semibold text-white">
                    Local browser archive detected ({legacyItemCount}{' '}
                    {legacyItemCount === 1 ? 'item' : 'items'})
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#888888]">
                    Import entries saved locally on this browser into your private cloud vault.
                  </p>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleMigrateLegacy}
                    className="mt-3 inline-flex items-center gap-2 border border-[#FF2A2A] bg-[#000000] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#FF2A2A] disabled:opacity-50"
                  >
                    {busyAction === 'legacy' ? (
                      <DeepCutLoader size={14} />
                    ) : (
                      <CloudUpload className="h-3.5 w-3.5 text-[#FF2A2A]" />
                    )}
                    <span>Import Local Browser Data to Cloud</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1A1A1A] bg-[#000000] p-3.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">Score Display Format</p>
                  <p className="mt-0.5 text-[11px] text-[#888888]">
                    Choose how optional scores appear beside verdicts (Letterboxd ★ or IMDb /10).
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {[
                    { id: 'stars', label: 'Stars (4.5★)' },
                    { id: 'ten', label: '10-Point (9/10)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setRatingDisplayPreference(opt.id)
                        notify(
                          opt.id === 'ten'
                            ? 'Scores will display on a 10-point scale (e.g. 9/10).'
                            : 'Scores will display as stars (e.g. 4.5★).'
                        )
                      }}
                      className={`border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        ratingDisplayMode === opt.id
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#242424] bg-[#000000] text-[#888888] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {onOpenMigration && (
                <div className="flex items-center justify-between gap-4 border border-[#1A1A1A] bg-[#000000] p-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
                      <p className="text-xs font-bold text-white">Import / Migrate Vault</p>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#888888]">
                      Bring your Letterboxd, IMDb, or CSV library directly into DeepCut.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenMigration()
                    }}
                    className="shrink-0 border border-[#242424] bg-[#000000] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#FF2A2A]"
                  >
                    Migrate
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1A1A1A] pt-4">
                {onRestartOnboarding ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onRestartOnboarding()
                    }}
                    className="inline-flex items-center gap-1.5 border border-[#242424] bg-[#000000] px-3 py-2 text-xs font-medium text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restart Walkthrough</span>
                  </button>
                ) : (
                  <span className="text-xs text-[#666666]">
                    Synced privately via Supabase RLS
                  </span>
                )}
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleSignOutClick}
                  className="inline-flex items-center gap-1.5 border border-[#2A2A2A] bg-[#000000] px-4 py-2 text-xs font-semibold text-rose-400 transition-colors hover:border-rose-500 hover:text-rose-300 disabled:opacity-50"
                >
                  {busyAction === 'signout' ? (
                    <DeepCutLoader size={14} />
                  ) : (
                    <LogOut className="h-3.5 w-3.5" />
                  )}
                  <span>Sign Out</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 font-mono text-[11px] text-[#555555]">
                <span>DeepCut Beta v1.0.1</span>
                <span>Synced via Supabase RLS</span>
              </div>
            </div>
          ) : tab === 'shelves' ? (
            <div className="space-y-3">
              <p className="text-[11px] leading-relaxed text-[#888888]">
                Customize your landing page shelves (2–3 shelves, up to 15 titles each). Applies
                live across Cinema and Games.
              </p>

              {landingShelves.map((shelf, index) => {
                const title =
                  shelf.id === 'comfort'
                    ? isGames
                      ? 'Comfort & Replayables'
                      : 'Comfort Space'
                    : shelf.id === 'hall_of_fame'
                      ? 'Hall of Fame'
                      : isGames
                        ? 'Recently Played'
                        : 'Recently Logged'

                const enabledCount = landingShelves.filter((s) => s.enabled).length
                const disableOff = shelf.enabled && enabledCount <= 1

                return (
                  <div
                    key={shelf.id}
                    className={`border p-3.5 transition-colors ${
                      shelf.enabled
                        ? 'border-[#242424] bg-[#000000]'
                        : 'border-[#141414] bg-[#050505] opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-[#666666]">
                          0{index + 1}
                        </span>
                        <p className="truncate text-xs font-bold text-white">{title}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={index === 0 || busyAction === 'shelves'}
                          onClick={() => handleMoveShelf(index, -1)}
                          aria-label={`Move ${title} up`}
                          className="flex h-7 w-7 items-center justify-center border border-[#242424] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === landingShelves.length - 1 || busyAction === 'shelves'}
                          onClick={() => handleMoveShelf(index, 1)}
                          aria-label={`Move ${title} down`}
                          className="flex h-7 w-7 items-center justify-center border border-[#242424] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={disableOff || busyAction === 'shelves'}
                          onClick={() => handleToggleShelfEnabled(shelf.id)}
                          aria-pressed={shelf.enabled}
                          className={`border px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-40 ${
                            shelf.enabled
                              ? 'border-[#FF2A2A] bg-[#140505] text-white'
                              : 'border-[#242424] bg-[#000000] text-[#777777] hover:text-white'
                          }`}
                        >
                          {shelf.enabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>

                    {shelf.id === 'hall_of_fame' && (
                      <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#141414] pt-2.5">
                        {[
                          { id: 'manual_favorites', label: 'Favorites Only' },
                          { id: 'favorites_or_perfect', label: 'Favorites + Perfect' },
                        ].map((opt) => {
                          const active = (shelf.mode || 'favorites_or_perfect') === opt.id
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={busyAction === 'shelves'}
                              onClick={() => handleHallOfFameModeChange(opt.id)}
                              className={`border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                active
                                  ? 'border-[#FF2A2A] bg-[#140505] text-white'
                                  : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {shelf.id === 'recent' && (
                      <div className="mt-3 border-t border-[#141414] pt-2.5">
                        <label className="mb-1.5 block font-mono text-[10px] tracking-wider text-[#666666] uppercase">
                          Slot 3 Mode
                        </label>
                        <select
                          value={shelf.spotlightCategory || '__recent__'}
                          disabled={busyAction === 'shelves'}
                          onChange={(e) => handleSpotlightChange(e.target.value)}
                          className="w-full border border-[#242424] bg-[#000000] px-2.5 py-1.5 text-base font-medium text-white focus:border-[#FF2A2A] focus:outline-none sm:text-xs"
                        >
                          <option value="__recent__">
                            {isGames ? 'Recently Played (Default)' : 'Recently Logged (Default)'}
                          </option>
                          {availableSpotlightCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              Spotlight: {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : tab === 'api' ? (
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
                  disabled={busyAction === 'keys'}
                  className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A] disabled:opacity-50"
                >
                  {busyAction === 'keys' ? (
                    <DeepCutLoader size={14} />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Save Keys</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {onLaunchRapidBackfill && (
                <div className="flex items-center justify-between gap-4 border border-[#1A1A1A] bg-[#000000] p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Zap className="h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
                      <p className="text-xs font-bold text-white">Rapid Backfill</p>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#888888]">
                      Quickly tap through popular movies, shows, anime, and games to populate your
                      past archive.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onLaunchRapidBackfill()
                    }}
                    className="shrink-0 border border-[#FF2A2A] bg-[#E50914] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
                  >
                    Launch
                  </button>
                </div>
              )}

              <div className="border border-[#1A1A1A] bg-[#000000] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5 shrink-0 text-[#888888]" />
                      <p className="text-xs font-bold text-white">Preferred Languages</p>
                    </div>
                    <p className="mt-1 text-[11px] text-[#888888]">
                      {preferredLanguages.length > 0
                        ? preferredLanguages
                            .map(
                              (code) =>
                                LANGUAGE_OPTIONS.find((opt) => opt.code === code)?.industry || code
                            )
                            .join(' · ')
                        : 'No cinema languages selected yet'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingLanguages((prev) => !prev)}
                    className="shrink-0 border border-[#242424] bg-[#000000] px-3 py-1.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                  >
                    {editingLanguages ? 'Done' : 'Edit'}
                  </button>
                </div>

                {editingLanguages && (
                  <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#1A1A1A] pt-3">
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const active = preferredLanguages.includes(opt.code)
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          disabled={busyAction === 'languages'}
                          onClick={() => handleTogglePreferredLanguage(opt.code)}
                          className={`flex items-center justify-between border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#FF2A2A] bg-[#140505] text-white'
                              : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                          }`}
                        >
                          <span className="truncate">
                            {opt.language} · {opt.industry}
                          </span>
                          {active && <Check className="h-3 w-3 shrink-0 text-[#FF2A2A]" />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="border border-[#1A1A1A] bg-[#000000] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Film className="h-3.5 w-3.5 shrink-0 text-[#888888]" />
                      <p className="text-xs font-bold text-white">
                        Preferred Genres (Rapid Backfill)
                      </p>
                    </div>
                    <p className="mt-1 text-[11px] text-[#888888]">
                      {localGenres.length === 0
                        ? 'All Genres'
                        : localGenres
                            .map(
                              (slug) =>
                                BACKFILL_GENRES.find((g) => g.id === slug)?.label || slug
                            )
                            .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#1A1A1A] pt-3">
                  <button
                    type="button"
                    aria-pressed={localGenres.length === 0}
                    onClick={handleSelectAllGenres}
                    className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      localGenres.length === 0
                        ? 'border-[#FF2A2A] bg-[#140505] text-white'
                        : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  {BACKFILL_GENRES.map((genre) => {
                    const active = localGenres.includes(genre.id)
                    return (
                      <button
                        key={genre.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleTogglePreferredGenre(genre.id)}
                        className={`border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                        }`}
                      >
                        {genre.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {onOpenMigration && (
                <div className="flex items-center justify-between gap-4 border border-[#1A1A1A] bg-[#000000] p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
                      <p className="text-xs font-bold text-white">
                        Migrate from Letterboxd, IMDb &amp; More
                      </p>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#888888]">
                      Transfer years of watched films, ratings, reviews, watchlist &amp; lists into
                      DeepCut in one go.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenMigration()
                    }}
                    className="shrink-0 border border-[#FF2A2A] bg-[#E50914] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
                  >
                    Migrate
                  </button>
                </div>
              )}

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
                  disabled={Boolean(busyAction)}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 border border-[#2A2A2A] bg-[#000000] px-4 py-3 text-xs font-semibold text-white hover:border-[#FF2A2A] disabled:opacity-50"
                >
                  {busyAction === 'import' ? (
                    <DeepCutLoader size={16} />
                  ) : (
                    <Upload className="h-4 w-4 text-sky-400" />
                  )}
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

              {legacyBackup.hasData && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleMigrateLegacy}
                  className="flex w-full items-center justify-center gap-2 border border-[#242424] bg-[#000000] px-4 py-2.5 text-xs font-semibold text-[#E5E5E5] transition-colors hover:border-[#FF2A2A] hover:text-white disabled:opacity-50"
                >
                  {busyAction === 'legacy' ? (
                    <DeepCutLoader size={14} />
                  ) : (
                    <CloudUpload className="h-3.5 w-3.5 text-[#FF2A2A]" />
                  )}
                  <span>Import Local Browser Data to Cloud ({legacyItemCount})</span>
                </button>
              )}

              {(loadingSharedLists || sharedLists.length > 0) && (
                <div className="border border-[#1A1A1A] bg-[#000000] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link2 className="h-3.5 w-3.5 text-[#FF2A2A]" />
                      <p className="text-xs font-bold text-white">
                        Shared List Links ({sharedLists.length})
                      </p>
                    </div>
                    {loadingSharedLists && <DeepCutLoader size={14} />}
                  </div>

                  {sharedLists.length > 0 && (
                    <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto">
                      {sharedLists.map((entry) => {
                        const shareUrl = `${window.location.origin}/?list=${entry.slug}`
                        return (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 border border-[#141414] bg-[#000000] px-3 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-white">
                                {entry.title}
                              </p>
                              <p className="truncate font-mono text-[10px] text-[#777777]">
                                {entry.section.toUpperCase()} · {entry.itemCount} titles · ?list=
                                {entry.slug}
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await copyShareText(shareUrl)
                                    notify('Copied share list link.')
                                  } catch {
                                    notify('Could not copy link.', 'error')
                                  }
                                }}
                                className="border border-[#242424] px-2 py-1 text-[10px] font-semibold text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white"
                              >
                                Copy
                              </button>

                              {confirmRevokeId !== entry.id ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeId(entry.id)}
                                  className="border border-[#242424] px-2 py-1 text-[10px] font-semibold text-rose-400 hover:border-rose-500"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyAction === `revoke-${entry.id}`}
                                    onClick={async () => {
                                      setBusyAction(`revoke-${entry.id}`)
                                      try {
                                        await deleteSharedList(user.id, entry.id)
                                        setSharedLists((prev) =>
                                          prev.filter((row) => row.id !== entry.id)
                                        )
                                        setConfirmRevokeId(null)
                                        notify('Shared link revoked.')
                                      } catch (err) {
                                        notify(
                                          err?.message || 'Could not revoke shared link.',
                                          'error'
                                        )
                                      } finally {
                                        setBusyAction('')
                                      }
                                    }}
                                    className="border border-rose-500 bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRevokeId(null)}
                                    className="px-1.5 py-1 text-[10px] text-[#888888] hover:text-white"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeCount > 0 && (
                <div className="flex items-center justify-between gap-3 border border-[#1A1A1A] bg-[#000000] px-4 py-3">
                  <span className="text-xs text-[#666666]">
                    {isGames
                      ? `${gamesCount} ${gamesCount === 1 ? 'game' : 'games'} in cloud`
                      : `${archiveCount} ${archiveCount === 1 ? 'title' : 'titles'} in cloud`}
                  </span>

                  {!confirmClear ? (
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
                        disabled={Boolean(busyAction)}
                        onClick={async () => {
                          setBusyAction('clear')
                          try {
                            await onClearArchive()
                            setConfirmClear(false)
                            notify(isGames ? 'Games archive cleared.' : 'Cinema archive cleared.')
                          } catch (err) {
                            notify(err?.message || 'Failed to clear archive.', 'error')
                          } finally {
                            setBusyAction('')
                          }
                        }}
                        className="border border-rose-500 bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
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
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
