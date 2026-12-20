import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-ignore modul JS biasa
import { handleDocument } from './server/document.js'

// Menyediakan /api/document saat `npm run dev` dan `npm run preview`
function documentProxy(): Plugin {
  const middleware = async (_req: any, res: any) => {
    const r: Response = await handleDocument(process.env.DOC_URL)
    res.statusCode = r.status
    r.headers.forEach((v, k) => res.setHeader(k, v))
    res.end(new Uint8Array(await r.arrayBuffer()))
  }
  return {
    name: 'document-proxy',
    configureServer: (s) => { s.middlewares.use('/api/document', middleware) },
    configurePreviewServer: (s) => { s.middlewares.use('/api/document', middleware) },
  }
}

export default defineConfig({
  base: "/tahsinsekawan6/",
  plugins: [react(), documentProxy()],
})
