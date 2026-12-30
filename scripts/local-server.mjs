import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const publicDir = path.join(rootDir, '.output', 'public')
const PORT = Number(process.env.PORT || 5567)
const HOST = '127.0.0.1'

const API_URL = 'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions'
const MODEL = 'qwen4-max'
const aiCache = new Map()

function loadApiKey() {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY.trim()
  const envPath = path.join(rootDir, '.env.local')
  if (!fs.existsSync(envPath)) return ''
  for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || !line.includes('=')) continue
    const idx = line.indexOf('=')
    const k = line.slice(0, idx).trim()
    const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '')
    if ((k === 'DASHSCOPE_API_KEY' || k === 'API_KEY') && v) return v
  }
  return ''
}

const API_KEY = loadApiKey()

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
}

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt'])

async function handleAiMnemonic(req, res) {
  const sendJson = (code, obj) => {
    const buf = Buffer.from(JSON.stringify(obj), 'utf8')
    res.writeHead(code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': buf.length,
    })
    res.end(buf)
  }

  if (!API_KEY) return sendJson(500, { error: '本地 .env.local 未配置 DASHSCOPE_API_KEY' })

  try {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
    const word = String(body.word || '').trim().slice(0, 80)
    const lang = String(body.lang || 'en').trim().slice(0, 10)
    const kana = String(body.kana || '').trim().slice(0, 80)
    const trans = String(body.trans || '').trim().slice(0, 200)
    if (!word) return sendJson(400, { error: 'Missing word' })

    const cacheKey = `${lang}:${word.toLowerCase()}`
    if (aiCache.has(cacheKey)) {
      return sendJson(200, { mnemonic: aiCache.get(cacheKey) })
    }

    const prompt =
      lang === 'ja'
        ? `请为日语词「${word}」（假名/汉字：${kana || '无'}，释义：${trans || '无'}）写一段极简高效的中文助记笔记（控制在110字以内，纯文本换行分段，不要用Markdown井号或星号）：\n1. 记忆技巧（谐音/拆解/文化来源）\n2. 使用场景或易混提示\n3. 一句接地气的短例句（附罗马音和中文）`
        : `请为英语词「${word}」（释义：${trans || '无'}）写一段极简高效的中文助记笔记（控制在110字以内，纯文本换行分段，不要用Markdown井号或星号）：\n1. 词根词缀或巧记联想\n2. 1组易混词辨析或核心搭配\n3. 一句贴近职场/科研/日常的精炼双语短句`

    const upstream = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.4,
        enable_thinking: false,
        messages: [
          { role: 'system', content: '你是精炼高效的双语记忆教练，输出简洁、好记、无废话的纯文本笔记。' },
          { role: 'user', content: prompt },
        ],
      }),
    })

    const data = await upstream.json()
    if (!upstream.ok) {
      return sendJson(502, { error: data?.error?.message || `Upstream HTTP ${upstream.status}` })
    }
    const mnemonic = (data?.choices?.[0]?.message?.content || '').trim()
    if (!mnemonic) return sendJson(502, { error: 'Empty response from model' })

    aiCache.set(cacheKey, mnemonic)
    if (aiCache.size > 500) {
      const firstKey = aiCache.keys().next().value
      aiCache.delete(firstKey)
    }
    return sendJson(200, { mnemonic })
  } catch (err) {
    return sendJson(500, { error: err?.message || 'Internal error' })
  }
}

function resolveStaticFile(urlPath) {
  let clean = decodeURIComponent(urlPath.split('?')[0])
  if (clean.includes('..')) return null

  const candidates = []
  if (clean === '/' || clean === '') {
    candidates.push(path.join(publicDir, 'index.html'))
  } else {
    const trimmed = clean.replace(/^\/+/, '')
    candidates.push(path.join(publicDir, trimmed))
    candidates.push(path.join(publicDir, trimmed, 'index.html'))
    candidates.push(path.join(publicDir, `${trimmed}.html`))
  }

  for (const filePath of candidates) {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return filePath
    }
  }

  // SPA fallback
  const fallback200 = path.join(publicDir, '200.html')
  if (fs.existsSync(fallback200)) return fallback200
  const fallbackIdx = path.join(publicDir, 'index.html')
  if (fs.existsSync(fallbackIdx)) return fallbackIdx
  return null
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0]

  if (req.method === 'POST' && urlPath === '/api/ai-mnemonic') {
    void handleAiMnemonic(req, res)
    return
  }

  const filePath = resolveStaticFile(req.url || '/')
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not Found (请先执行 pnpm run generate)')
    return
  }

  const ext = path.extname(filePath).toLowerCase()
  const mime = MIME[ext] || 'application/octet-stream'
  const acceptGzip = (req.headers['accept-encoding'] || '').includes('gzip') && COMPRESSIBLE.has(ext)

  const headers = { 'Content-Type': mime }
  if (urlPath.startsWith('/_nuxt/')) {
    headers['Cache-Control'] = 'public, max-age=2592000, immutable'
  } else if (urlPath.startsWith('/dicts/')) {
    headers['Cache-Control'] = 'public, max-age=86400'
  }

  if (acceptGzip) {
    headers['Content-Encoding'] = 'gzip'
    res.writeHead(200, headers)
    fs.createReadStream(filePath).pipe(zlib.createGzip()).pipe(res)
  } else {
    res.writeHead(200, headers)
    fs.createReadStream(filePath).pipe(res)
  }
})

server.listen(PORT, HOST, () => {
  console.log(`TypeWords local app running at http://${HOST}:${PORT}/ (AI: ${API_KEY ? 'enabled' : 'disabled'})`)
})
