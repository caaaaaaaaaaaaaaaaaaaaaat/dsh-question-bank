import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  NotebookError, diceSimilarity, digest, formatCode, normalizeStem, photoTypes, rectangle, sanitizeSvg, text,
} from './store/shared.js'
import { createPaperStore } from './store/papers.js'
import { STANDARD_ERROR_TYPES, createMistakeStore } from './store/mistakes.js'

export { NotebookError, STANDARD_ERROR_TYPES, formatCode, normalizeStem, sanitizeSvg }

const defaults = {
  chapter: null,
  autoChapter: true,
  tags: true,
  answer: false,
  analysis: false,
  redrawDirtyDiagrams: false,
  enableErrorNotebook: true,
  modelProvider: '',
  modelId: '',
}

function content(input, previous, hasPhoto) {
  const tags = input.tags ?? previous?.tags ?? []
  const figures = input.figures ?? previous?.figures ?? []
  const diagrams = input.diagrams ?? previous?.diagrams ?? []
  if (!Array.isArray(tags) || tags.length > 20) throw new NotebookError('知识点最多 20 个。')
  if (!Array.isArray(figures) || figures.length > 8 || (figures.length && !hasPhoto)) {
    throw new NotebookError('附图须关联原图，每道题最多 8 张。')
  }
  if (!Array.isArray(diagrams) || diagrams.length > 4) {
    throw new NotebookError('每道题最多保存 4 张重绘矢量图。')
  }
  const cleanDiagrams = diagrams.map(item => {
    const obj = typeof item === 'string' ? { svg: item } : item
    if (!obj || typeof obj !== 'object') throw new NotebookError('矢量图格式无效。')
    return {
      svg: sanitizeSvg(obj.svg),
      caption: text(obj.caption, 120, '图注'),
      reason: text(obj.reason, 200, '重绘原因'),
      source: obj.source === 'user' ? 'user' : 'ai',
    }
  })
  const answer = text(input.answer ?? previous?.answer, 16000, '答案')
  const analysis = text(input.analysis ?? previous?.analysis, 16000, '解析')
  const rawOrigin = input.origin ?? previous?.origin ?? 'intake'
  const origin = rawOrigin === 'ai_generated' ? 'ai_generated' : 'intake'
  const rawDiff = input.difficulty ?? previous?.difficulty ?? ''
  const difficulty = ['easy', 'same', 'hard'].includes(rawDiff) ? rawDiff : ''
  const parentQuestionId = text(input.parentQuestionId ?? previous?.parentQuestionId ?? '', 80, '母题编号') || null
  return {
    title: text(input.title ?? previous?.title, 180, '标题'),
    stem: text(input.stem ?? previous?.stem, 28000, '题干', true),
    type: text(input.type ?? previous?.type, 40, '题型'),
    tags: [...new Set(tags.map(tag => text(tag, 40, '知识点', true)))],
    answer, analysis,
    aiAnswer: Boolean(answer && (previous ? previous.aiAnswer && answer === previous.answer : input.aiAnswer)),
    aiAnalysis: Boolean(analysis && (previous ? previous.aiAnalysis && analysis === previous.analysis : input.aiAnalysis)),
    review: text(input.review ?? previous?.review, 1000, '待核对事项'),
    figures: figures.map(rectangle),
    diagrams: cleanDiagrams,
    origin,
    difficulty,
    parentQuestionId,
  }
}

const v5ExtensionSchema = `
  CREATE TABLE IF NOT EXISTS cart_items (
    bucket TEXT NOT NULL DEFAULT 'bank' CHECK(bucket IN ('bank', 'mistake')),
    question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    section_name TEXT NOT NULL DEFAULT '',
    score REAL NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    mistake_id TEXT DEFAULT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY (bucket, question_id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS papers (
    id TEXT PRIMARY KEY,
    bucket TEXT NOT NULL DEFAULT 'bank' CHECK(bucket IN ('bank', 'mistake')),
    title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180),
    subtitle TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL DEFAULT 'blank',
    student_id TEXT DEFAULT NULL,
    config TEXT NOT NULL CHECK(json_valid(config)),
    created TEXT NOT NULL,
    updated TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS paper_items (
    id TEXT PRIMARY KEY,
    paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    section_name TEXT NOT NULL DEFAULT '',
    score REAL NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    mistake_id TEXT DEFAULT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS paper_items_paper ON paper_items(paper_id, sort_order);

  CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE CHECK(length(name) BETWEEN 1 AND 80),
    grade TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0,
    created TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
    name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 60),
    code TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    ai_report TEXT NOT NULL DEFAULT '',
    ai_report_at TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0,
    created TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS students_class ON students(class_id);
  CREATE TABLE IF NOT EXISTS mistake_records (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    paper_id TEXT DEFAULT NULL REFERENCES papers(id) ON DELETE SET NULL,
    exam_label TEXT NOT NULL DEFAULT '',
    error_type TEXT NOT NULL DEFAULT '',
    diagnosis TEXT NOT NULL DEFAULT '',
    student_work_image TEXT REFERENCES images(id) ON DELETE SET NULL,
    student_work_region TEXT NOT NULL DEFAULT 'null' CHECK(json_valid(student_work_region)),
    mastery TEXT NOT NULL DEFAULT 'new' CHECK(mastery IN ('new', 'reviewing', 'mastered')),
    wrong_count INTEGER NOT NULL DEFAULT 1,
    review_stage INTEGER NOT NULL DEFAULT 0,
    next_review_at TEXT DEFAULT NULL,
    occurred_at TEXT NOT NULL,
    updated TEXT NOT NULL,
    UNIQUE(student_id, question_id)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS mistakes_student ON mistake_records(student_id, mastery, next_review_at);
  CREATE INDEX IF NOT EXISTS mistakes_question ON mistake_records(question_id);
  CREATE TABLE IF NOT EXISTS mistake_reviews (
    id TEXT PRIMARY KEY,
    mistake_id TEXT NOT NULL REFERENCES mistake_records(id) ON DELETE CASCADE,
    outcome TEXT NOT NULL CHECK(outcome IN ('wrong', 'pass')),
    note TEXT NOT NULL DEFAULT '',
    image TEXT REFERENCES images(id) ON DELETE SET NULL,
    created TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS mistake_reviews_mid ON mistake_reviews(mistake_id, created);
`

const schema = `
  CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY, parent TEXT REFERENCES folders(id), name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
    depth INTEGER NOT NULL CHECK(depth BETWEEN 0 AND 2)
  ) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS folders_siblings ON folders (coalesce(parent, ''), name);
  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY, chapter TEXT REFERENCES folders(id), request TEXT NOT NULL, number TEXT NOT NULL,
    body TEXT NOT NULL CHECK(json_valid(body)), created TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0),
    seq INTEGER NOT NULL DEFAULT 0,
    chapter_label TEXT NOT NULL DEFAULT '未归类',
    tags_text TEXT NOT NULL DEFAULT '',
    stem_norm TEXT NOT NULL DEFAULT '',
    UNIQUE(request, number)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS questions_chapter ON questions(chapter);
  CREATE INDEX IF NOT EXISTS questions_chapter_seq ON questions(chapter, seq);
  CREATE INDEX IF NOT EXISTS questions_stem_norm ON questions(stem_norm);
  CREATE TABLE IF NOT EXISTS images (
    id TEXT PRIMARY KEY, mediaType TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, data BLOB NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY, question TEXT NOT NULL REFERENCES questions(id), image TEXT REFERENCES images(id),
    note TEXT NOT NULL, number TEXT NOT NULL, region TEXT NOT NULL CHECK(json_valid(region)),
    session TEXT, message TEXT, created TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS sources_question ON sources(question);
  CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id = 1), value TEXT NOT NULL CHECK(json_valid(value))) STRICT;
  ${v5ExtensionSchema}
  PRAGMA user_version = 6;
`

export function openNotebook(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  let txDepth = 0
  function transaction(fn, mode = 'IMMEDIATE') {
    if (txDepth > 0) {
      const sp = 'sp_' + (++txDepth)
      db.exec(`SAVEPOINT ${sp}`)
      try {
        const result = fn()
        db.exec(`RELEASE SAVEPOINT ${sp}`)
        txDepth--
        return result
      } catch (error) {
        db.exec(`ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}`)
        txDepth--
        throw error
      }
    }
    txDepth = 1
    db.exec(`BEGIN ${mode}`)
    try {
      const result = fn()
      db.exec('COMMIT')
      txDepth = 0
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      txDepth = 0
      throw error
    }
  }

  const all = (sql, ...parameters) => db.prepare(sql).all(...parameters)
  const one = (sql, ...parameters) => db.prepare(sql).get(...parameters)
  const run = (sql, ...parameters) => db.prepare(sql).run(...parameters)
  const folder = id => id && one('SELECT * FROM folders WHERE id = ?', id)

  function chapterLabelFor(chapterId) {
    if (!chapterId) return '未归类'
    const chain = []
    for (let node = folder(chapterId); node; node = node.parent ? folder(node.parent) : null) {
      chain.unshift(node.name)
    }
    return chain.join(' / ') || '未归类'
  }

  function backfillMetadata() {
    const rows = all('SELECT id, chapter, body, seq FROM questions ORDER BY rowid')
    const counters = new Map()
    for (const r of rows) {
      const key = r.chapter ?? '__uncat__'
      let seq = r.seq
      if (!seq || seq <= 0) {
        seq = (counters.get(key) || 0) + 1
      }
      counters.set(key, Math.max(counters.get(key) || 0, seq))
      const parsed = JSON.parse(r.body)
      const label = chapterLabelFor(r.chapter)
      const tagsText = Array.isArray(parsed.tags) ? parsed.tags.join(' ') : ''
      const norm = normalizeStem(parsed.stem)
      run('UPDATE questions SET seq = ?, chapter_label = ?, tags_text = ?, stem_norm = ? WHERE id = ?',
        seq, label, tagsText, norm, r.id)
    }
  }

  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;')
    const version = db.prepare('PRAGMA user_version').get().user_version
    if (version > 6) throw new NotebookError('此题库来自更高版本。')
    if (version === 0) {
      transaction(() => db.exec(schema))
    } else if (version < 6) {
      db.exec('PRAGMA foreign_keys = OFF;')
      try {
        transaction(() => {
          if (version === 1) {
            db.exec(`
              CREATE TABLE questions_v3 (
                id TEXT PRIMARY KEY, chapter TEXT REFERENCES folders(id), request TEXT NOT NULL, number TEXT NOT NULL,
                body TEXT NOT NULL CHECK(json_valid(body)), created TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0),
                seq INTEGER NOT NULL DEFAULT 0,
                chapter_label TEXT NOT NULL DEFAULT '未归类',
                tags_text TEXT NOT NULL DEFAULT '',
                stem_norm TEXT NOT NULL DEFAULT '',
                UNIQUE(request, number)
              ) STRICT;
              INSERT INTO questions_v3 (id, chapter, request, number, body, created, revision)
                SELECT id, chapter, request, number, body, created, revision FROM questions;
              DROP TABLE questions;
              ALTER TABLE questions_v3 RENAME TO questions;
            `)
          } else if (version === 2) {
            const cols = new Set(all('PRAGMA table_info(questions)').map(c => c.name))
            if (!cols.has('seq')) db.exec('ALTER TABLE questions ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;')
            if (!cols.has('chapter_label')) db.exec("ALTER TABLE questions ADD COLUMN chapter_label TEXT NOT NULL DEFAULT '未归类';")
            if (!cols.has('tags_text')) db.exec("ALTER TABLE questions ADD COLUMN tags_text TEXT NOT NULL DEFAULT '';")
            if (!cols.has('stem_norm')) db.exec("ALTER TABLE questions ADD COLUMN stem_norm TEXT NOT NULL DEFAULT '';")
          }
          if (version < 3) {
            db.exec(`
              CREATE INDEX IF NOT EXISTS questions_chapter ON questions(chapter);
              CREATE INDEX IF NOT EXISTS questions_chapter_seq ON questions(chapter, seq);
              CREATE INDEX IF NOT EXISTS questions_stem_norm ON questions(stem_norm);
            `)
            backfillMetadata()
          }
          if (version === 4) {
            // Upgrade v4 cart_items & papers to include bucket ('bank' | 'mistake')
            const cartCols = new Set(all('PRAGMA table_info(cart_items)').map(c => c.name))
            if (!cartCols.has('bucket')) {
              db.exec(`
                CREATE TABLE cart_items_v5 (
                  bucket TEXT NOT NULL DEFAULT 'bank' CHECK(bucket IN ('bank', 'mistake')),
                  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
                  section_name TEXT NOT NULL DEFAULT '',
                  score REAL NOT NULL DEFAULT 0,
                  sort_order INTEGER NOT NULL DEFAULT 0,
                  mistake_id TEXT DEFAULT NULL,
                  added_at TEXT NOT NULL,
                  PRIMARY KEY (bucket, question_id)
                ) STRICT;
                INSERT INTO cart_items_v5 (bucket, question_id, section_name, score, sort_order, mistake_id, added_at)
                  SELECT CASE WHEN mistake_id IS NOT NULL THEN 'mistake' ELSE 'bank' END,
                    question_id, section_name, score, sort_order, mistake_id, added_at FROM cart_items;
                DROP TABLE cart_items;
                ALTER TABLE cart_items_v5 RENAME TO cart_items;
              `)
            }
            const paperCols = new Set(all('PRAGMA table_info(papers)').map(c => c.name))
            if (!paperCols.has('bucket')) {
              db.exec("ALTER TABLE papers ADD COLUMN bucket TEXT NOT NULL DEFAULT 'bank';")
              db.exec("UPDATE papers SET bucket = 'mistake' WHERE student_id IS NOT NULL OR mode = 'review';")
            }
          }
          db.exec(v5ExtensionSchema)
          const stuCols = new Set(all('PRAGMA table_info(students)').map(c => c.name))
          if (!stuCols.has('ai_report')) db.exec("ALTER TABLE students ADD COLUMN ai_report TEXT NOT NULL DEFAULT '';")
          if (!stuCols.has('ai_report_at')) db.exec("ALTER TABLE students ADD COLUMN ai_report_at TEXT NOT NULL DEFAULT '';")
          db.exec('PRAGMA user_version = 6;')
        })
      } finally {
        db.exec('PRAGMA foreign_keys = ON;')
      }
    }
  } catch (error) {
    db.close()
    throw error
  }

  const row = id => one('SELECT * FROM questions WHERE id = ?', id)
  const decode = ({ body, ...fields }) => ({
    ...fields,
    code: formatCode(fields.seq),
    ...JSON.parse(body),
  })
  const sourcesFor = id => all(`SELECT s.*, i.width, i.height FROM sources s
    LEFT JOIN images i ON s.image = i.id WHERE s.question = ? ORDER BY s.rowid`, id)
    .map(source => ({ ...source, region: JSON.parse(source.region) }))
  const settings = () => ({
    ...defaults,
    ...JSON.parse(one('SELECT value FROM settings WHERE id = 1')?.value ?? '{}'),
  })
  const checkChapter = id => {
    if (folder(id)?.depth !== 2) throw new NotebookError('请先选定一个章节。')
  }
  const normalizeChapter = id => {
    if (id === null || id === undefined || id === '') return null
    checkChapter(id)
    return id
  }
  const nextSeq = chapterId => {
    const maxRow = chapterId === null
      ? one('SELECT coalesce(max(seq), 0) AS m FROM questions WHERE chapter IS NULL')
      : one('SELECT coalesce(max(seq), 0) AS m FROM questions WHERE chapter = ?', chapterId)
    return (maxRow?.m || 0) + 1
  }
  const writeFolder = (id, parent, name, depth) => {
    if (one('SELECT id FROM folders WHERE parent IS ? AND name = ? AND id != ?', parent, name, id)) {
      throw new NotebookError('这个目录下已有同名项目。')
    }
    run('INSERT INTO folders VALUES (?, ?, ?, ?)', id, parent, name, depth)
  }
  function savePhoto(photo) {
    if (!photo) return null
    const { mediaType, width, height, data } = photo
    if (!photoTypes.has(mediaType) || !(data instanceof Uint8Array) || !data.length || data.length > 8 * 1024 * 1024
      || !Number.isInteger(width) || width < 1 || width > 16384 || !Number.isInteger(height) || height < 1 || height > 16384) {
      throw new NotebookError('图片格式、尺寸或文件大小无法保存。')
    }
    const id = digest(data)
    run('INSERT OR IGNORE INTO images VALUES (?, ?, ?, ?, ?)', id, mediaType, width, height, data)
    return id
  }
  function gcOrphanImages() {
    run(`DELETE FROM images WHERE id NOT IN (
      SELECT image FROM sources WHERE image IS NOT NULL
      UNION
      SELECT student_work_image FROM mistake_records WHERE student_work_image IS NOT NULL
      UNION
      SELECT image FROM mistake_reviews WHERE image IS NOT NULL
    )`)
  }
  function insertSource(id, input, photo, number = '', session = null, message = null, created = new Date().toISOString()) {
    const note = text(input.note, 2000, '来源备注')
    const region = input.region == null ? null : rectangle(input.region)
    if (region && !photo) throw new NotebookError('图片区域须关联原图。')
    run('INSERT INTO sources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', randomUUID(), id, photo,
      note, number, JSON.stringify(region), session, message, created)
  }
  function savePreferences(input) {
    const next = { ...settings() }
    if (input.chapter !== undefined) {
      if (input.chapter !== null && input.chapter !== '') checkChapter(input.chapter)
      next.chapter = input.chapter || null
    }
    for (const key of ['autoChapter', 'tags', 'answer', 'analysis', 'redrawDirtyDiagrams', 'enableErrorNotebook']) {
      if (typeof input[key] === 'boolean') next[key] = input[key]
    }
    if (input.modelProvider !== undefined || input.modelId !== undefined) {
      const provider = text(input.modelProvider ?? '', 120, '模型提供方')
      const modelId = text(input.modelId ?? '', 200, '模型编号')
      if (!provider || !modelId) {
        next.modelProvider = ''
        next.modelId = ''
      } else {
        next.modelProvider = provider
        next.modelId = modelId
      }
    }
    run('INSERT INTO settings VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET value=excluded.value', JSON.stringify(next))
    return next
  }
  function refreshChapterLabels() {
    const rows = all('SELECT id, chapter FROM questions')
    for (const r of rows) {
      run('UPDATE questions SET chapter_label = ? WHERE id = ?', chapterLabelFor(r.chapter), r.id)
    }
  }
  const overview = () => ({
    folders: all('SELECT * FROM folders ORDER BY depth, rowid').map(node => ({ ...node })),
    preferences: settings(),
    counts: all(`SELECT chapter, count(*) AS total, sum(json_extract(body, '$.review') != '') AS review
      FROM questions GROUP BY chapter`).map(count => ({ ...count })),
  })

  function findDuplicates({ chapter = null, uncategorized = false, chapterLabel = '', tags = [], stem = '', q = '', limit = 15 } = {}) {
    const norm = normalizeStem(stem)
    const labelNeedle = text(chapterLabel, 120, '章节标签').toLowerCase()
    const queryNeedle = text(q, 160, '搜索').toLowerCase()
    const tagList = Array.isArray(tags) ? tags.map(t => String(t).trim()).filter(Boolean) : []
    const candidates = new Map()

    if (norm) {
      for (const r of all('SELECT * FROM questions WHERE stem_norm = ? LIMIT 10', norm)) {
        candidates.set(r.id, { row: r, similarity: 1, exact: true })
      }
    }

    const scoped = all(`SELECT q.* FROM questions q
      WHERE (? = 0 OR q.chapter IS NULL)
      AND (? IS NULL OR q.chapter = ?)
      AND (? = '' OR instr(lower(q.chapter_label), ?) > 0)
      AND (? = '' OR instr(lower(q.chapter_label || ' ' || q.tags_text || ' ' || json_extract(q.body,'$.title') || ' ' || json_extract(q.body,'$.stem')), ?) > 0)
      ORDER BY q.rowid DESC LIMIT 200`,
    uncategorized ? 1 : 0,
    uncategorized ? null : chapter, uncategorized ? null : chapter,
    labelNeedle, labelNeedle,
    queryNeedle, queryNeedle)

    for (const r of scoped) {
      if (candidates.has(r.id)) continue
      const parsed = JSON.parse(r.body)
      const tagOverlap = tagList.length && parsed.tags?.length
        ? parsed.tags.some(t => tagList.includes(t))
        : false
      const sim = norm ? diceSimilarity(norm, r.stem_norm || normalizeStem(parsed.stem)) : (tagOverlap ? 0.5 : 0.3)
      if (!norm || sim >= 0.45 || (tagOverlap && sim >= 0.3)) {
        candidates.set(r.id, { row: r, similarity: Number(sim.toFixed(3)), exact: norm ? r.stem_norm === norm : false })
      }
    }

    return [...candidates.values()]
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, Math.min(limit, 30))
      .map(({ row: r, similarity, exact }) => {
        const d = decode(r)
        return {
          id: d.id, seq: d.seq, code: d.code, chapter: d.chapter, chapterLabel: d.chapter_label,
          title: d.title, type: d.type, stem: d.stem.slice(0, 260), tags: d.tags,
          similarity, exact,
        }
      })
  }

  function listDuplicateGroups({ chapter = null, uncategorized = false, book = null, subject = null } = {}) {
    const onlyUncat = uncategorized ? 1 : 0
    const rows = all(`SELECT q.* FROM questions q
      LEFT JOIN folders ch ON ch.id = q.chapter
      LEFT JOIN folders bk ON bk.id = ch.parent
      LEFT JOIN folders sb ON sb.id = bk.parent
      WHERE (? = 0 OR q.chapter IS NULL)
      AND (? = 1 OR ? IS NULL OR q.chapter = ?)
      AND (? = 1 OR ? IS NULL OR bk.id = ?)
      AND (? = 1 OR ? IS NULL OR sb.id = ?)
      ORDER BY q.rowid ASC LIMIT 500`,
    onlyUncat, onlyUncat, chapter, chapter, onlyUncat, book, book, onlyUncat, subject, subject)
      .map(decode)

    const visited = new Set()
    const groups = []
    for (let i = 0; i < rows.length; i++) {
      if (visited.has(rows[i].id)) continue
      const baseItem = rows[i]
      const baseNorm = baseItem.stem_norm || normalizeStem(baseItem.stem)
      const cluster = [{ ...baseItem, stem: baseItem.stem.slice(0, 220), similarity: 1 }]
      for (let j = i + 1; j < rows.length; j++) {
        if (visited.has(rows[j].id)) continue
        const other = rows[j]
        const otherNorm = other.stem_norm || normalizeStem(other.stem)
        const sim = baseNorm && otherNorm ? diceSimilarity(baseNorm, otherNorm) : 0
        if (baseNorm === otherNorm || sim >= 0.72) {
          visited.add(other.id)
          cluster.push({ ...other, stem: other.stem.slice(0, 220), similarity: Number(sim.toFixed(2)) })
        }
      }
      if (cluster.length > 1) {
        visited.add(baseItem.id)
        groups.push({
          key: baseItem.id,
          exact: cluster.every(c => c.similarity === 1),
          items: cluster.map(({ id, seq, code, chapter: ch, chapter_label, title, type, stem, tags, answer, analysis, figures, similarity }) => ({
            id, seq, code, chapter: ch, chapterLabel: chapter_label, title, type, stem, tags,
            hasAnswer: Boolean(answer), hasAnalysis: Boolean(analysis), figureCount: figures?.length ?? 0, similarity,
          })),
        })
      }
    }
    return groups
  }

  const paperStore = createPaperStore({ all, one, run, transaction, decode })
  const mistakeStore = createMistakeStore({ all, one, run, transaction, decode, savePhoto, gcOrphanImages })

  return {
    close: () => db.close(),
    overview,
    intakeResults(session) {
      return all(`SELECT DISTINCT q.id, q.seq, q.number, q.chapter, q.chapter_label AS chapterLabel, f.name AS chapterName,
        json_extract(q.body,'$.title') AS title,
        substr(json_extract(q.body,'$.stem'), 1, 90) AS stem,
        json_extract(q.body,'$.type') AS type,
        json_extract(q.body,'$.review') AS review
        FROM sources s
        JOIN questions q ON q.id = s.question
        LEFT JOIN folders f ON f.id = q.chapter
        WHERE s.session = ? ORDER BY q.rowid`, session).map(entry => ({ ...entry, code: formatCode(entry.seq) }))
    },
    preferences: input => transaction(() => savePreferences(input)),
    createPath(input) {
      return transaction(() => {
        let node
        for (const [depth, field] of ['subject', 'book', 'chapter'].entries()) {
          const name = text(input[field], 120, ['学科', '教材', '章节'][depth], true)
          const parent = node?.id ?? null
          node = one('SELECT * FROM folders WHERE parent IS ? AND name = ?', parent, name)
          if (!node) {
            node = { id: randomUUID(), parent, name, depth }
            writeFolder(node.id, parent, name, depth)
          }
        }
        savePreferences({ chapter: node.id })
        return { ...node }
      })
    },
    createFolder({ parent = null, name }) {
      return transaction(() => {
        const ancestor = folder(parent)
        if (parent !== null && (!ancestor || ancestor.depth === 2)) throw new NotebookError('请从现有学科或教材创建下一级。')
        const node = { id: randomUUID(), parent, name: text(name, 120, '目录名称', true), depth: ancestor ? ancestor.depth + 1 : 0 }
        writeFolder(node.id, node.parent, node.name, node.depth)
        if (node.depth === 2) savePreferences({ chapter: node.id })
        return node
      })
    },
    renameFolder(id, name) {
      return transaction(() => {
        const node = folder(id)
        if (!node) throw new NotebookError('目录已不存在。')
        const next = text(name, 120, '目录名称', true)
        if (one('SELECT id FROM folders WHERE parent IS ? AND name = ? AND id != ?', node.parent, next, id)) {
          throw new NotebookError('这个目录下已有同名项目。')
        }
        run('UPDATE folders SET name = ? WHERE id = ?', next, id)
        refreshChapterLabels()
      })
    },
    deleteFolder(id) {
      return transaction(() => {
        const root = folder(id)
        if (!root) throw new NotebookError('目录已不存在。')
        const allFolders = all('SELECT id, parent, depth FROM folders')
        const toDelete = new Set([root.id])
        let grew = true
        while (grew) {
          grew = false
          for (const f of allFolders) {
            if (f.parent && toDelete.has(f.parent) && !toDelete.has(f.id)) {
              toDelete.add(f.id)
              grew = true
            }
          }
        }
        let movedQuestions = 0
        for (const fid of toDelete) {
          const affected = all('SELECT id FROM questions WHERE chapter = ? ORDER BY rowid', fid)
          for (const q of affected) {
            const seq = nextSeq(null)
            run("UPDATE questions SET chapter = NULL, seq = ?, chapter_label = '未归类', revision = revision + 1 WHERE id = ?", seq, q.id)
            movedQuestions++
          }
        }
        const curPrefs = settings()
        if (curPrefs.chapter && toDelete.has(curPrefs.chapter)) {
          savePreferences({ chapter: null })
        }
        const ordered = allFolders.filter(f => toDelete.has(f.id)).sort((a, b) => b.depth - a.depth)
        for (const f of ordered) {
          run('DELETE FROM folders WHERE id = ?', f.id)
        }
        return { deletedFolders: ordered.length, movedQuestions }
      })
    },
    clearAll() {
      return transaction(() => {
        db.exec(`
          DELETE FROM mistake_reviews;
          DELETE FROM mistake_records;
          DELETE FROM students;
          DELETE FROM classes;
          DELETE FROM paper_items;
          DELETE FROM papers;
          DELETE FROM cart_items;
          DELETE FROM sources;
          DELETE FROM images;
          DELETE FROM questions;
          DELETE FROM folders;
        `)
        const cur = settings()
        savePreferences({ ...cur, chapter: null })
      })
    },
    search({ chapter = null, uncategorized = false, book = null, subject = null, q = '', tag = '', type = '', review = false, reviewState = '', hasAnswer = '', hasAnalysis = '', hasTags = '', origin = 'all', sort = 'recent', minMistakes = 0, limit = 40, offset = 0 }) {
      const needle = text(q, 160, '搜索').toLowerCase()
      const chosenTag = text(tag, 40, '知识点')
      const chosenType = text(type, 40, '题型')
      const resolvedReview = reviewState || (review ? 'pending' : 'all')
      const resolvedOrigin = ['intake', 'ai_generated'].includes(origin) ? origin : 'all'
      const onlyUncat = uncategorized ? 1 : 0
      const chFilter = onlyUncat ? null : chapter
      const bkFilter = onlyUncat ? null : book
      const sbFilter = onlyUncat ? null : subject
      const orderClause = sort === 'mistakes' ? 'mistakeCount DESC, q.rowid DESC' : 'q.rowid DESC'
      const minM = Math.max(0, Number(minMistakes) || 0)
      if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0) throw new NotebookError('分页参数无效。')
      return all(`SELECT q.*,
          src.image AS srcImage, src.region AS srcRegion, img.width AS srcWidth, img.height AS srcHeight,
          (SELECT count(*) FROM mistake_records mr WHERE mr.question_id = q.id) AS mistakeCount
        FROM questions q
        LEFT JOIN folders ch ON ch.id = q.chapter
        LEFT JOIN folders bk ON bk.id = ch.parent
        LEFT JOIN folders sb ON sb.id = bk.parent
        LEFT JOIN sources src ON src.id = (
          SELECT s2.id FROM sources s2 WHERE s2.question = q.id AND s2.image IS NOT NULL ORDER BY s2.rowid LIMIT 1
        )
        LEFT JOIN images img ON img.id = src.image
        WHERE (? = 0 OR q.chapter IS NULL)
        AND (? IS NULL OR q.chapter = ?)
        AND (? IS NULL OR bk.id = ?)
        AND (? IS NULL OR sb.id = ?)
        AND (? = 'all' OR (? = 'pending' AND json_extract(q.body,'$.review') != '') OR (? = 'done' AND json_extract(q.body,'$.review') = ''))
        AND (? = '' OR json_extract(q.body,'$.type') = ?)
        AND (? = '' OR EXISTS (SELECT 1 FROM json_each(q.body,'$.tags') WHERE value = ?))
        AND (? = '' OR ? = 'all' OR (? = 'yes' AND json_extract(q.body,'$.answer') != '') OR (? = 'no' AND json_extract(q.body,'$.answer') = ''))
        AND (? = '' OR ? = 'all' OR (? = 'yes' AND json_extract(q.body,'$.analysis') != '') OR (? = 'no' AND json_extract(q.body,'$.analysis') = ''))
        AND (? = '' OR ? = 'all' OR (? = 'yes' AND json_array_length(q.body,'$.tags') > 0) OR (? = 'no' AND json_array_length(q.body,'$.tags') = 0))
        AND (? = 'all' OR (? = 'ai_generated' AND json_extract(q.body,'$.origin') = 'ai_generated') OR (? = 'intake' AND coalesce(json_extract(q.body,'$.origin'), 'intake') != 'ai_generated'))
        AND (? = 0 OR (SELECT count(*) FROM mistake_records mr2 WHERE mr2.question_id = q.id) >= ?)
        AND instr(lower(('#' || printf('%03d', q.seq)) || ' ' || q.seq || ' ' || q.number || ' ' || q.chapter_label || ' ' || q.tags_text || ' ' || json_extract(q.body,'$.title') || ' ' ||
          json_extract(q.body,'$.stem')), ?) > 0
        ORDER BY ${orderClause} LIMIT ? OFFSET ?`,
      onlyUncat,
      chFilter, chFilter, bkFilter, bkFilter, sbFilter, sbFilter,
      resolvedReview, resolvedReview, resolvedReview,
      chosenType, chosenType, chosenTag, chosenTag,
      hasAnswer, hasAnswer, hasAnswer, hasAnswer,
      hasAnalysis, hasAnalysis, hasAnalysis, hasAnalysis,
      hasTags, hasTags, hasTags, hasTags,
      resolvedOrigin, resolvedOrigin, resolvedOrigin,
      minM, minM,
      needle, limit, offset)
        .map(entry => {
          const { srcImage, srcRegion, srcWidth, srcHeight, mistakeCount, ...qRow } = entry
          const { id, seq, code, chapter: scope, chapter_label, number, title, stem, type: qType, tags, review: pending, answer, analysis, figures, diagrams, origin: qOrigin, difficulty, parentQuestionId, created } = decode(qRow)
          const previewSource = srcImage ? {
            image: srcImage,
            width: srcWidth,
            height: srcHeight,
            region: srcRegion ? JSON.parse(srcRegion) : null,
          } : null
          return {
            id, seq, code, chapter: scope, chapterLabel: chapter_label, number, title, stem: stem.slice(0, 320), type: qType, tags, review: pending,
            hasAnswer: Boolean(answer), hasAnalysis: Boolean(analysis),
            figures: figures ?? [],
            diagrams: diagrams ?? [],
            figureCount: (figures?.length ?? 0) + (diagrams?.length ?? 0),
            mistakeCount: Number(mistakeCount) || 0,
            origin: qOrigin === 'ai_generated' ? 'ai_generated' : 'intake',
            difficulty: difficulty || '',
            parentQuestionId: parentQuestionId || null,
            previewSource,
            created,
          }
        })
    },
    findDuplicates,
    listDuplicateGroups,
    tags(scope) {
      const { chapter = null, uncategorized = false, book = null, subject = null } = typeof scope === 'object' && scope !== null ? scope : { chapter: scope ?? null }
      const onlyUncat = uncategorized ? 1 : 0
      return all(`SELECT DISTINCT tag.value FROM questions q
        LEFT JOIN folders ch ON ch.id = q.chapter
        LEFT JOIN folders bk ON bk.id = ch.parent
        LEFT JOIN folders sb ON sb.id = bk.parent,
        json_each(q.body, '$.tags') tag
        WHERE (? = 0 OR q.chapter IS NULL)
        AND (? = 1 OR ? IS NULL OR q.chapter = ?)
        AND (? = 1 OR ? IS NULL OR bk.id = ?)
        AND (? = 1 OR ? IS NULL OR sb.id = ?)
        ORDER BY tag.value LIMIT 500`, onlyUncat, onlyUncat, chapter, chapter, onlyUncat, book, book, onlyUncat, subject, subject).map(tag => tag.value)
    },
    types(scope) {
      const { chapter = null, uncategorized = false, book = null, subject = null } = typeof scope === 'object' && scope !== null ? scope : { chapter: scope ?? null }
      const onlyUncat = uncategorized ? 1 : 0
      return all(`SELECT DISTINCT json_extract(q.body, '$.type') AS value FROM questions q
        LEFT JOIN folders ch ON ch.id = q.chapter
        LEFT JOIN folders bk ON bk.id = ch.parent
        LEFT JOIN folders sb ON sb.id = bk.parent
        WHERE json_extract(q.body, '$.type') != ''
        AND (? = 0 OR q.chapter IS NULL)
        AND (? = 1 OR ? IS NULL OR q.chapter = ?)
        AND (? = 1 OR ? IS NULL OR bk.id = ?)
        AND (? = 1 OR ? IS NULL OR sb.id = ?)
        ORDER BY value LIMIT 100`, onlyUncat, onlyUncat, chapter, chapter, onlyUncat, book, book, onlyUncat, subject, subject).map(r => r.value)
    },
    question(id) {
      const selected = row(id)
      if (!selected) throw new NotebookError('找不到这道题。')
      const decoded = decode(selected)
      const mistakeCount = one('SELECT count(*) AS c FROM mistake_records WHERE question_id = ?', id)?.c || 0
      return {
        ...decoded,
        origin: decoded.origin === 'ai_generated' ? 'ai_generated' : 'intake',
        difficulty: decoded.difficulty || '',
        parentQuestionId: decoded.parentQuestionId || null,
        diagrams: decoded.diagrams ?? [],
        chapterLabel: selected.chapter_label,
        mistakeCount: Number(mistakeCount),
        sources: sourcesFor(id),
      }
    },
    deleteQuestion(id) {
      return transaction(() => {
        const current = row(id)
        if (!current) throw new NotebookError('找不到这道题。')
        run('DELETE FROM sources WHERE question = ?', id)
        run('DELETE FROM questions WHERE id = ?', id)
        gcOrphanImages()
      })
    },
    saveBatch({ chapter = null, request, questions, session = null, message = null, allowDuplicate = false }) {
      return transaction(() => {
        const fallbackChapter = normalizeChapter(chapter)
        const key = text(request, 300, '收录编号', true)
        if (!Array.isArray(questions) || !questions.length || questions.length > 30) throw new NotebookError('每次可收录 1–30 道题。')
        const numbers = new Set()
        const created = new Date().toISOString()
        const saved = []
        for (const input of questions) {
          const number = text(input.number, 40, '题号', true)
          if (numbers.has(number)) throw new NotebookError('同一批次里回复了重复题号，请为不同题目使用不同的题号。')
          numbers.add(number)
          const existing = one('SELECT id, seq, chapter, chapter_label, body FROM questions WHERE request = ? AND number = ?', key, number)
          if (existing) {
            const decoded = decode(existing)
            saved.push({
              id: existing.id, seq: existing.seq, code: formatCode(existing.seq),
              chapter: existing.chapter, chapterLabel: existing.chapter_label,
              number, title: decoded.title, stem: decoded.stem.slice(0, 80), review: decoded.review, duplicate: false,
            })
            continue
          }
          let itemChapter = fallbackChapter
          if (input.chapter !== undefined) {
            if (input.chapter === null || input.chapter === '') {
              itemChapter = null
            } else if (folder(input.chapter)?.depth === 2) {
              itemChapter = input.chapter
            } else {
              itemChapter = null
            }
          }
          const image = savePhoto(input.photo)
          const body = content(input, undefined, image)
          const stemNorm = normalizeStem(body.stem)

          if (!allowDuplicate && stemNorm.length >= 8) {
            const dup = one('SELECT id, seq, chapter, chapter_label, body FROM questions WHERE stem_norm = ? LIMIT 1', stemNorm)
            if (dup) {
              const dupDecoded = decode(dup)
              insertSource(dup.id, { note: input.note || '重复录题自动合并', region: input.region }, image, number, session, message, created)
              saved.push({
                id: dup.id, seq: dup.seq, code: formatCode(dup.seq),
                chapter: dup.chapter, chapterLabel: dup.chapter_label,
                number, title: dupDecoded.title, stem: dupDecoded.stem.slice(0, 80), review: dupDecoded.review, duplicate: true,
              })
              continue
            }
          }

          const id = randomUUID()
          const seq = nextSeq(itemChapter)
          const chapterLabel = chapterLabelFor(itemChapter)
          const tagsText = body.tags.join(' ')
          run('INSERT INTO questions (id, chapter, request, number, body, created, revision, seq, chapter_label, tags_text, stem_norm) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
            id, itemChapter, key, number, JSON.stringify(body), created, seq, chapterLabel, tagsText, stemNorm)
          insertSource(id, input, image, number, session, message, created)
          saved.push({
            id, seq, code: formatCode(seq),
            chapter: itemChapter, chapterLabel,
            number, title: body.title, stem: body.stem.slice(0, 80), review: body.review, duplicate: false,
          })
        }
        return saved
      })
    },
    update(id, input, revision) {
      return transaction(() => {
        const current = row(id)
        if (!current) throw new NotebookError('找不到这道题。')
        if (revision !== undefined && revision !== current.revision) throw new NotebookError('题目已有更新，请刷新详情后重试。')
        const chapter = input.chapter === undefined ? current.chapter : normalizeChapter(input.chapter)
        const chapterChanged = chapter !== current.chapter
        const seq = chapterChanged ? nextSeq(chapter) : (current.seq || nextSeq(chapter))
        const body = content(input, decode(current), sourcesFor(id).some(source => source.image))
        const chapterLabel = chapterLabelFor(chapter)
        const tagsText = body.tags.join(' ')
        const stemNorm = normalizeStem(body.stem)
        run('UPDATE questions SET chapter = ?, body = ?, revision = revision + 1, seq = ?, chapter_label = ?, tags_text = ?, stem_norm = ? WHERE id = ?',
          chapter, JSON.stringify(body), seq, chapterLabel, tagsText, stemNorm, id)
      })
    },
    addSource(id, input) {
      return transaction(() => {
        if (!row(id)) throw new NotebookError('找不到这道题。')
        if (!input.photo && !text(input.note, 2000, '来源备注')) throw new NotebookError('请添加一张照片或填写备注。')
        insertSource(id, input, savePhoto(input.photo))
      })
    },
    image: id => one('SELECT mediaType, width, height, data FROM images WHERE id = ?', id),
    gcOrphanImages: () => transaction(() => gcOrphanImages()),
    backup() {
      return transaction(() => ({
        format: 'dsh-question-bank', version: 2, preferences: settings(),
        folders: overview().folders,
        questions: all('SELECT * FROM questions ORDER BY rowid'),
        images: all('SELECT * FROM images ORDER BY rowid')
          .map(image => ({ ...image, data: Buffer.from(image.data).toString('base64') })),
        sources: all('SELECT * FROM sources ORDER BY rowid'),
        cart_items: all('SELECT * FROM cart_items ORDER BY sort_order, rowid'),
        papers: all('SELECT * FROM papers ORDER BY rowid'),
        paper_items: all('SELECT * FROM paper_items ORDER BY sort_order, rowid'),
        classes: all('SELECT * FROM classes ORDER BY rowid'),
        students: all('SELECT * FROM students ORDER BY rowid'),
        mistake_records: all('SELECT * FROM mistake_records ORDER BY rowid'),
        mistake_reviews: all('SELECT * FROM mistake_reviews ORDER BY rowid'),
      }), 'DEFERRED')
    },
    restore(snapshot, { allowReplace = true } = {}) {
      if (!['dsh-question-bank', 'dsh-error-notebook'].includes(snapshot?.format) || ![1, 2].includes(snapshot.version)
        || !['folders', 'questions', 'images', 'sources'].every(key => Array.isArray(snapshot[key]))) {
        throw new NotebookError('无法读取此版本的题库备份。')
      }
      transaction(() => {
        if (!allowReplace && one('SELECT 1 FROM folders LIMIT 1')) throw new NotebookError('题库已有数据。')
        db.exec(`
          DELETE FROM mistake_reviews;
          DELETE FROM mistake_records;
          DELETE FROM students;
          DELETE FROM classes;
          DELETE FROM paper_items;
          DELETE FROM papers;
          DELETE FROM cart_items;
          DELETE FROM sources;
          DELETE FROM images;
          DELETE FROM questions;
          DELETE FROM settings;
          DELETE FROM folders;
        `)
        for (const node of snapshot.folders) {
          const parent = node.parent === null ? null : folder(node.parent)
          if ((node.parent !== null && !parent) || node.depth !== (parent ? parent.depth + 1 : 0) || node.depth > 2) {
            throw new NotebookError('备份中的目录层级无效。')
          }
          writeFolder(text(node.id, 80, '目录编号', true), node.parent, text(node.name, 120, '目录名称', true), node.depth)
        }
        for (const image of snapshot.images) {
          const data = Buffer.from(image.data, 'base64')
          if (savePhoto({ ...image, data }) !== image.id) throw new NotebookError('备份图片校验失败。')
        }
        const figureQuestions = new Set()
        const counters = new Map()
        for (const entry of snapshot.questions) {
          const restoredChapter = normalizeChapter(entry.chapter)
          const body = content(JSON.parse(entry.body), undefined, true)
          if (body.figures.length) figureQuestions.add(entry.id)
          const key = restoredChapter ?? '__uncat__'
          const seq = Number.isInteger(entry.seq) && entry.seq > 0 ? entry.seq : ((counters.get(key) || 0) + 1)
          counters.set(key, Math.max(counters.get(key) || 0, seq))
          const chapterLabel = chapterLabelFor(restoredChapter)
          const tagsText = body.tags.join(' ')
          const stemNorm = normalizeStem(body.stem)
          run('INSERT INTO questions (id, chapter, request, number, body, created, revision, seq, chapter_label, tags_text, stem_norm) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            text(entry.id, 80, '题目编号', true), restoredChapter,
            text(entry.request, 300, '收录编号', true), text(entry.number, 40, '题号', true), JSON.stringify(body),
            text(entry.created, 40, '录入时间', true), entry.revision, seq, chapterLabel, tagsText, stemNorm)
        }
        const sourced = new Set()
        for (const source of snapshot.sources) {
          const region = JSON.parse(source.region)
          if (region !== null && !source.image) throw new NotebookError('备份中的图片区域缺少原图。')
          if (source.image) sourced.add(source.question)
          run('INSERT INTO sources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', text(source.id, 80, '来源编号', true),
            source.question, source.image, text(source.note, 2000, '来源备注'), text(source.number, 40, '题号'),
            JSON.stringify(region === null ? null : rectangle(region)), source.session, source.message,
            text(source.created, 40, '来源时间', true))
        }
        for (const id of figureQuestions) {
          if (!sourced.has(id)) throw new NotebookError('备份中的附图缺少原图。')
        }
        // Restore optional v2 extension tables
        if (Array.isArray(snapshot.classes)) {
          for (const c of snapshot.classes) {
            run('INSERT INTO classes (id, name, grade, archived, created) VALUES (?, ?, ?, ?, ?)',
              text(c.id, 80, '班级编号', true), text(c.name, 80, '班级名称', true), text(c.grade ?? '', 40, '年级'),
              c.archived ? 1 : 0, text(c.created, 40, '创建时间', true))
          }
        }
        if (Array.isArray(snapshot.students)) {
          for (const s of snapshot.students) {
            run('INSERT INTO students (id, class_id, name, code, note, ai_report, ai_report_at, archived, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
              text(s.id, 80, '学生编号', true), s.class_id || null, text(s.name, 60, '学生姓名', true),
              text(s.code ?? '', 40, '学号'), text(s.note ?? '', 500, '备注'),
              text(s.ai_report ?? '', 12000, '学情评价'), text(s.ai_report_at ?? '', 40, '评价时间'),
              s.archived ? 1 : 0, text(s.created, 40, '创建时间', true))
          }
        }
        if (Array.isArray(snapshot.papers)) {
          for (const p of snapshot.papers) {
            const bkt = p.bucket === 'mistake' ? 'mistake' : 'bank'
            run('INSERT INTO papers (id, bucket, title, subtitle, mode, student_id, config, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
              text(p.id, 80, '试卷编号', true), bkt, text(p.title, 180, '试卷标题', true), text(p.subtitle ?? '', 200, '副标题'),
              text(p.mode ?? 'blank', 20, '模式'), p.student_id || null,
              typeof p.config === 'string' ? p.config : JSON.stringify(p.config ?? {}),
              text(p.created, 40, '创建时间', true), text(p.updated || p.created, 40, '更新时间', true))
          }
        }
        if (Array.isArray(snapshot.paper_items)) {
          for (const pi of snapshot.paper_items) {
            run('INSERT INTO paper_items (id, paper_id, question_id, section_name, score, sort_order, mistake_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
              text(pi.id, 80, '明细编号', true), pi.paper_id, pi.question_id,
              text(pi.section_name ?? '', 40, '题型分组'), Number(pi.score) || 0, Number(pi.sort_order) || 0, pi.mistake_id || null)
          }
        }
        if (Array.isArray(snapshot.cart_items)) {
          for (const ci of snapshot.cart_items) {
            const bkt = ci.bucket === 'mistake' ? 'mistake' : (ci.mistake_id ? 'mistake' : 'bank')
            run('INSERT INTO cart_items (bucket, question_id, section_name, score, sort_order, mistake_id, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
              bkt, ci.question_id, text(ci.section_name ?? '', 40, '题型分组'), Number(ci.score) || 0,
              Number(ci.sort_order) || 0, ci.mistake_id || null, text(ci.added_at, 40, '加入时间', true))
          }
        }
        if (Array.isArray(snapshot.mistake_records)) {
          for (const m of snapshot.mistake_records) {
            run(`INSERT INTO mistake_records (id, student_id, question_id, paper_id, exam_label, error_type, diagnosis,
              student_work_image, student_work_region, mastery, wrong_count, review_stage, next_review_at, occurred_at, updated)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            text(m.id, 80, '错题编号', true), m.student_id, m.question_id, m.paper_id || null,
            text(m.exam_label ?? '', 120, '考试名称'), text(m.error_type ?? '', 40, '错因分类'), text(m.diagnosis ?? '', 2000, '错因诊断'),
            m.student_work_image || null, typeof m.student_work_region === 'string' ? m.student_work_region : JSON.stringify(m.student_work_region ?? null),
            m.mastery || 'new', Number(m.wrong_count) || 1, Number(m.review_stage) || 0,
            m.next_review_at || null, text(m.occurred_at, 40, '发生时间', true), text(m.updated || m.occurred_at, 40, '更新时间', true))
          }
        }
        if (Array.isArray(snapshot.mistake_reviews)) {
          for (const rv of snapshot.mistake_reviews) {
            run('INSERT INTO mistake_reviews (id, mistake_id, outcome, note, image, created) VALUES (?, ?, ?, ?, ?, ?)',
              text(rv.id, 80, '打卡编号', true), rv.mistake_id, rv.outcome, text(rv.note ?? '', 1000, '备注'),
              rv.image || null, text(rv.created, 40, '打卡时间', true))
          }
        }
        if (snapshot.preferences && typeof snapshot.preferences === 'object') savePreferences(snapshot.preferences)
      })
    },
    ...paperStore,
    ...mistakeStore,
  }
}
