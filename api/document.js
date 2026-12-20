// Vercel Function: GET /api/document
import { handleDocument } from '../server/document.js'

export function GET() {
  return handleDocument(process.env.DOC_URL)
}
