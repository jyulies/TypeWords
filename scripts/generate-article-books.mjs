import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const BASE_URL = 'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1'
const MODEL = 'qwen4-max'

function loadApiKey() {
  const envPath = path.join(rootDir, '.env.local')
  for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || !line.includes('=')) continue
    const idx = line.indexOf('=')
    const k = line.slice(0, idx).trim()
    const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '')
    if (k === 'DASHSCOPE_API_KEY' || k === 'API_KEY') return v
  }
  throw new Error('DASHSCOPE_API_KEY not found in .env.local')
}

function extractJsonArray(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    const parsed = JSON.parse(cleaned)
    if (Array.isArray(parsed)) return parsed
  } catch {}
  const s = cleaned.indexOf('[')
  const e = cleaned.lastIndexOf(']')
  if (s !== -1 && e > s) return JSON.parse(cleaned.slice(s, e + 1))
  throw new Error('Could not parse JSON array')
}

async function generateBook(apiKey, bookSpec) {
  const prompt = `Write ${bookSpec.topics.length} short, vivid, natural English essays for typing & reading practice (theme: ${bookSpec.theme}).
Topics:
${bookSpec.topics.map((t, i) => `${i + 1}. ${t}`).join('\n')}

Return ONLY a valid JSON array of ${bookSpec.topics.length} objects (no markdown fences). Each object format:
{
  "title": "Concise English Title",
  "titleTranslate": "优雅中文标题",
  "sentences": [
    { "en": "One crisp, natural English sentence (10-22 words, standard ASCII punctuation only).", "zh": "自然流畅的中文翻译。" }
  ]
}
Requirements:
- Exactly 6 sentences per essay.
- High-value, natural modern English suitable for typing practice (avoid weird symbols or long numbers).
- Each English sentence must map 1-to-1 with its Chinese translation.`

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.5,
      enable_thinking: false,
      messages: [
        { role: 'system', content: 'You are an acclaimed bilingual essayist. Output ONLY valid JSON.' },
        { role: 'user', content: prompt },
      ],
    }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`)
  const data = JSON.parse(text)
  const rawArticles = extractJsonArray(data.choices?.[0]?.message?.content || '')

  return rawArticles.map((a, idx) => {
    const sents = (a.sentences || []).filter(s => s?.en && s?.zh)
    return {
      id: bookSpec.idBase + idx,
      title: String(a.title || `Essay ${idx + 1}`).trim(),
      titleTranslate: String(a.titleTranslate || '').trim(),
      text: sents.map(s => String(s.en).trim()).join('\n\n'),
      textTranslate: sents.map(s => String(s.zh).trim()).join('\n\n'),
      audioSrc: '',
      lrcPosition: [],
      question: null,
      nameList: null,
      quote: null,
      userId: null,
    }
  })
}

const BOOKS = [
  {
    id: 3001,
    idBase: 300100,
    enName: 'tech-ai-essays',
    name: '科技与 AI 思想短文精选',
    description: '8 篇关于软件工程之美、AI 协作、系统思维与开源精神的精炼英文随笔，适合逐句跟打练语感。',
    url: 'Tech_AI_Essays.json',
    category: '文章学习',
    tags: ['科技随笔', 'AI前沿'],
    theme: 'Software craftsmanship, AI engineering, systems thinking, and open source',
    topics: [
      'Why Simplicity Wins in Software Design',
      'Working Alongside AI as a Thinking Partner',
      'The Art of Debugging with Calm Curiosity',
      'Why Small Tools Beat Bloated Platforms',
      'Reading Research Papers Without Getting Lost',
      'The Quiet Power of Open Source Communities',
      'Designing Systems That Fail Gracefully',
      'Writing Clear Code for Your Future Self',
    ],
  },
  {
    id: 3002,
    idBase: 300200,
    enName: 'mindful-growth-essays',
    name: '反内卷与认知成长精选',
    description: '8 篇关于深度专注、微习惯复利、数字极简与松弛感生活的双语美文，配霞鹜文楷阅读体验极佳。',
    url: 'Mindful_Growth_Essays.json',
    category: '文章学习',
    tags: ['认知成长', '反内卷'],
    theme: 'Deep focus, sustainable habits, digital minimalism, and calm productivity',
    topics: [
      'The Compound Magic of Twenty Minutes a Day',
      'Protecting Your Attention in a Noisy World',
      'Why Rest Is Part of the Work',
      'The Joy of Doing One Thing Slowly',
      'Curating Your Own Information Diet',
      'Learning Through Curiosity Instead of Anxiety',
      'Finding Clarity by Writing Things Down',
      'Building a Sustainable Rhythm for Life',
    ],
  },
]

async function main() {
  const apiKey = loadApiKey()
  const metas = []

  const results = await Promise.all(BOOKS.map(b => generateBook(apiKey, b)))
  for (let i = 0; i < BOOKS.length; i++) {
    const b = BOOKS[i]
    const articles = results[i]
    const outPath = path.join(rootDir, 'public/dicts/en/article', b.url)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, JSON.stringify(articles, null, 2), 'utf8')
    console.log(`Generated ${b.name}: ${articles.length} articles -> public/dicts/en/article/${b.url}`)

    metas.push({
      id: b.id,
      enName: b.enName,
      name: b.name,
      description: b.description,
      categoryId: 4,
      url: b.url,
      length: articles.length,
      language: 'en',
      translateLanguage: 'zh_CN',
      version: 1,
      type: 'article',
      isDefault: false,
      recommended: true,
      userId: '00000000-0000-0000-0000-000000000001',
      createdAt: '2026-12-24 19:05:00',
      updatedAt: '2026-12-24 19:05:00',
      cover: null,
      hidden: false,
      category: b.category,
      tags: b.tags,
    })
  }

  const newIds = new Set(metas.map(m => m.id))
  for (const listFile of ['public/list/article.json', 'public/list/recommend_article.json']) {
    const listPath = path.join(rootDir, listFile)
    const existing = JSON.parse(fs.readFileSync(listPath, 'utf8')).filter(x => !newIds.has(x.id))
    const merged = [...metas, ...existing]
    fs.writeFileSync(listPath, JSON.stringify(merged, null, 2), 'utf8')
    console.log(`Updated ${listFile} (${merged.length} books)`)
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
