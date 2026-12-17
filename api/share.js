function fromBase64Url(token) {
  const padded = String(token || '').replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (padded.length % 4)) % 4
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8')
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function sanitizeImageUrl(url) {
  if (!url || typeof url !== 'string') return ''
  const trimmed = url.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : ''
}

export default function handler(req, res) {
  const token = typeof req.query?.share === 'string' ? req.query.share.trim() : ''

  let title = 'DeepCut Recommendation'
  let description = "Hey, here's my recommendation on DeepCut."
  let imageUrl = ''
  let targetPath = '/'

  if (token) {
    try {
      const raw = JSON.parse(fromBase64Url(token))
      if (raw && typeof raw.t === 'string' && raw.t.trim()) {
        const year = raw.y ? ` (${String(raw.y).slice(0, 10)})` : ''
        const fullTitle = `${raw.t.trim().slice(0, 140)}${year}`
        const mediaType = raw.m === 'game' ? 'game' : raw.m === 'tv' ? 'tv' : 'movie'
        targetPath = mediaType === 'game' ? '/games' : '/'

        title = `Hey, here's my recommendation: ${fullTitle}`
        const synopsis = typeof raw.o === 'string' ? raw.o.trim() : ''
        description = synopsis || `Check out ${fullTitle} on DeepCut.`
        imageUrl = sanitizeImageUrl(raw.img || raw.bg)
      }
    } catch {
      // Fallback to generic DeepCut preview if token is malformed
    }
  }

  const safeTargetUrl = token ? `${targetPath}?share=${encodeURIComponent(token)}` : targetPath
  const safeTitle = escapeHtml(title)
  const safeDesc = escapeHtml(description)
  const safeImg = escapeHtml(imageUrl)

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600')
  res.status(200).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle} — DeepCut</title>
    <meta name="description" content="${safeDesc}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="DeepCut" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    ${safeImg ? `<meta property="og:image" content="${safeImg}" />\n    <meta name="twitter:image" content="${safeImg}" />` : ''}
    <meta name="twitter:card" content="${safeImg ? 'summary_large_image' : 'summary'}" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta http-equiv="refresh" content="0;url=${escapeHtml(safeTargetUrl)}" />
  </head>
  <body style="background:#000;color:#fff;font-family:sans-serif;padding:24px;">
    <p>Opening recommendation in DeepCut…</p>
    <script>window.location.replace(${JSON.stringify(safeTargetUrl)});</script>
  </body>
</html>`)
}
