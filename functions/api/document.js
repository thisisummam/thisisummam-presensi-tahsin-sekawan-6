// Cloudflare Pages Function: GET /api/document
import { handleDocument } from '../../server/document.js'

export function onRequestGet({ env }) {
  return handleDocument(env.DOC_URL)
}
