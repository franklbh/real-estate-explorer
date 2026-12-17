import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('../dist/', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.gz': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.headers.host !== '127.0.0.1:4173' || !['HEAD', 'GET'].includes(req.method)) throw Error()
    const uri = new URL(req.url, 'http://127.0.0.1:4173').pathname
    const file = path.resolve(dir, uri === '/' ? 'index.html' : '.' + decodeURIComponent(uri))
    if (!file.startsWith(dir)) throw Error()
    const data = await readFile(file)
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'self' chrome-extension:; form-action 'none'",
    })
    res.end(req.method === 'HEAD' ? null : data)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})
server.listen(4173, '127.0.0.1', () => console.log('Real Estate Explorer · http://127.0.0.1:4173'))
