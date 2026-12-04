import { randomUUID } from 'node:crypto'
import { NotebookError, text } from './shared.js'

const VALID_MODES = new Set(['blank', 'review', 'teacher'])
const TYPE_ORDER = ['选择题', '单选题', '多选题', '判断题', '填空题', '计算题', '作图题', '证明题', '实验题', '解答题', '综合题']

const normalizeBucket = bucket => (bucket === 'mistake' ? 'mistake' : 'bank')

const defaultPaperConfig = {
  answerPosition: 'none', // 'none' | 'end' | 'inline' (default: do not append answer/analysis)
  blankSpace: 'medium', // 'compact' | 'medium' | 'large'
  showCode: false,
  showTags: false,
  showScore: false,
  showStudentHeader: true,
  includeStudentWork: false,
}

function normalizePaperConfig(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  return {
    answerPosition: ['none', 'end', 'inline'].includes(input.answerPosition) ? input.answerPosition : defaultPaperConfig.answerPosition,
    blankSpace: ['compact', 'medium', 'large'].includes(input.blankSpace) ? input.blankSpace : defaultPaperConfig.blankSpace,
    showCode: typeof input.showCode === 'boolean' ? input.showCode : defaultPaperConfig.showCode,
    showTags: typeof input.showTags === 'boolean' ? input.showTags : defaultPaperConfig.showTags,
    showScore: typeof input.showScore === 'boolean' ? input.showScore : defaultPaperConfig.showScore,
    showStudentHeader: typeof input.showStudentHeader === 'boolean' ? input.showStudentHeader : defaultPaperConfig.showStudentHeader,
    includeStudentWork: typeof input.includeStudentWork === 'boolean' ? input.includeStudentWork : defaultPaperConfig.includeStudentWork,
  }
}

function normalizeScore(value) {
  if (value === undefined || value === null || value === '') return 0
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 1000) throw new NotebookError('单题分值须在 0–1000 之间。')
  return Math.round(n * 10) / 10
}

export function createPaperStore({ all, one, run, transaction, decode }) {
  function hydrateRows(rows) {
    return rows.map(row => {
      const {
        itemId, bucket, question_id, section_name, score, sort_order, mistake_id, added_at,
        srcImage, srcRegion, srcWidth, srcHeight,
        mistakeErrorType, mistakeDiagnosis, mistakeExamLabel, mistakeWorkImage, mistakeWorkRegion,
        workWidth, workHeight, studentName, mistakeCount,
        ...qRow
      } = row
      const q = decode(qRow)
      const previewSource = srcImage ? {
        image: srcImage,
        width: srcWidth,
        height: srcHeight,
        region: srcRegion ? JSON.parse(srcRegion) : null,
      } : null
      const mistake = mistake_id ? {
        id: mistake_id,
        studentName: studentName || '',
        errorType: mistakeErrorType || '',
        diagnosis: mistakeDiagnosis || '',
        examLabel: mistakeExamLabel || '',
        workImage: mistakeWorkImage || null,
        workWidth: workWidth || 0,
        workHeight: workHeight || 0,
        workRegion: mistakeWorkRegion && mistakeWorkRegion !== 'null' ? JSON.parse(mistakeWorkRegion) : null,
      } : null
      return {
        itemId: itemId || question_id,
        bucket: normalizeBucket(bucket),
        questionId: question_id,
        sectionName: section_name || q.type || '未分类题型',
        score: Number(score) || 0,
        sortOrder: sort_order,
        mistakeId: mistake_id || null,
        addedAt: added_at || null,
        mistake,
        mistakeCount: Number(mistakeCount) || 0,
        question: {
          id: q.id,
          seq: q.seq,
          code: q.code,
          chapter: q.chapter,
          chapterLabel: q.chapter_label,
          number: q.number,
          title: q.title,
          stem: q.stem,
          type: q.type,
          tags: q.tags,
          answer: q.answer,
          analysis: q.analysis,
          aiAnswer: q.aiAnswer,
          aiAnalysis: q.aiAnalysis,
          review: q.review,
          figures: q.figures ?? [],
          diagrams: q.diagrams ?? [],
          origin: q.origin === 'ai_generated' ? 'ai_generated' : 'intake',
          difficulty: q.difficulty || '',
          previewSource,
        },
      }
    })
  }

  function summarizeItems(items) {
    const byTypeMap = new Map()
    let totalScore = 0
    for (const item of items) {
      totalScore += Number(item.score) || 0
      const key = item.sectionName || item.question.type || '综合题'
      byTypeMap.set(key, (byTypeMap.get(key) || 0) + 1)
    }
    return {
      totalCount: items.length,
      totalScore: Math.round(totalScore * 10) / 10,
      byType: [...byTypeMap.entries()].map(([type, count]) => ({ type, count })),
    }
  }

  function cartGet(opts = {}) {
    const bucket = normalizeBucket(typeof opts === 'string' ? opts : opts?.bucket)
    const rows = all(`SELECT
        c.bucket, c.question_id, c.section_name, c.score, c.sort_order, c.mistake_id, c.added_at,
        q.*,
        src.image AS srcImage, src.region AS srcRegion, img.width AS srcWidth, img.height AS srcHeight,
        mr.error_type AS mistakeErrorType, mr.diagnosis AS mistakeDiagnosis, mr.exam_label AS mistakeExamLabel,
        mr.student_work_image AS mistakeWorkImage, mr.student_work_region AS mistakeWorkRegion,
        wimg.width AS workWidth, wimg.height AS workHeight,
        st.name AS studentName,
        (SELECT count(*) FROM mistake_records m2 WHERE m2.question_id = q.id) AS mistakeCount
      FROM cart_items c
      JOIN questions q ON q.id = c.question_id
      LEFT JOIN sources src ON src.id = (
        SELECT s2.id FROM sources s2 WHERE s2.question = q.id AND s2.image IS NOT NULL ORDER BY s2.rowid LIMIT 1
      )
      LEFT JOIN images img ON img.id = src.image
      LEFT JOIN mistake_records mr ON mr.id = c.mistake_id
      LEFT JOIN images wimg ON wimg.id = mr.student_work_image
      LEFT JOIN students st ON st.id = mr.student_id
      WHERE c.bucket = ?
      ORDER BY c.sort_order ASC, c.rowid ASC`, bucket)
    const items = hydrateRows(rows)
    return {
      bucket,
      items,
      questionIds: items.map(i => i.questionId),
      ...summarizeItems(items),
    }
  }

  function nextCartOrder(bucket) {
    const r = one('SELECT coalesce(max(sort_order), 0) AS m FROM cart_items WHERE bucket = ?', bucket)
    return (r?.m || 0) + 10
  }

  function cartAdd({ bucket: rawBucket, questionId, questionIds, items, sectionName, score, mistakeId } = {}) {
    return transaction(() => {
      const entries = []
      if (Array.isArray(items)) {
        for (const it of items.slice(0, 100)) {
          if (it?.questionId) entries.push(it)
        }
      } else if (Array.isArray(questionIds)) {
        for (const id of questionIds.slice(0, 100)) {
          if (typeof id === 'string' && id) entries.push({ questionId: id, sectionName, score, mistakeId })
        }
      } else if (typeof questionId === 'string' && questionId) {
        entries.push({ questionId, sectionName, score, mistakeId })
      }
      if (!entries.length) throw new NotebookError('请选择至少一道要加入篮子的题目。')

      const bucket = normalizeBucket(rawBucket || (entries.some(e => e.mistakeId) ? 'mistake' : 'bank'))
      const currentCount = one('SELECT count(*) AS c FROM cart_items WHERE bucket = ?', bucket)?.c || 0
      let order = nextCartOrder(bucket)
      const now = new Date().toISOString()
      let added = 0

      for (const entry of entries) {
        const qRow = one('SELECT id, body FROM questions WHERE id = ?', entry.questionId)
        if (!qRow) continue
        const existing = one('SELECT question_id FROM cart_items WHERE bucket = ? AND question_id = ?', bucket, entry.questionId)
        const parsed = JSON.parse(qRow.body)
        const sec = text(entry.sectionName ?? parsed.type ?? '', 40, '题型分组')
        const sc = normalizeScore(entry.score)
        const mid = entry.mistakeId ? text(entry.mistakeId, 80, '错题编号') : null
        if (existing) {
          if (mid) run('UPDATE cart_items SET mistake_id = ? WHERE bucket = ? AND question_id = ?', mid, bucket, entry.questionId)
          continue
        }
        if (currentCount + added >= 100) throw new NotebookError('单个篮子最多容纳 100 道题。')
        run('INSERT INTO cart_items (bucket, question_id, section_name, score, sort_order, mistake_id, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          bucket, entry.questionId, sec, sc, order, mid, now)
        order += 10
        added++
      }
      return { ...cartGet(bucket), added }
    })
  }

  function cartRemove({ bucket: rawBucket = 'bank', questionId, questionIds } = {}) {
    const bucket = normalizeBucket(rawBucket)
    return transaction(() => {
      const ids = Array.isArray(questionIds) ? questionIds : (questionId ? [questionId] : [])
      for (const id of ids) {
        if (typeof id === 'string' && id) run('DELETE FROM cart_items WHERE bucket = ? AND question_id = ?', bucket, id)
      }
      return cartGet(bucket)
    })
  }

  function cartUpdate({ bucket: rawBucket = 'bank', questionId, score, sectionName, items } = {}) {
    const bucket = normalizeBucket(rawBucket)
    return transaction(() => {
      const batch = Array.isArray(items) ? items : (questionId ? [{ questionId, score, sectionName }] : [])
      for (const item of batch) {
        if (!item?.questionId) continue
        const existing = one('SELECT * FROM cart_items WHERE bucket = ? AND question_id = ?', bucket, item.questionId)
        if (!existing) continue
        const nextScore = item.score === undefined ? existing.score : normalizeScore(item.score)
        const nextSection = item.sectionName === undefined ? existing.section_name : text(item.sectionName, 40, '题型分组')
        run('UPDATE cart_items SET score = ?, section_name = ? WHERE bucket = ? AND question_id = ?', nextScore, nextSection, bucket, item.questionId)
      }
      return cartGet(bucket)
    })
  }

  function cartReorder({ bucket: rawBucket = 'bank', questionIds, groupByType = false } = {}) {
    const bucket = normalizeBucket(rawBucket)
    return transaction(() => {
      if (groupByType) {
        const current = cartGet(bucket).items
        const rank = t => {
          const idx = TYPE_ORDER.indexOf(t)
          return idx === -1 ? 99 : idx
        }
        current.sort((a, b) => {
          const ra = rank(a.sectionName || a.question.type)
          const rb = rank(b.sectionName || b.question.type)
          if (ra !== rb) return ra - rb
          const ta = a.sectionName || a.question.type || ''
          const tb = b.sectionName || b.question.type || ''
          if (ta !== tb) return ta.localeCompare(tb, 'zh-CN')
          return a.sortOrder - b.sortOrder
        })
        current.forEach((it, idx) => {
          run('UPDATE cart_items SET sort_order = ? WHERE bucket = ? AND question_id = ?', (idx + 1) * 10, bucket, it.questionId)
        })
        return cartGet(bucket)
      }
      if (!Array.isArray(questionIds) || !questionIds.length) throw new NotebookError('请提供题目排序列表。')
      questionIds.forEach((id, idx) => {
        run('UPDATE cart_items SET sort_order = ? WHERE bucket = ? AND question_id = ?', (idx + 1) * 10, bucket, id)
      })
      return cartGet(bucket)
    })
  }

  function cartClear(opts = {}) {
    const bucket = normalizeBucket(typeof opts === 'string' ? opts : opts?.bucket)
    return transaction(() => {
      run('DELETE FROM cart_items WHERE bucket = ?', bucket)
      return cartGet(bucket)
    })
  }

  function paperList({ bucket = null, studentId = null, limit = 50 } = {}) {
    const bkt = bucket === 'bank' || bucket === 'mistake' ? bucket : null
    const rows = all(`SELECT p.*,
        st.name AS studentName,
        (SELECT count(*) FROM paper_items pi WHERE pi.paper_id = p.id) AS itemCount,
        (SELECT coalesce(sum(pi.score), 0) FROM paper_items pi WHERE pi.paper_id = p.id) AS totalScore
      FROM papers p
      LEFT JOIN students st ON st.id = p.student_id
      WHERE (? IS NULL OR p.bucket = ?)
      AND (? IS NULL OR p.student_id = ?)
      ORDER BY p.updated DESC, p.rowid DESC
      LIMIT ?`, bkt, bkt, studentId, studentId, Math.min(Math.max(1, limit), 100))
    return rows.map(r => ({
      id: r.id,
      bucket: normalizeBucket(r.bucket),
      title: r.title,
      subtitle: r.subtitle,
      mode: r.mode,
      studentId: r.student_id,
      studentName: r.studentName || '',
      config: normalizePaperConfig(JSON.parse(r.config)),
      itemCount: Number(r.itemCount) || 0,
      totalScore: Math.round((Number(r.totalScore) || 0) * 10) / 10,
      created: r.created,
      updated: r.updated,
    }))
  }

  function paperGet(id) {
    const paper = one(`SELECT p.*, st.name AS studentName
      FROM papers p
      LEFT JOIN students st ON st.id = p.student_id
      WHERE p.id = ?`, id)
    if (!paper) throw new NotebookError('找不到这份试卷。')
    const rows = all(`SELECT
        pi.id AS itemId, p.bucket AS bucket, pi.question_id, pi.section_name, pi.score, pi.sort_order, pi.mistake_id,
        q.*,
        src.image AS srcImage, src.region AS srcRegion, img.width AS srcWidth, img.height AS srcHeight,
        mr.error_type AS mistakeErrorType, mr.diagnosis AS mistakeDiagnosis, mr.exam_label AS mistakeExamLabel,
        mr.student_work_image AS mistakeWorkImage, mr.student_work_region AS mistakeWorkRegion,
        wimg.width AS workWidth, wimg.height AS workHeight,
        st.name AS studentName,
        (SELECT count(*) FROM mistake_records m2 WHERE m2.question_id = q.id) AS mistakeCount
      FROM paper_items pi
      JOIN papers p ON p.id = pi.paper_id
      JOIN questions q ON q.id = pi.question_id
      LEFT JOIN sources src ON src.id = (
        SELECT s2.id FROM sources s2 WHERE s2.question = q.id AND s2.image IS NOT NULL ORDER BY s2.rowid LIMIT 1
      )
      LEFT JOIN images img ON img.id = src.image
      LEFT JOIN mistake_records mr ON mr.id = pi.mistake_id
      LEFT JOIN images wimg ON wimg.id = mr.student_work_image
      LEFT JOIN students st ON st.id = mr.student_id
      WHERE pi.paper_id = ?
      ORDER BY pi.sort_order ASC, pi.rowid ASC`, id)
    const items = hydrateRows(rows)
    return {
      id: paper.id,
      bucket: normalizeBucket(paper.bucket),
      title: paper.title,
      subtitle: paper.subtitle,
      mode: paper.mode,
      studentId: paper.student_id,
      studentName: paper.studentName || '',
      config: normalizePaperConfig(JSON.parse(paper.config)),
      created: paper.created,
      updated: paper.updated,
      items,
      ...summarizeItems(items),
    }
  }

  function paperCreate({ bucket: rawBucket, title, subtitle = '', mode = 'blank', studentId = null, config = {}, items = null, fromCart = true, clearCart = false } = {}) {
    return transaction(() => {
      const bucket = normalizeBucket(rawBucket || (mode === 'review' || studentId ? 'mistake' : 'bank'))
      const cleanTitle = text(title, 180, '试卷标题', true)
      const cleanSubtitle = text(subtitle, 200, '试卷副标题')
      const cleanMode = VALID_MODES.has(mode) ? mode : 'blank'
      const cleanConfig = normalizePaperConfig(config)
      const sid = studentId ? text(studentId, 80, '学生编号') : null
      let sourceItems = []
      if (Array.isArray(items) && items.length) {
        sourceItems = items.slice(0, 100).map((it, idx) => ({
          questionId: typeof it === 'string' ? it : it.questionId,
          sectionName: typeof it === 'object' ? (it.sectionName ?? '') : '',
          score: typeof it === 'object' ? normalizeScore(it.score) : 0,
          sortOrder: (idx + 1) * 10,
          mistakeId: typeof it === 'object' && it.mistakeId ? it.mistakeId : null,
        }))
      } else if (fromCart) {
        const cart = cartGet(bucket)
        sourceItems = cart.items.map((it, idx) => ({
          questionId: it.questionId,
          sectionName: it.sectionName,
          score: it.score,
          sortOrder: (idx + 1) * 10,
          mistakeId: it.mistakeId,
        }))
      }
      if (!sourceItems.length) throw new NotebookError('试卷至少需要包含 1 道题目。')

      const id = randomUUID()
      const now = new Date().toISOString()
      run('INSERT INTO papers (id, bucket, title, subtitle, mode, student_id, config, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id, bucket, cleanTitle, cleanSubtitle, cleanMode, sid, JSON.stringify(cleanConfig), now, now)

      let inserted = 0
      for (const it of sourceItems) {
        const qRow = one('SELECT id, body FROM questions WHERE id = ?', it.questionId)
        if (!qRow) continue
        const parsed = JSON.parse(qRow.body)
        const sec = text(it.sectionName || parsed.type || '', 40, '题型分组')
        run('INSERT INTO paper_items (id, paper_id, question_id, section_name, score, sort_order, mistake_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          randomUUID(), id, it.questionId, sec, normalizeScore(it.score), it.sortOrder, it.mistakeId || null)
        inserted++
      }
      if (!inserted) throw new NotebookError('所选题目已不存在，无法生成试卷。')
      if (clearCart) run('DELETE FROM cart_items WHERE bucket = ?', bucket)
      return paperGet(id)
    })
  }

  function paperUpdate(id, { title, subtitle, mode, studentId, config, items } = {}) {
    return transaction(() => {
      const current = one('SELECT * FROM papers WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这份试卷。')
      const nextTitle = title === undefined ? current.title : text(title, 180, '试卷标题', true)
      const nextSubtitle = subtitle === undefined ? current.subtitle : text(subtitle, 200, '试卷副标题')
      const nextMode = mode === undefined ? current.mode : (VALID_MODES.has(mode) ? mode : current.mode)
      const nextStudent = studentId === undefined ? current.student_id : (studentId || null)
      const nextConfig = config === undefined ? JSON.parse(current.config) : normalizePaperConfig({ ...JSON.parse(current.config), ...config })
      const now = new Date().toISOString()
      run('UPDATE papers SET title = ?, subtitle = ?, mode = ?, student_id = ?, config = ?, updated = ? WHERE id = ?',
        nextTitle, nextSubtitle, nextMode, nextStudent, JSON.stringify(nextConfig), now, id)
      if (Array.isArray(items)) {
        run('DELETE FROM paper_items WHERE paper_id = ?', id)
        items.slice(0, 100).forEach((it, idx) => {
          const qRow = one('SELECT id, body FROM questions WHERE id = ?', it.questionId)
          if (!qRow) return
          const parsed = JSON.parse(qRow.body)
          const sec = text(it.sectionName || parsed.type || '', 40, '题型分组')
          run('INSERT INTO paper_items (id, paper_id, question_id, section_name, score, sort_order, mistake_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            randomUUID(), id, it.questionId, sec, normalizeScore(it.score), (idx + 1) * 10, it.mistakeId || null)
        })
      }
      return paperGet(id)
    })
  }

  function paperDelete(id) {
    return transaction(() => {
      const current = one('SELECT id FROM papers WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这份试卷。')
      run('DELETE FROM papers WHERE id = ?', id)
    })
  }

  function paperLoadToCart(id, { replace = true, bucket: overrideBucket } = {}) {
    return transaction(() => {
      const paper = paperGet(id)
      const bucket = normalizeBucket(overrideBucket || paper.bucket)
      if (replace) run('DELETE FROM cart_items WHERE bucket = ?', bucket)
      let order = nextCartOrder(bucket)
      const now = new Date().toISOString()
      for (const it of paper.items) {
        const exists = one('SELECT 1 FROM cart_items WHERE bucket = ? AND question_id = ?', bucket, it.questionId)
        if (exists) continue
        run('INSERT INTO cart_items (bucket, question_id, section_name, score, sort_order, mistake_id, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          bucket, it.questionId, it.sectionName, it.score, order, it.mistakeId, now)
        order += 10
      }
      return { paper, cart: cartGet(bucket) }
    })
  }

  return {
    cartGet,
    cartAdd,
    cartRemove,
    cartUpdate,
    cartReorder,
    cartClear,
    paperList,
    paperGet,
    paperCreate,
    paperUpdate,
    paperDelete,
    paperLoadToCart,
  }
}
