import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const BASE_URL = 'https://raw.githubusercontent.com/Kaiyiwing/qwerty-learner/master/public/dicts/'

// 精选 4 大类共 10 本现成完整开源词库（来自 Kaiyiwing/qwerty-learner）
const DICTS = [
  // 1. 极客职场
  {
    id: 2001,
    enName: 'coder-dict',
    name: 'Coder Dict 程序员高频词',
    description: '程序员开发与阅读技术文档最高频的 1700 个英语单词（开源现成词库）',
    sourceFile: 'it-words.json',
    targetFile: 'Coder_Dict.json',
    language: 'en',
    categoryId: 10,
    category: '极客职场',
    tags: ['程序员', '技术英语'],
    recommended: true,
  },
  {
    id: 2002,
    enName: 'linux-command',
    name: 'Linux 常用命令',
    description: 'Linux 终端与运维高频命令集，边打字边记命令（开源现成词库）',
    sourceFile: 'linux-command.json',
    targetFile: 'Linux_Command.json',
    language: 'en',
    categoryId: 10,
    category: '极客职场',
    tags: ['Linux', '命令行'],
    recommended: true,
  },
  {
    id: 2003,
    enName: 'bec-business',
    name: 'BEC 商务英语',
    description: '外企办公、邮件沟通与商务场景常用英语词汇（开源现成词库）',
    sourceFile: 'BEC_2_T.json',
    targetFile: 'BEC_2_T.json',
    language: 'en',
    categoryId: 10,
    category: '极客职场',
    tags: ['商务英语', '职场'],
    recommended: false,
  },

  // 2. 反内卷·真实高频
  {
    id: 2004,
    enName: 'coca-common-5000',
    name: 'COCA 最常用 5000 词',
    description: '按真实美语语料库使用频率排序的 5000 核心词，带中文释义（开源现成词库）',
    sourceFile: 'common5000.json',
    targetFile: 'COCA_Common_5000.json',
    language: 'en',
    categoryId: 11,
    category: '反内卷高频',
    tags: ['COCA', '真实高频'],
    recommended: true,
  },
  {
    id: 2005,
    enName: 'oxford-3000',
    name: '牛津 3000 核心词',
    description: '牛津词典精选最实用英语核心词汇（开源现成词库）',
    sourceFile: 'Oxford3000.json',
    targetFile: 'Oxford3000.json',
    language: 'en',
    categoryId: 11,
    category: '反内卷高频',
    tags: ['牛津核心', '实用英语'],
    recommended: false,
  },
  {
    id: 2006,
    enName: 'zero-to-talk',
    name: '0基础到能交流·日常核心词',
    description: '日常口语交流最高频的实用核心词汇（开源现成词库）',
    sourceFile: 'zero_to_talk.json',
    targetFile: 'Zero_To_Talk.json',
    language: 'en',
    categoryId: 11,
    category: '反内卷高频',
    tags: ['日常交流', '口语'],
    recommended: false,
  },

  // 3. 科研论文
  {
    id: 2007,
    enName: 'ai-for-science',
    name: 'AI for Science 科研词汇',
    description: 'AI 与交叉学科科研论文常用英语词汇（开源现成词库）',
    sourceFile: 'ai_for_science.json',
    targetFile: 'AI_For_Science.json',
    language: 'en',
    categoryId: 12,
    category: '科研论文',
    tags: ['科研', 'AI for Science'],
    recommended: true,
  },
  {
    id: 2008,
    enName: 'ai-machine-learning',
    name: '人工智能与机器学习词汇',
    description: '机器学习、深度学习与顶会论文高频英语词汇（开源现成词库）',
    sourceFile: 'ai_machine_learning.json',
    targetFile: 'AI_Machine_Learning.json',
    language: 'en',
    categoryId: 12,
    category: '科研论文',
    tags: ['机器学习', '论文'],
    recommended: false,
  },
  {
    id: 2009,
    enName: 'academic-discussion',
    name: '学术讨论与论文写作高频词',
    description: '学术讨论、论证表达与英文写作常用核心词（开源现成词库）',
    sourceFile: 'TOEFL-AcademicDiscussion.json',
    targetFile: 'Academic_Discussion.json',
    language: 'en',
    categoryId: 12,
    category: '科研论文',
    tags: ['论文写作', '学术讨论'],
    recommended: false,
  },

  // 4. 趣味日语（罗马音盲打，带假名/汉字和中文释义）
  {
    id: 2010,
    enName: 'jp-basic-zh',
    name: '日语常见词（罗马音+中文）',
    description: '日语日常最高频基础词，显示假名/汉字，英文键盘敲罗马音即可练习（开源现成词库）',
    sourceFile: 'Japanesebasicword_zh.json',
    targetFile: 'Japanese_Basic_ZH.json',
    language: 'ja',
    categoryId: 13,
    category: '趣味日语',
    tags: ['日语入门', '罗马音'],
    recommended: true,
  },
  {
    id: 2011,
    enName: 'jp-n5-zh',
    name: '日语 JLPT N5（罗马音+中文）',
    description: '日语能力考 N5 完整词汇表，带中文翻译与假名提示（开源现成词库）',
    sourceFile: 'JapVocabList.N5_zh.json',
    targetFile: 'Japanese_N5_ZH.json',
    language: 'ja',
    categoryId: 13,
    category: '趣味日语',
    tags: ['JLPT N5', '日语'],
    recommended: false,
  },
]

function parseTransItem(str) {
  const s = String(str || '').trim()
  const match = s.match(/^([a-zA-Z]+\.)\s*(.*)$/)
  if (match) {
    return { pos: match[1], cn: match[2] || s }
  }
  return { pos: '', cn: s }
}

function convertEntry(raw, idx, idBase, langType) {
  const word = String(raw.name || raw.word || '').trim()
  const transArr = Array.isArray(raw.trans)
    ? raw.trans.filter(Boolean).map(parseTransItem)
    : raw.trans
      ? [parseTransItem(raw.trans)]
      : []

  // 日语词库通常用 notation 存假名/汉字
  const p0 = raw.notation || raw.ukphone || raw.usphone || ''
  const p1 = raw.usphone || raw.notation || raw.ukphone || ''

  return {
    id: idBase + idx,
    word,
    phonetic0: String(p0).trim(),
    phonetic1: String(p1).trim(),
    trans: transArr,
    sentences: [],
    phrases: [],
    synos: [],
    relWords: { root: '', rels: [] },
    etymology: [],
    inflections: null,
    e2e: null,
    examsSrc: null,
    langType,
  }
}

async function main() {
  // 清理之前自生成的 4 个演示词库文件
  const oldFiles = [
    'public/dicts/en/word/Geek_Workplace.json',
    'public/dicts/en/word/Anti_Involution_Daily.json',
    'public/dicts/en/word/Academic_Paper.json',
    'public/dicts/ja/word/Fun_Japanese.json',
    'scripts/generate-custom-dicts.mjs',
  ]
  for (const rel of oldFiles) {
    const p = path.join(rootDir, rel)
    if (fs.existsSync(p)) fs.unlinkSync(p)
  }

  const metas = []
  for (const d of DICTS) {
    const url = BASE_URL + d.sourceFile
    const res = await fetch(url)
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`)
    }
    const rawList = await res.json()
    const idBase = d.id * 10000
    const converted = rawList
      .filter(item => item && (item.name || item.word))
      .map((item, idx) => convertEntry(item, idx, idBase, d.language))

    const outRel = `public/dicts/${d.language}/word/${d.targetFile}`
    const outPath = path.join(rootDir, outRel)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, JSON.stringify(converted), 'utf8')
    console.log(`Imported ${d.name}: ${converted.length} words -> ${outRel}`)

    metas.push({
      id: d.id,
      enName: d.enName,
      name: d.name,
      description: d.description,
      categoryId: d.categoryId,
      url: d.targetFile,
      length: converted.length,
      language: d.language,
      translateLanguage: 'zh_CN',
      version: 1,
      type: 'word',
      isDefault: false,
      recommended: d.recommended,
      userId: '00000000-0000-0000-0000-000000000001',
      createdAt: '2026-12-24 16:08:00',
      updatedAt: '2026-12-24 16:08:00',
      cover: null,
      hidden: false,
      category: d.category,
      tags: d.tags,
    })
  }

  // 保留原版自带的 CET-4（id: 1），去掉旧的 1001-1004 和重复的 2001-2011
  const removeIds = new Set([1001, 1002, 1003, 1004, ...metas.map(m => m.id)])

  const allPath = path.join(rootDir, 'public/list/word.json')
  const existingAll = JSON.parse(fs.readFileSync(allPath, 'utf8')).filter(x => !removeIds.has(x.id))
  const mergedAll = [...metas, ...existingAll]
  fs.writeFileSync(allPath, JSON.stringify(mergedAll, null, 2), 'utf8')

  const recPath = path.join(rootDir, 'public/list/recommend_word.json')
  const existingRec = JSON.parse(fs.readFileSync(recPath, 'utf8')).filter(x => !removeIds.has(x.id))
  const mergedRec = [...metas.filter(m => m.recommended), ...existingRec]
  fs.writeFileSync(recPath, JSON.stringify(mergedRec, null, 2), 'utf8')

  console.log(`Updated word.json (${mergedAll.length} dicts) & recommend_word.json (${mergedRec.length} dicts)`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
