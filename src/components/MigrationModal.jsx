import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRightLeft,
  Check,
  FileArchive,
  Film,
  Gamepad2,
  Heart,
  ListMusic,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react'
import { useRatingDisplayMode } from '../hooks/useRatingDisplayMode'
import {
  fetchLetterboxdRssImport,
  parseMigrationFiles,
  partitionMigrationAgainstExisting,
} from '../services/vaultMigration'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { formatVerdictWithRating, getRatingTier } from '../utils/ratings'
import { DeepCutLoader } from './DeepCutLoader'

const EASE = [0.22, 1, 0.36, 1]

export function MigrationModal({
  userId,
  archive = [],
  gamesArchive = [],
  bucketList = [],
  gamesBucketList = [],
  onExecuteMigration,
  onClose,
}) {
  const [mode, setMode] = useState('file') // 'file' | 'letterboxd_user'
  const [step, setStep] = useState('select') // 'select' | 'preview' | 'migrating' | 'done'
  const [defaultUnratedTier, setDefaultUnratedTier] = useState('go_for_it')
  const [duplicateMode, setDuplicateMode] = useState('skip') // 'skip' | 'merge'
  const [usernameInput, setUsernameInput] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const [parsed, setParsed] = useState(null)
  const [selectedPlaylistIds, setSelectedPlaylistIds] = useState([])
  const [progress, setProgress] = useState({ phase: 'Preparing transfer…', done: 0, total: 1 })
  const [transferResult, setTransferResult] = useState(null)

  const fileInputRef = useRef(null)
  const selectedFilesRef = useRef(null)
  const ratingDisplayMode = useRatingDisplayMode()

  useEffect(() => acquireBodyScrollLock(), [])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && step !== 'migrating') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose, step])

  const partitioned = useMemo(() => {
    if (!parsed) return null
    return partitionMigrationAgainstExisting(parsed, {
      archive,
      gamesArchive,
      bucketList,
      gamesBucketList,
    })
  }, [parsed, archive, gamesArchive, bucketList, gamesBucketList])

  const summaryCounts = useMemo(() => {
    if (!partitioned || !parsed) return null
    const countPart = (p) =>
      duplicateMode === 'merge' ? p.fresh.length + p.duplicates.length : p.fresh.length

    const cinemaArchiveCount = countPart(partitioned.cinemaArchive)
    const cinemaBucketCount = countPart(partitioned.cinemaBucket)
    const gamesArchiveCount = countPart(partitioned.gamesArchive)
    const gamesBucketCount = countPart(partitioned.gamesBucket)
    const totalToTransfer =
      cinemaArchiveCount + cinemaBucketCount + gamesArchiveCount + gamesBucketCount
    const totalDuplicates =
      partitioned.cinemaArchive.duplicates.length +
      partitioned.cinemaBucket.duplicates.length +
      partitioned.gamesArchive.duplicates.length +
      partitioned.gamesBucket.duplicates.length

    return {
      cinemaArchiveCount,
      cinemaBucketCount,
      gamesArchiveCount,
      gamesBucketCount,
      totalToTransfer,
      totalDuplicates,
    }
  }, [partitioned, parsed, duplicateMode])

  const previewRows = useMemo(() => {
    if (!partitioned) return []
    const rows = []
    const pushBucket = (part, label, targetType) => {
      const list =
        duplicateMode === 'merge'
          ? [...part.fresh, ...part.duplicates.map((d) => d.merged)]
          : part.fresh
      for (const item of list) {
        rows.push({ item, vaultLabel: label, targetType })
      }
    }
    pushBucket(partitioned.cinemaArchive, 'Cinema Archive', 'archive')
    pushBucket(partitioned.cinemaBucket, 'Cinema Bucket List', 'bucket')
    pushBucket(partitioned.gamesArchive, 'Games Archive', 'archive')
    pushBucket(partitioned.gamesBucket, 'Games Bucket List', 'bucket')
    return rows
  }, [partitioned, duplicateMode])

  const handleFilesSelected = async (fileList, overrideTier = defaultUnratedTier) => {
    if (!fileList || fileList.length === 0) return
    selectedFilesRef.current = fileList
    setErrorMsg('')
    setParsing(true)
    try {
      const result = await parseMigrationFiles(fileList, { defaultUnratedTier: overrideTier })
      setParsed(result)
      setSelectedPlaylistIds((result.playlists || []).map((p) => p.id))
      setStep('preview')
    } catch (err) {
      setErrorMsg(err?.message || 'Could not parse export file.')
    } finally {
      setParsing(false)
    }
  }

  const handleUsernameSync = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setParsing(true)
    try {
      const result = await fetchLetterboxdRssImport(usernameInput, { defaultUnratedTier })
      selectedFilesRef.current = null
      setParsed(result)
      setSelectedPlaylistIds([])
      setStep('preview')
    } catch (err) {
      setErrorMsg(err?.message || 'Could not fetch Letterboxd RSS feed.')
    } finally {
      setParsing(false)
    }
  }

  const handleDefaultTierChange = async (nextTier) => {
    setDefaultUnratedTier(nextTier)
    if (step === 'preview' && selectedFilesRef.current) {
      await handleFilesSelected(selectedFilesRef.current, nextTier)
    }
  }

  const handleStartTransfer = async () => {
    if (!parsed || !partitioned || !userId) return
    setErrorMsg('')
    setStep('migrating')
    setProgress({ phase: 'Preparing transfer…', done: 0, total: Math.max(1, summaryCounts?.totalToTransfer || 1) })
    try {
      const result = await onExecuteMigration({
        parsed,
        partitioned,
        duplicateMode,
        selectedPlaylistIds,
        onProgress: setProgress,
      })
      setTransferResult(result)
      setStep('done')
    } catch (err) {
      setErrorMsg(err?.message || 'Migration failed while syncing to cloud.')
      setStep('preview')
    }
  }

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      onClick={() => {
        if (step !== 'migrating') onClose()
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-hidden bg-[#000000]/85 px-2.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:items-center sm:px-6 sm:py-10"
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.26, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Migrate to DeepCut"
        className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden border border-[#242424] bg-[#000000] sm:my-auto sm:max-h-[88dvh]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1A1A1A] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 shrink-0 text-[#FF2A2A]" />
              <h2 className="truncate font-display text-base font-extrabold tracking-wide text-white uppercase sm:text-lg">
                Migrate to DeepCut
              </h2>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#888888]">
              Transfer your history, ratings, reviews, watchlist & lists from Letterboxd, IMDb & more.
            </p>
          </div>
          {step !== 'migrating' && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close migration wizard"
              className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#2A2A2A] bg-[#000000] text-[#B3B3B3] hover:border-[#FF2A2A] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {errorMsg && (
            <div className="mb-4 border border-rose-500 bg-[#000000] px-3.5 py-2.5 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {step === 'select' && (
            <div className="space-y-5">
              {/* Source Method Switcher */}
              <div className="grid grid-cols-2 border border-[#1A1A1A] bg-[#000000]">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('')
                    setMode('file')
                  }}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                    mode === 'file'
                      ? 'bg-[#FF2A2A] text-white'
                      : 'bg-[#000000] text-[#888888] hover:text-white'
                  }`}
                >
                  <FileArchive className="h-3.5 w-3.5" />
                  <span>Upload Export (.zip / .csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('')
                    setMode('letterboxd_user')
                  }}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                    mode === 'letterboxd_user'
                      ? 'bg-[#FF2A2A] text-white'
                      : 'bg-[#000000] text-[#888888] hover:text-white'
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  <span>Letterboxd @Username</span>
                </button>
              </div>

              {mode === 'file' ? (
                <>
                  {/* Supported Platforms Guide */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="border border-[#1A1A1A] bg-[#050505] p-3">
                      <div className="flex items-center gap-1.5">
                        <Film className="h-3.5 w-3.5 text-[#FF2A2A]" />
                        <p className="text-xs font-bold text-white">Letterboxd</p>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#888888]">
                        Go to <span className="text-[#CCCCCC]">letterboxd.com/settings/data</span> →
                        Export Your Data → drop the <span className="text-white">.zip</span> directly
                        here. Transfers watched, ratings, reviews, likes, watchlist & lists.
                      </p>
                    </div>

                    <div className="border border-[#1A1A1A] bg-[#050505] p-3">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                        <p className="text-xs font-bold text-white">IMDb</p>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#888888]">
                        Export your IMDb <span className="text-white">ratings.csv</span> or{' '}
                        <span className="text-white">watchlist.csv</span>. Auto-routes movies, TV
                        series, and games with instant IMDb posters.
                      </p>
                    </div>

                    <div className="border border-[#1A1A1A] bg-[#050505] p-3">
                      <div className="flex items-center gap-1.5">
                        <Gamepad2 className="h-3.5 w-3.5 text-sky-400" />
                        <p className="text-xs font-bold text-white">Trakt / Backloggd / CSV</p>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#888888]">
                        Drop CSV/TSV exports from Trakt, Serializd, Backloggd, Notion, or Sheets.
                        Auto-maps titles, years, ratings, dates & notes.
                      </p>
                    </div>
                  </div>

                  {/* Dropzone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragActive(true)
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDragActive(false)
                      if (e.dataTransfer?.files?.length) {
                        handleFilesSelected(e.dataTransfer.files)
                      }
                    }}
                    className={`flex flex-col items-center justify-center border border-dashed px-6 py-10 text-center transition-colors ${
                      dragActive
                        ? 'border-[#FF2A2A] bg-[#140505]'
                        : 'border-[#2A2A2A] bg-[#050505] hover:border-[#444444]'
                    }`}
                  >
                    {parsing ? (
                      <div className="flex flex-col items-center gap-3">
                        <DeepCutLoader size={28} />
                        <p className="text-xs font-medium text-[#CCCCCC]">
                          Reading & mapping your export…
                        </p>
                      </div>
                    ) : (
                      <>
                        <Upload className="h-7 w-7 text-[#FF2A2A]" />
                        <p className="mt-3 text-sm font-bold text-white">
                          Drop your Letterboxd .zip or .csv files here
                        </p>
                        <p className="mt-1 text-xs text-[#777777]">
                          You can select one .zip archive or multiple .csv files at once
                        </p>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="mt-4 border border-[#FF2A2A] bg-[#E50914] px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
                        >
                          Choose Files
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept=".zip,.csv,.tsv,.txt,.json,application/zip,text/csv,application/json"
                          onChange={(e) => {
                            if (e.target.files?.length) {
                              handleFilesSelected(e.target.files)
                            }
                            e.target.value = ''
                          }}
                          className="hidden"
                        />
                      </>
                    )}
                  </div>

                  {/* Unrated Default Verdict */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1A1A1A] bg-[#000000] px-4 py-3">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        Default verdict for unrated watched titles
                      </p>
                      <p className="text-[11px] text-[#777777]">
                        Applied to entries logged without a star rating (e.g. watched.csv)
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {[
                        { id: 'go_for_it', label: 'Go For It' },
                        { id: 'timepass', label: 'Timepass' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDefaultUnratedTier(opt.id)}
                          className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            defaultUnratedTier === opt.id
                              ? 'border-[#FF2A2A] bg-[#140505] text-white'
                              : 'border-[#242424] bg-[#000000] text-[#888888] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <form onSubmit={handleUsernameSync} className="space-y-4">
                  <div className="border border-[#1A1A1A] bg-[#050505] p-4">
                    <p className="text-xs font-bold text-white">Quick-Sync Letterboxd Public Diary</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#888888]">
                      Enter your Letterboxd username or profile URL to pull your latest ~50 diary
                      logs, ratings, reviews, and TMDB matches instantly. For your complete
                      multi-year history, watchlist, and lists, use{' '}
                      <button
                        type="button"
                        onClick={() => setMode('file')}
                        className="font-semibold text-white underline hover:text-[#FF2A2A]"
                      >
                        Upload Export (.zip)
                      </button>
                      .
                    </p>

                    <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                      <input
                        type="text"
                        value={usernameInput}
                        onChange={(e) => setUsernameInput(e.target.value)}
                        placeholder="e.g. johndoe or https://letterboxd.com/johndoe"
                        className="flex-1 border border-[#2A2A2A] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={parsing || !usernameInput.trim()}
                        className="inline-flex items-center justify-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A] disabled:opacity-50"
                      >
                        {parsing ? <DeepCutLoader size={14} /> : <ArrowRightLeft className="h-3.5 w-3.5" />}
                        <span>Fetch Diary</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {step === 'preview' && parsed && partitioned && summaryCounts && (
            <div className="space-y-5">
              {/* Detected Sources */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-[#777777] uppercase">
                  Detected:
                </span>
                {parsed.sources.map((src) => (
                  <span
                    key={src}
                    className="border border-[#242424] bg-[#080808] px-2 py-0.5 font-mono text-[10px] text-[#CCCCCC]"
                  >
                    {src}
                  </span>
                ))}
              </div>

              {/* Summary Grid */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="border border-[#1A1A1A] bg-[#050505] p-3">
                  <p className="font-mono text-[10px] text-[#777777] uppercase">Cinema Archive</p>
                  <p className="mt-1 font-display text-xl font-extrabold text-white">
                    {summaryCounts.cinemaArchiveCount}
                  </p>
                </div>
                <div className="border border-[#1A1A1A] bg-[#050505] p-3">
                  <p className="font-mono text-[10px] text-[#777777] uppercase">Bucket List</p>
                  <p className="mt-1 font-display text-xl font-extrabold text-white">
                    {summaryCounts.cinemaBucketCount}
                  </p>
                </div>
                <div className="border border-[#1A1A1A] bg-[#050505] p-3">
                  <p className="font-mono text-[10px] text-[#777777] uppercase">Games Vault</p>
                  <p className="mt-1 font-display text-xl font-extrabold text-white">
                    {summaryCounts.gamesArchiveCount + summaryCounts.gamesBucketCount}
                  </p>
                </div>
                <div className="border border-[#1A1A1A] bg-[#050505] p-3">
                  <p className="font-mono text-[10px] text-[#777777] uppercase">Lists / Skipped</p>
                  <p className="mt-1 font-display text-xl font-extrabold text-white">
                    {selectedPlaylistIds.length}
                    <span className="ml-1.5 text-xs font-normal text-[#777777]">
                      ({summaryCounts.totalDuplicates} dup)
                    </span>
                  </p>
                </div>
              </div>

              {/* Mapping & Duplicate Options */}
              <div className="space-y-2.5 border border-[#1A1A1A] bg-[#000000] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Already in DeepCut ({summaryCounts.totalDuplicates})
                  </span>
                  <div className="flex gap-1.5">
                    {[
                      { id: 'skip', label: 'Skip Duplicates' },
                      { id: 'merge', label: 'Update Ratings & Notes' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDuplicateMode(opt.id)}
                        className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          duplicateMode === opt.id
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#242424] bg-[#000000] text-[#888888] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {mode === 'file' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#141414] pt-2.5">
                    <span className="text-xs font-semibold text-white">Unrated default verdict</span>
                    <div className="flex gap-1.5">
                      {[
                        { id: 'go_for_it', label: 'Go For It' },
                        { id: 'timepass', label: 'Timepass' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleDefaultTierChange(opt.id)}
                          className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            defaultUnratedTier === opt.id
                              ? 'border-[#FF2A2A] bg-[#140505] text-white'
                              : 'border-[#242424] bg-[#000000] text-[#888888] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Letterboxd Lists -> Playlists */}
              {parsed.playlists?.length > 0 && (
                <div className="border border-[#1A1A1A] bg-[#000000] p-4">
                  <div className="flex items-center gap-2">
                    <ListMusic className="h-3.5 w-3.5 text-[#FF2A2A]" />
                    <p className="text-xs font-bold text-white">
                      Import Custom Lists as DeepCut Playlists ({parsed.playlists.length})
                    </p>
                  </div>
                  <div className="mt-2.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                    {parsed.playlists.map((pl) => {
                      const active = selectedPlaylistIds.includes(pl.id)
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() =>
                            setSelectedPlaylistIds((prev) =>
                              prev.includes(pl.id)
                                ? prev.filter((id) => id !== pl.id)
                                : [...prev, pl.id]
                            )
                          }
                          className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#FF2A2A] bg-[#140505] text-white'
                              : 'border-[#1A1A1A] bg-[#000000] text-[#777777] hover:text-white'
                          }`}
                        >
                          {active && <Check className="h-3 w-3 text-[#FF2A2A]" />}
                          <span>{pl.name}</span>
                          <span className="font-mono text-[10px] text-[#777777]">
                            ({pl.items.length})
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Preview Items List */}
              <div className="border border-[#1A1A1A] bg-[#000000]">
                <div className="flex items-center justify-between border-b border-[#1A1A1A] px-3.5 py-2">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-[#888888] uppercase">
                    Preview ({Math.min(80, previewRows.length)} of {previewRows.length} items)
                  </span>
                  <span className="text-[10px] text-[#666666]">
                    5★ → Perfect · 4★ → Go For It · 3★ → Timepass · ≤2★ → Skip
                  </span>
                </div>

                {previewRows.length === 0 && selectedPlaylistIds.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#777777]">
                    All titles in this export are already in your DeepCut vault. Switch to
                    &ldquo;Update Ratings &amp; Notes&rdquo; above if you want to refresh existing
                    entries.
                  </p>
                ) : (
                  <div className="max-h-60 divide-y divide-[#141414] overflow-y-auto">
                    {previewRows.slice(0, 80).map(({ item, vaultLabel, targetType }) => {
                      const tier = getRatingTier(item.ratingTier)
                      return (
                        <div
                          key={`${vaultLabel}-${item.id}`}
                          className="flex items-center justify-between gap-3 px-3.5 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-white">
                                {item.title}
                              </span>
                              {item.releaseYear && (
                                <span className="shrink-0 font-mono text-[10px] text-[#666666]">
                                  {item.releaseYear}
                                </span>
                              )}
                              {item.isFavorite && (
                                <Heart className="h-3 w-3 shrink-0 fill-[#FF2A2A] text-[#FF2A2A]" />
                              )}
                            </div>
                            <p className="truncate text-[10px] text-[#777777]">
                              {vaultLabel}
                              {item.dateWatched ? ` · Watched ${item.dateWatched}` : ''}
                              {item.memoryNote ? ` · "${item.memoryNote.slice(0, 55)}"` : ''}
                            </p>
                          </div>

                          {targetType === 'bucket' ? (
                            <span className="shrink-0 border border-[#2A2A2A] px-2 py-0.5 font-mono text-[10px] text-[#CCCCCC]">
                              Bucket List
                            </span>
                          ) : (
                            <span
                              className={`shrink-0 border px-2 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}
                            >
                              {formatVerdictWithRating(item.ratingTier, item.userRating, ratingDisplayMode)}
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Preview Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('')
                    setStep('select')
                  }}
                  className="inline-flex items-center gap-1.5 border border-[#242424] px-4 py-2.5 text-xs font-semibold text-[#AAAAAA] hover:border-[#444444] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  disabled={
                    summaryCounts.totalToTransfer === 0 && selectedPlaylistIds.length === 0
                  }
                  onClick={handleStartTransfer}
                  className="inline-flex items-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A] disabled:opacity-40"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>
                    Transfer {summaryCounts.totalToTransfer}{' '}
                    {summaryCounts.totalToTransfer === 1 ? 'Title' : 'Titles'} to DeepCut
                  </span>
                </button>
              </div>
            </div>
          )}

          {step === 'migrating' && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <DeepCutLoader size={36} />
              <p className="mt-4 font-display text-base font-bold text-white">{progress.phase}</p>
              <p className="mt-1 font-mono text-xs text-[#888888]">
                {progress.done} / {progress.total} ({progressPct}%)
              </p>
              <div className="mt-5 h-1.5 w-full max-w-sm overflow-hidden border border-[#1A1A1A] bg-[#0A0A0A]">
                <div
                  className="h-full bg-[#FF2A2A] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {step === 'done' && transferResult && (
            <div className="space-y-5 py-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center border border-emerald-500 bg-[#05140C] text-emerald-400">
                <Check className="h-6 w-6" />
              </div>

              <div>
                <h3 className="font-display text-xl font-extrabold text-white">
                  Vault Transfer Complete
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#888888]">
                  Synced{' '}
                  <span className="font-semibold text-white">
                    {transferResult.savedCinema.length}
                  </span>{' '}
                  cinema archive,{' '}
                  <span className="font-semibold text-white">
                    {transferResult.savedCinemaBucket.length}
                  </span>{' '}
                  watchlist,{' '}
                  <span className="font-semibold text-white">
                    {transferResult.savedGames.length + transferResult.savedGamesBucket.length}
                  </span>{' '}
                  game entries
                  {transferResult.createdPlaylists.length > 0
                    ? `, and ${transferResult.createdPlaylists.length} playlists`
                    : ''}
                  .
                </p>
              </div>

              <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#050505] p-3.5 text-left text-[11px] leading-relaxed text-[#888888]">
                <span className="font-semibold text-white">Background Enrichment Active:</span>{' '}
                DeepCut is automatically resolving HD posters, widescreen backdrops, genres,
                runtimes, and synopses for your imported titles.
              </div>

              <button
                type="button"
                onClick={onClose}
                className="border border-[#FF2A2A] bg-[#E50914] px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
              >
                Done — View My Vault
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
