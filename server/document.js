// Proxy read-only untuk SATU dokumen. Browser tidak bisa mengirim ID/URL lain.
export const DEFAULT_DOC_URL =
  'https://docs.google.com/document/d/1TGxF21bauV8JJ97UyBUj-ZP4CgQ179Vo/edit?usp=sharing&ouid=100080793838470903286&rtpof=true&sd=true'

const MAX_BYTES = 8 * 1024 * 1024
const NO_STORE = { 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' }

export function extractDocId(url) {
  const m = /^https:\/\/(?:docs|drive)\.google\.com\/(?:document|file)\/d\/([A-Za-z0-9_-]{20,})(?:[/?#]|$)/.exec(String(url).trim())
  return m ? m[1] : null
}

const fail = (status, code) =>
  new Response(JSON.stringify({ code }), {
    status,
    headers: { ...NO_STORE, 'Content-Type': 'application/json' },
  })

export async function handleDocument(docUrl = DEFAULT_DOC_URL, fetcher = fetch) {
  const targetUrl = DEFAULT_DOC_URL
  const id = extractDocId(targetUrl)
  if (!id) return fail(400, 'INVALID_LINK')

  const t = Date.now()
  const sources = [
    // File Word (.docx) yang diunggah ke Drive
    `https://drive.google.com/uc?export=download&id=${id}&t=${t}`,
    // Google Docs asli (bila dokumen dikonversi)
    `https://docs.google.com/document/d/${id}/export?format=docx&t=${t}`,
  ]

  let failure = [502, 'UPSTREAM']
  for (const source of sources) {
    try {
      const res = await fetcher(source, {
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      })
      if (res.status === 401 || res.status === 403) { failure = [403, 'NOT_PUBLIC']; continue }
      if (res.status === 404) { failure = [404, 'NOT_FOUND']; continue }
      if (!res.ok) continue
      if (Number(res.headers.get('content-length')) > MAX_BYTES) return fail(502, 'TOO_LARGE')
      const bytes = new Uint8Array(await res.arrayBuffer())
      if (bytes.length > MAX_BYTES) return fail(502, 'TOO_LARGE')
      // .docx = arsip ZIP ("PK"). Halaman login/HTML berarti akses belum publik.
      if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) { failure = [403, 'NOT_PUBLIC']; continue }
      return new Response(bytes, {
        headers: {
          ...NO_STORE,
          'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'X-Doc-Url': targetUrl,
        },
      })
    } catch (e) {
      if (e?.name === 'TimeoutError') failure = [504, 'TIMEOUT']
    }
  }
  return fail(...failure)
}
