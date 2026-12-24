import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const BASE_URL = 'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1'
const MODEL = 'qwen4-max'

function loadEnvLocal() {
  const envPath = path.join(rootDir, '.env.local')
  if (!fs.existsSync(envPath)) {
    throw new Error(`.env.local not found at ${envPath}`)
  }
  const env = {}
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    env[key] = val
  }
  return env
}

function parseArgs(argv) {
  const args = { files: [], batch: 20, concurrency: 3, style: '' }
  for (const a of argv) {
    if (a.startsWith('--batch=')) args.batch = Number(a.slice(8)) || 20
    else if (a.startsWith('--concurrency=')) args.concurrency = Number(a.slice(14)) || 3
    else if (a.startsWith('--style=')) args.style = a.slice(8)
    else args.files.push(a)
  }
  return args
}

function extractJsonArray(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    const parsed = JSON.parse(cleaned)
    if (Array.isArray(parsed)) return parsed
    if (Array.isArray(parsed.items)) return parsed.items
    if (Array.isArray(parsed.words)) return parsed.words
  } catch {
    const start = cleaned.indexOf('[')
    const end = cleaned.lastIndexOf(']')
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1))
    }
  }
  throw new Error('Failed to parse JSON array from model response')
}

async function callLLM(apiKey, batchItems, isJapanese, styleHint) {
  const compactList = batchItems.map(x => ({
    word: x.word,
    kana: isJapanese ? x.phonetic0 : undefined,
    meaning: (x.trans || []).map(t => `${t.pos}${t.cn}`).join('; ').slice(0, 80),
  }))

  const systemPrompt = isJapanese
    ? '你是专业日语词典编纂者。仅返回合法 JSON 数组，不要输出 markdown 代码块或任何多余说明。'
    : 'You are an expert bilingual lexicographer. Return ONLY a valid JSON array without markdown fences or extra text.'

  const userPrompt = isJapanese
    ? `请为以下日语词汇补充实用、有趣、贴近日常或动漫场景的例句与短语（风格：${styleHint || '日常/动漫/旅行'}）。
严格返回 JSON 数组，每个元素格式：
{"word":"原罗马音word","sentences":[{"c":"日语例句 (罗马音)","cn":"中文翻译"}],"phrases":[{"c":"日语短语 (罗马音)","cn":"中文翻译"}]}
要求：每个词给 2 条简洁自然的例句和 1-2 个常用短语，word 字段必须与输入完全一致。
输入词汇：
${JSON.stringify(compactList)}`
    : `Enrich the following English vocabulary entries (domain/style: ${styleHint || 'practical real-world / tech / academic'}).
Return ONLY a JSON array where each object has:
{"word":"exact input word","phonetic0":"UK IPA without slashes","phonetic1":"US IPA without slashes","sentences":[{"c":"natural English sentence","cn":"natural Chinese translation"}],"phrases":[{"c":"useful collocation","cn":"Chinese meaning"}]}
Requirements: 2 concise, vivid bilingual sentences and 2 useful phrases per word. Keep "word" identical to input.
Input:
${JSON.stringify(compactList)}`

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: MODEL,
          temperature: 0.3,
          enable_thinking: false,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      })
      const text = await res.text()
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`)
      }
      const data = JSON.parse(text)
      const content = data.choices?.[0]?.message?.content || ''
      return extractJsonArray(content)
    } catch (err) {
      if (attempt === 3) throw err
      await new Promise(r => setTimeout(r, 1500 * attempt))
    }
  }
}

async function enrichFile(apiKey, relPath, { batch, concurrency, style }) {
  const fullPath = path.isAbsolute(relPath) ? relPath : path.join(rootDir, relPath)
  const list = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  const isJapanese = list[0]?.langType === 'ja' || fullPath.includes(`${path.sep}ja${path.sep}`)

  const todoIndices = []
  for (let i = 0; i < list.length; i++) {
    if (!list[i].sentences || list[i].sentences.length === 0) {
      todoIndices.push(i)
    }
  }

  console.log(`\n[${path.basename(fullPath)}] Total: ${list.length}, Missing sentences: ${todoIndices.length}`)
  if (todoIndices.length === 0) return

  const batches = []
  for (let i = 0; i < todoIndices.length; i += batch) {
    batches.push(todoIndices.slice(i, i + batch))
  }

  let completedBatches = 0
  let enrichedWords = 0
  let cursor = 0

  async function worker() {
    while (true) {
      const idx = cursor++
      if (idx >= batches.length) break
      const indices = batches[idx]
      const batchItems = indices.map(i => list[i])
      try {
        const results = await callLLM(apiKey, batchItems, isJapanese, style)
        const byWord = new Map()
        for (const r of results) {
          if (r?.word) byWord.set(String(r.word).trim().toLowerCase(), r)
        }
        for (const i of indices) {
          const item = list[i]
          const r = byWord.get(String(item.word).trim().toLowerCase())
          if (!r) continue
          if (!isJapanese) {
            if (!item.phonetic0 && r.phonetic0) item.phonetic0 = String(r.phonetic0).replace(/^\/|\/$/g, '')
            if (!item.phonetic1 && r.phonetic1) item.phonetic1 = String(r.phonetic1).replace(/^\/|\/$/g, '')
          }
          if (Array.isArray(r.sentences) && r.sentences.length) {
            item.sentences = r.sentences
              .filter(s => s?.c && s?.cn)
              .map(s => ({ c: String(s.c).trim(), cn: String(s.cn).trim() }))
          }
          if ((!item.phrases || item.phrases.length === 0) && Array.isArray(r.phrases) && r.phrases.length) {
            item.phrases = r.phrases
              .filter(p => p?.c && p?.cn)
              .map(p => ({ c: String(p.c).trim(), cn: String(p.cn).trim() }))
          }
          if (item.sentences?.length) enrichedWords++
        }
        fs.writeFileSync(fullPath, JSON.stringify(list), 'utf8')
        completedBatches++
        console.log(
          `  [${path.basename(fullPath)}] Batch ${completedBatches}/${batches.length} saved (+${indices.length} processed, ${enrichedWords} enriched)`
        )
      } catch (err) {
        console.error(`  [${path.basename(fullPath)}] Batch ${idx + 1} failed:`, err.message || err)
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, batches.length) }, () => worker()))
  const finalWithSentences = list.filter(x => x.sentences?.length).length
  console.log(
    `[${path.basename(fullPath)}] Done! Coverage: ${finalWithSentences}/${list.length} (${Math.round((finalWithSentences / list.length) * 100)}%)`
  )
}

async function main() {
  const env = loadEnvLocal()
  const apiKey = env.DASHSCOPE_API_KEY || env.API_KEY || Object.values(env)[0]
  if (!apiKey) throw new Error('No API key found in .env.local')

  const args = parseArgs(process.argv.slice(2))
  if (args.files.length === 0) {
    console.log('Usage: node scripts/enrich-with-llm.mjs <dict.json> [--style="..."] [--batch=20] [--concurrency=3]')
    process.exit(1)
  }

  for (const file of args.files) {
    await enrichFile(apiKey, file, args)
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
