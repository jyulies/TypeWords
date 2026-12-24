import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const tmpDir = path.resolve(
  'C:/Users/Jyuli/.gemini/antigravity/brain/6143b3d3-e93b-4396-ba0a-8c304478b152/scratch/kajweb_cache'
)

const KAJWEB_BASE = 'https://raw.githubusercontent.com/kajweb/dict/master/book/'
const ZIPS = [
  '1521164652700_ChuZhong_3.zip',
  '1521164679263_GaoZhong_3.zip',
  '1521164633851_CET6_3.zip',
  '1521164658897_KaoYan_3.zip',
  '1521164666922_IELTS_3.zip',
  '1521164667985_TOEFL_3.zip',
  '1521164677706_GRE_3.zip',
  '1521164626760_BEC_2.zip',
  '1521164649506_BEC_3.zip',
  '1521164650006_Level8luan_2.zip',
]

function parseKajwebEntry(obj) {
  const w = obj?.content?.word?.content
  const head = (obj?.headWord || obj?.content?.word?.wordHead || '').trim()
  if (!head || !w) return null

  const sentences = (w.sentence?.sentences || [])
    .filter(s => s?.sContent && s?.sCn)
    .map(s => ({ c: String(s.sContent).trim(), cn: String(s.sCn).trim() }))

  const phrases = (w.phrase?.phrases || [])
    .filter(p => p?.pContent && p?.pCn)
    .map(p => ({ c: String(p.pContent).trim(), cn: String(p.pCn).trim() }))

  const synos = (w.syno?.synos || [])
    .filter(s => s?.tran && Array.isArray(s?.hwds))
    .map(s => ({
      pos: String(s.pos || '').trim(),
      cn: String(s.tran || '').trim(),
      ws: s.hwds.map(h => String(h.w || '').trim()).filter(Boolean),
    }))

  const rels = (w.relWord?.rels || [])
    .filter(r => Array.isArray(r?.words))
    .map(r => ({
      pos: String(r.pos || '').trim(),
      words: r.words
        .filter(x => x?.hwd)
        .map(x => ({ c: String(x.hwd).trim(), cn: String(x.tran || '').trim() })),
    }))

  const trans = (w.trans || [])
    .filter(t => t?.tranCn)
    .map(t => ({
      pos: String(t.pos || '').trim(),
      cn: String(t.tranCn || '').trim(),
    }))

  return {
    key: head.toLowerCase(),
    phonetic0: String(w.ukphone || w.phone || w.usphone || '').trim(),
    phonetic1: String(w.usphone || w.phone || w.ukphone || '').trim(),
    trans,
    sentences,
    phrases,
    synos,
    relWords: rels.length ? { root: head.toLowerCase(), rels } : null,
  }
}

function mergeMaster(master, entry) {
  if (!entry) return
  const existing = master.get(entry.key)
  if (!existing) {
    master.set(entry.key, entry)
    return
  }
  if (!existing.phonetic0 && entry.phonetic0) existing.phonetic0 = entry.phonetic0
  if (!existing.phonetic1 && entry.phonetic1) existing.phonetic1 = entry.phonetic1
  if ((!existing.sentences || !existing.sentences.length) && entry.sentences?.length) {
    existing.sentences = entry.sentences
  }
  if ((!existing.phrases || !existing.phrases.length) && entry.phrases?.length) {
    existing.phrases = entry.phrases
  }
  if ((!existing.synos || !existing.synos.length) && entry.synos?.length) {
    existing.synos = entry.synos
  }
  if ((!existing.relWords || !existing.relWords.rels?.length) && entry.relWords?.rels?.length) {
    existing.relWords = entry.relWords
  }
  if ((!existing.etymology || !existing.etymology.length) && entry.etymology?.length) {
    existing.etymology = entry.etymology
  }
}

async function main() {
  fs.mkdirSync(tmpDir, { recursive: true })
  const master = new Map()

  // 1. 先加载本地 CET4_T.json（带丰富的词源、例句、短语、同根词）
  const cet4Path = path.join(rootDir, 'public/dicts/en/word/CET4_T.json')
  if (fs.existsSync(cet4Path)) {
    const cet4 = JSON.parse(fs.readFileSync(cet4Path, 'utf8'))
    for (const item of cet4) {
      if (!item?.word) continue
      mergeMaster(master, {
        key: item.word.trim().toLowerCase(),
        phonetic0: item.phonetic0 || '',
        phonetic1: item.phonetic1 || '',
        trans: item.trans || [],
        sentences: item.sentences || [],
        phrases: item.phrases || [],
        synos: item.synos || [],
        relWords: item.relWords || null,
        etymology: item.etymology || [],
      })
    }
    console.log(`Loaded CET4_T.json into master (${master.size} words)`)
  }

  // 2. 下载并解析 kajweb/dict 富内容词库包
  for (const zipName of ZIPS) {
    const zipPath = path.join(tmpDir, zipName)
    const extractDir = path.join(tmpDir, zipName.replace(/\.zip$/, ''))
    if (!fs.existsSync(zipPath)) {
      try {
        execFileSync(
          'powershell',
          ['-NoProfile', '-Command', `Invoke-WebRequest -Uri '${KAJWEB_BASE + zipName}' -OutFile '${zipPath}'`],
          { stdio: 'ignore', timeout: 60000 }
        )
      } catch (e) {
        console.warn(`Skip ${zipName}: download failed`)
        continue
      }
    }
    if (!fs.existsSync(extractDir)) {
      fs.mkdirSync(extractDir, { recursive: true })
      execFileSync(
        'powershell',
        ['-NoProfile', '-Command', `Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force`],
        { stdio: 'ignore' }
      )
    }
    const jsonFiles = fs.readdirSync(extractDir).filter(f => f.endsWith('.json'))
    for (const jf of jsonFiles) {
      const text = fs.readFileSync(path.join(extractDir, jf), 'utf8')
      for (const line of text.split(/\r?\n/)) {
        const s = line.trim()
        if (!s) continue
        try {
          const obj = JSON.parse(s)
          mergeMaster(master, parseKajwebEntry(obj))
        } catch {
          // ignore malformed line
        }
      }
    }
  }
  console.log(`Total master dictionary size: ${master.size} unique English words`)

  // 3. 回填所有英语词库（跳过 CET4_T.json 本身）
  const enDir = path.join(rootDir, 'public/dicts/en/word')
  const files = fs.readdirSync(enDir).filter(f => f.endsWith('.json') && f !== 'CET4_T.json')
  for (const file of files) {
    const filePath = path.join(enDir, file)
    const list = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    let matchedSentences = 0
    let matchedPhonetic = 0
    for (const item of list) {
      const key = String(item.word || '').trim().toLowerCase()
      const ref = master.get(key)
      if (!ref) continue
      if (!item.phonetic0 && ref.phonetic0) item.phonetic0 = ref.phonetic0
      if (!item.phonetic1 && ref.phonetic1) item.phonetic1 = ref.phonetic1
      if ((!item.sentences || item.sentences.length === 0) && ref.sentences?.length) {
        item.sentences = ref.sentences
      }
      if ((!item.phrases || item.phrases.length === 0) && ref.phrases?.length) {
        item.phrases = ref.phrases
      }
      if ((!item.synos || item.synos.length === 0) && ref.synos?.length) {
        item.synos = ref.synos
      }
      if ((!item.relWords || !item.relWords.rels?.length) && ref.relWords?.rels?.length) {
        item.relWords = ref.relWords
      }
      if ((!item.etymology || item.etymology.length === 0) && ref.etymology?.length) {
        item.etymology = ref.etymology
      }
      if (item.sentences?.length) matchedSentences++
      if (item.phonetic0 || item.phonetic1) matchedPhonetic++
    }
    fs.writeFileSync(filePath, JSON.stringify(list), 'utf8')
    const pct = list.length ? Math.round((matchedSentences / list.length) * 100) : 0
    console.log(
      `Enriched ${file}: ${matchedSentences}/${list.length} (${pct}%) have sentences, ${matchedPhonetic}/${list.length} have phonetics`
    )
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
