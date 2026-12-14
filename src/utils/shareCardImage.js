import { getRatingTier } from './ratings'

const TIER_COLORS = {
  skip: { bg: '#E11D48', text: '#FFFFFF' },
  timepass: { bg: '#F59E0B', text: '#000000' },
  go_for_it: { bg: '#10B981', text: '#000000' },
  perfect: { bg: '#9333EA', text: '#FFFFFF' },
}

function loadCorsImage(url, timeoutMs = 5500) {
  if (!url || typeof url !== 'string') return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const timer = setTimeout(() => {
      img.onload = null
      img.onerror = null
      resolve(null)
    }, timeoutMs)

    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }
    img.src = url
  })
}

function wrapTextLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines = []
  let current = ''

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]
    const testLine = current ? `${current} ${word}` : word
    if (ctx.measureText(testLine).width <= maxWidth) {
      current = testLine
    } else {
      if (current) {
        lines.push(current)
        current = word
      } else {
        lines.push(word)
        current = ''
      }
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1]
        lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1)}…` : `${last}…`
        return lines
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current)
  }
  return lines
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.naturalWidth / img.naturalHeight
  const boxRatio = w / h
  let sx = 0
  let sy = 0
  let sw = img.naturalWidth
  let sh = img.naturalHeight

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio
    sx = (img.naturalWidth - sw) / 2
  } else {
    sh = img.naturalWidth / boxRatio
    sy = (img.naturalHeight - sh) / 2
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

export async function generateShareCardBlob(item) {
  const width = 1080
  const height = 1350
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')

  // Background
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, width, height)

  // Outer frame & top red bar
  ctx.strokeStyle = '#1F1F1F'
  ctx.lineWidth = 2
  ctx.strokeRect(24, 24, width - 48, height - 48)
  ctx.fillStyle = '#FF2A2A'
  ctx.fillRect(24, 24, width - 48, 8)

  // Top label + brand
  ctx.fillStyle = '#FF2A2A'
  ctx.font = '700 24px "Roboto Flex", system-ui, sans-serif'
  ctx.textBaseline = 'top'
  ctx.fillText("HEY, HERE'S MY RECOMMENDATION", 64, 68)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '600 24px "Roboto Flex", system-ui, sans-serif'
  const brandText = 'DEEPCUT'
  const brandWidth = ctx.measureText(brandText).width
  ctx.fillText(brandText, width - 64 - brandWidth, 68)

  // Divider below header
  ctx.fillStyle = '#1A1A1A'
  ctx.fillRect(64, 118, width - 128, 2)

  // Poster box (centered 2:3)
  const posterW = 460
  const posterH = 690
  const posterX = (width - posterW) / 2
  const posterY = 152

  const primaryUrl = item.posterUrl || item.backdropCardUrl
  const fallbackUrl = item.backdropCardUrl && item.backdropCardUrl !== primaryUrl ? item.backdropCardUrl : null
  const img = (await loadCorsImage(primaryUrl)) || (fallbackUrl ? await loadCorsImage(fallbackUrl) : null)

  ctx.fillStyle = '#0A0A0A'
  ctx.fillRect(posterX, posterY, posterW, posterH)
  if (img) {
    drawCoverImage(ctx, img, posterX, posterY, posterW, posterH)
  } else {
    ctx.fillStyle = '#555555'
    ctx.font = '600 28px "Roboto Flex", system-ui, sans-serif'
    const fallbackLines = wrapTextLines(ctx, item.title || 'DeepCut', posterW - 64, 3)
    fallbackLines.forEach((line, idx) => {
      const lw = ctx.measureText(line).width
      ctx.fillText(line, posterX + (posterW - lw) / 2, posterY + posterH / 2 - 40 + idx * 38)
    })
  }
  ctx.strokeStyle = '#262626'
  ctx.lineWidth = 2
  ctx.strokeRect(posterX, posterY, posterW, posterH)

  // Title
  let cursorY = posterY + posterH + 40
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 46px "Roboto Flex", system-ui, sans-serif'
  const titleText = item.releaseYear ? `${item.title} (${item.releaseYear})` : item.title || 'Untitled'
  const titleLines = wrapTextLines(ctx, titleText, width - 128, 2)
  for (const line of titleLines) {
    ctx.fillText(line, 64, cursorY)
    cursorY += 54
  }

  // Meta + Verdict badge
  cursorY += 8
  const tier = getRatingTier(item.ratingTier)
  const palette = TIER_COLORS[tier.id] || TIER_COLORS.go_for_it
  const typeLabel =
    item.mediaType === 'game' ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film'
  const metaParts = [typeLabel, item.certification, item.runtimeDisplay].filter(Boolean)

  ctx.font = '700 22px "Roboto Flex", system-ui, sans-serif'
  const badgeText = tier.label.toUpperCase()
  const badgeW = ctx.measureText(badgeText).width + 32
  const badgeH = 38
  ctx.fillStyle = palette.bg
  ctx.fillRect(64, cursorY, badgeW, badgeH)
  ctx.fillStyle = palette.text
  ctx.fillText(badgeText, 64 + 16, cursorY + 8)

  if (metaParts.length > 0) {
    ctx.fillStyle = '#888888'
    ctx.font = '500 24px "Roboto Flex", system-ui, sans-serif'
    ctx.fillText(metaParts.join('  ·  '), 64 + badgeW + 20, cursorY + 7)
  }

  // Synopsis snippet
  cursorY += 62
  const ignored = [
    'no synopsis available.',
    'personal archive entry.',
    'personal game archive entry.',
    'pc video game on steam.',
  ]
  const rawOverview = String(item.overview || '').trim()
  const rawNote = String(item.memoryNote || '').trim()
  const synopsisSource =
    rawOverview && !ignored.includes(rawOverview.toLowerCase()) ? rawOverview : rawNote

  if (synopsisSource) {
    ctx.fillStyle = '#CCCCCC'
    ctx.font = '400 26px "Roboto Flex", system-ui, sans-serif'
    const synopsisLines = wrapTextLines(ctx, synopsisSource, width - 128, 3)
    for (const line of synopsisLines) {
      ctx.fillText(line, 64, cursorY)
      cursorY += 36
    }
  }

  // Footer
  ctx.fillStyle = '#1A1A1A'
  ctx.fillRect(64, height - 102, width - 128, 2)
  ctx.fillStyle = '#888888'
  ctx.font = '500 22px "Roboto Flex", system-ui, sans-serif'
  ctx.fillText('Save to your Bucket List on DeepCut', 64, height - 74)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not export card image'))
    }, 'image/png')
  })
}
