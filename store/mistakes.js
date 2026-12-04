import { randomUUID } from 'node:crypto'
import { NotebookError, addDaysIsoDate, rectangle, text, todayIsoDate } from './shared.js'

export const STANDARD_ERROR_TYPES = ['概念不清', '计算失误', '审题漏条件', '思路卡壳', '步骤不规范']
const REVIEW_INTERVALS = [1, 3, 7, 14]
const VALID_MASTERY = new Set(['new', 'reviewing', 'mastered'])

export function createMistakeStore({ all, one, run, transaction, decode, savePhoto, gcOrphanImages }) {
  function studentOverview({ includeArchived = false } = {}) {
    const today = todayIsoDate()
    const classes = all(`SELECT * FROM classes WHERE (? = 1 OR archived = 0) ORDER BY rowid ASC`, includeArchived ? 1 : 0)
      .map(c => ({ ...c, archived: Boolean(c.archived) }))
    const students = all(`SELECT s.*, c.name AS className,
        (SELECT count(*) FROM mistake_records m WHERE m.student_id = s.id) AS totalMistakes,
        (SELECT count(*) FROM mistake_records m WHERE m.student_id = s.id AND m.mastery = 'new') AS newCount,
        (SELECT count(*) FROM mistake_records m WHERE m.student_id = s.id AND m.mastery = 'reviewing') AS reviewingCount,
        (SELECT count(*) FROM mistake_records m WHERE m.student_id = s.id AND m.mastery = 'mastered') AS masteredCount,
        (SELECT count(*) FROM mistake_records m WHERE m.student_id = s.id AND m.mastery != 'mastered' AND (m.next_review_at IS NULL OR m.next_review_at <= ?)) AS dueCount
      FROM students s
      LEFT JOIN classes c ON c.id = s.class_id
      WHERE (? = 1 OR s.archived = 0)
      ORDER BY s.rowid ASC`, today, includeArchived ? 1 : 0)
      .map(s => ({
        id: s.id,
        classId: s.class_id,
        className: s.className || '',
        name: s.name,
        code: s.code,
        note: s.note,
        aiReport: s.ai_report || '',
        aiReportAt: s.ai_report_at || '',
        archived: Boolean(s.archived),
        created: s.created,
        totalMistakes: Number(s.totalMistakes) || 0,
        newCount: Number(s.newCount) || 0,
        reviewingCount: Number(s.reviewingCount) || 0,
        masteredCount: Number(s.masteredCount) || 0,
        dueCount: Number(s.dueCount) || 0,
      }))
    return { classes, students, errorTypes: STANDARD_ERROR_TYPES }
  }

  function createClass({ name, grade = '' }) {
    return transaction(() => {
      const cleanName = text(name, 80, '班级名称', true)
      const cleanGrade = text(grade, 40, '年级')
      const existing = one('SELECT * FROM classes WHERE name = ?', cleanName)
      if (existing) throw new NotebookError('已存在同名班级。')
      const id = randomUUID()
      const created = new Date().toISOString()
      run('INSERT INTO classes (id, name, grade, archived, created) VALUES (?, ?, ?, 0, ?)', id, cleanName, cleanGrade, created)
      return { id, name: cleanName, grade: cleanGrade, archived: false, created }
    })
  }

  function updateClass(id, { name, grade, archived }) {
    return transaction(() => {
      const current = one('SELECT * FROM classes WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这个班级。')
      const nextName = name === undefined ? current.name : text(name, 80, '班级名称', true)
      if (one('SELECT id FROM classes WHERE name = ? AND id != ?', nextName, id)) {
        throw new NotebookError('已存在同名班级。')
      }
      const nextGrade = grade === undefined ? current.grade : text(grade, 40, '年级')
      const nextArchived = typeof archived === 'boolean' ? (archived ? 1 : 0) : current.archived
      run('UPDATE classes SET name = ?, grade = ?, archived = ? WHERE id = ?', nextName, nextGrade, nextArchived, id)
      return { id, name: nextName, grade: nextGrade, archived: Boolean(nextArchived), created: current.created }
    })
  }

  function deleteClass(id) {
    return transaction(() => {
      const current = one('SELECT id FROM classes WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这个班级。')
      run('UPDATE students SET class_id = NULL WHERE class_id = ?', id)
      run('DELETE FROM classes WHERE id = ?', id)
    })
  }

  function createStudent({ name, classId = null, code = '', note = '' }) {
    return transaction(() => {
      const cleanName = text(name, 60, '学生姓名', true)
      const cleanCode = text(code, 40, '学号或简称')
      const cleanNote = text(note, 500, '备注')
      let cid = null
      if (classId) {
        if (!one('SELECT id FROM classes WHERE id = ?', classId)) throw new NotebookError('所选班级不存在。')
        cid = classId
      }
      const id = randomUUID()
      const created = new Date().toISOString()
      run('INSERT INTO students (id, class_id, name, code, note, archived, created) VALUES (?, ?, ?, ?, ?, 0, ?)',
        id, cid, cleanName, cleanCode, cleanNote, created)
      return { id, classId: cid, name: cleanName, code: cleanCode, note: cleanNote, archived: false, created }
    })
  }

  function updateStudent(id, { name, classId, code, note, archived }) {
    return transaction(() => {
      const current = one('SELECT * FROM students WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这位学生。')
      const nextName = name === undefined ? current.name : text(name, 60, '学生姓名', true)
      const nextCode = code === undefined ? current.code : text(code, 40, '学号或简称')
      const nextNote = note === undefined ? current.note : text(note, 500, '备注')
      let nextClassId = current.class_id
      if (classId !== undefined) {
        if (classId === null || classId === '') nextClassId = null
        else {
          if (!one('SELECT id FROM classes WHERE id = ?', classId)) throw new NotebookError('所选班级不存在。')
          nextClassId = classId
        }
      }
      const nextArchived = typeof archived === 'boolean' ? (archived ? 1 : 0) : current.archived
      run('UPDATE students SET name = ?, class_id = ?, code = ?, note = ?, archived = ? WHERE id = ?',
        nextName, nextClassId, nextCode, nextNote, nextArchived, id)
      return { id, classId: nextClassId, name: nextName, code: nextCode, note: nextNote, archived: Boolean(nextArchived), created: current.created }
    })
  }

  function saveStudentReport(id, reportText) {
    return transaction(() => {
      const current = one('SELECT id FROM students WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这位学生。')
      const clean = text(reportText, 12000, '学情评价')
      const at = clean ? new Date().toISOString() : ''
      run('UPDATE students SET ai_report = ?, ai_report_at = ? WHERE id = ?', clean, at, id)
      return { id, aiReport: clean, aiReportAt: at }
    })
  }

  function deleteStudent(id) {
    return transaction(() => {
      const current = one('SELECT id FROM students WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这位学生。')
      run('DELETE FROM students WHERE id = ?', id)
      gcOrphanImages()
    })
  }

  function ensureStudent({ name, className = '', grade = '', code = '', note = '' }) {
    return transaction(() => {
      let classId = null
      const cleanClass = text(className, 80, '班级名称')
      if (cleanClass) {
        let cls = one('SELECT id FROM classes WHERE name = ?', cleanClass)
        if (!cls) {
          cls = createClass({ name: cleanClass, grade })
        }
        classId = cls.id
      }
      const cleanName = text(name, 60, '学生姓名', true)
      const existing = classId
        ? one('SELECT * FROM students WHERE name = ? AND class_id = ? AND archived = 0', cleanName, classId)
        : one('SELECT * FROM students WHERE name = ? AND archived = 0 ORDER BY rowid ASC LIMIT 1', cleanName)
      if (existing) {
        return {
          id: existing.id,
          classId: existing.class_id,
          name: existing.name,
          code: existing.code,
          note: existing.note,
          existed: true,
        }
      }
      const created = createStudent({ name: cleanName, classId, code, note })
      return { ...created, existed: false }
    })
  }

  function recordMistakes({ records }) {
    if (!Array.isArray(records) || !records.length || records.length > 100) {
      throw new NotebookError('每次可登记 1–100 条错题记录。')
    }
    return transaction(() => {
      const now = new Date().toISOString()
      const results = []
      for (const rec of records) {
        const student = one('SELECT id, name FROM students WHERE id = ?', rec.studentId)
        if (!student) throw new NotebookError('找不到指定的学生档案。')
        const question = one('SELECT id, seq, chapter_label FROM questions WHERE id = ?', rec.questionId)
        if (!question) throw new NotebookError('找不到指定的题目。')

        const paperId = rec.paperId && one('SELECT id FROM papers WHERE id = ?', rec.paperId) ? rec.paperId : null
        const examLabel = text(rec.examLabel, 120, '作业/考试名称')
        const errorType = text(rec.errorType, 40, '错因分类')
        const diagnosis = text(rec.diagnosis, 2000, '错因诊断')
        const occurredAt = text(rec.occurredAt, 40, '发生时间') || now

        let workImageId = null
        if (rec.photo) {
          workImageId = savePhoto(rec.photo)
        } else if (rec.studentWorkImage && one('SELECT id FROM images WHERE id = ?', rec.studentWorkImage)) {
          workImageId = rec.studentWorkImage
        }
        const workRegion = rec.studentWorkRegion == null ? null : rectangle(rec.studentWorkRegion)
        if (workRegion && !workImageId) {
          // Fallback to question's first source image if available
          const src = one('SELECT image FROM sources WHERE question = ? AND image IS NOT NULL ORDER BY rowid DESC LIMIT 1', rec.questionId)
          if (src?.image) workImageId = src.image
        }

        const nextReview = addDaysIsoDate(occurredAt, REVIEW_INTERVALS[0])
        const existing = one('SELECT * FROM mistake_records WHERE student_id = ? AND question_id = ?', rec.studentId, rec.questionId)

        if (existing) {
          const nextCount = existing.wrong_count + 1
          run(`UPDATE mistake_records SET
              paper_id = coalesce(?, paper_id),
              exam_label = CASE WHEN ? != '' THEN ? ELSE exam_label END,
              error_type = CASE WHEN ? != '' THEN ? ELSE error_type END,
              diagnosis = CASE WHEN ? != '' THEN ? ELSE diagnosis END,
              student_work_image = coalesce(?, student_work_image),
              student_work_region = CASE WHEN ? != 'null' THEN ? ELSE student_work_region END,
              mastery = 'new',
              wrong_count = ?,
              review_stage = 0,
              next_review_at = ?,
              updated = ?
            WHERE id = ?`,
          paperId, examLabel, examLabel, errorType, errorType, diagnosis, diagnosis,
          workImageId, workRegion ? JSON.stringify(workRegion) : 'null', workRegion ? JSON.stringify(workRegion) : 'null',
          nextCount, nextReview, now, existing.id)
          run('INSERT INTO mistake_reviews (id, mistake_id, outcome, note, image, created) VALUES (?, ?, ?, ?, ?, ?)',
            randomUUID(), existing.id, 'wrong', diagnosis || examLabel || '再次做错', workImageId, now)
          results.push({ id: existing.id, studentId: student.id, studentName: student.name, questionId: question.id, wrongCount: nextCount, repeated: true })
        } else {
          const id = randomUUID()
          run(`INSERT INTO mistake_records (
              id, student_id, question_id, paper_id, exam_label, error_type, diagnosis,
              student_work_image, student_work_region, mastery, wrong_count, review_stage, next_review_at, occurred_at, updated
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', 1, 0, ?, ?, ?)`,
          id, rec.studentId, rec.questionId, paperId, examLabel, errorType, diagnosis,
          workImageId, JSON.stringify(workRegion), nextReview, occurredAt, now)
          run('INSERT INTO mistake_reviews (id, mistake_id, outcome, note, image, created) VALUES (?, ?, ?, ?, ?, ?)',
            randomUUID(), id, 'wrong', diagnosis || examLabel || '首次记错', workImageId, occurredAt)
          results.push({ id, studentId: student.id, studentName: student.name, questionId: question.id, wrongCount: 1, repeated: false })
        }
      }
      return results
    })
  }

  function listMistakes({ studentId = null, classId = null, questionId = null, paperId = null, mastery = 'all', dueOnly = false, errorType = '', tag = '', chapter = null, q = '', limit = 50, offset = 0 } = {}) {
    const today = todayIsoDate()
    const needle = text(q, 160, '搜索').toLowerCase()
    const chosenType = text(errorType, 40, '错因')
    const chosenTag = text(tag, 40, '知识点')
    const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 100)
    const safeOffset = Math.max(0, Number(offset) || 0)

    const rows = all(`SELECT
        m.id AS mistakeId, m.student_id, m.question_id, m.paper_id, m.exam_label, m.error_type, m.diagnosis,
        m.student_work_image, m.student_work_region, m.mastery, m.wrong_count, m.review_stage, m.next_review_at,
        m.occurred_at, m.updated AS mistakeUpdated,
        st.name AS studentName, st.code AS studentCode, cl.name AS className,
        wimg.width AS workWidth, wimg.height AS workHeight,
        (SELECT count(*) FROM mistake_reviews rv WHERE rv.mistake_id = m.id) AS reviewCount,
        q.*,
        src.image AS srcImage, src.region AS srcRegion, img.width AS srcWidth, img.height AS srcHeight
      FROM mistake_records m
      JOIN students st ON st.id = m.student_id
      LEFT JOIN classes cl ON cl.id = st.class_id
      JOIN questions q ON q.id = m.question_id
      LEFT JOIN images wimg ON wimg.id = m.student_work_image
      LEFT JOIN sources src ON src.id = (
        SELECT s2.id FROM sources s2 WHERE s2.question = q.id AND s2.image IS NOT NULL ORDER BY s2.rowid LIMIT 1
      )
      LEFT JOIN images img ON img.id = src.image
      WHERE (? IS NULL OR m.student_id = ?)
      AND (? IS NULL OR st.class_id = ?)
      AND (? IS NULL OR m.question_id = ?)
      AND (? IS NULL OR m.paper_id = ?)
      AND (? = 'all' OR (? = 'unmastered' AND m.mastery != 'mastered') OR m.mastery = ?)
      AND (? = 0 OR (m.mastery != 'mastered' AND (m.next_review_at IS NULL OR m.next_review_at <= ?)))
      AND (? = '' OR m.error_type = ?)
      AND (? IS NULL OR q.chapter = ?)
      AND (? = '' OR EXISTS (SELECT 1 FROM json_each(q.body, '$.tags') WHERE value = ?))
      AND (? = '' OR instr(lower(st.name || ' ' || m.exam_label || ' ' || m.error_type || ' ' || m.diagnosis || ' ' || q.chapter_label || ' ' || q.tags_text || ' ' || json_extract(q.body, '$.title') || ' ' || json_extract(q.body, '$.stem')), ?) > 0)
      ORDER BY
        CASE WHEN m.mastery != 'mastered' AND (m.next_review_at IS NULL OR m.next_review_at <= ?) THEN 0 ELSE 1 END ASC,
        m.wrong_count DESC,
        m.updated DESC
      LIMIT ? OFFSET ?`,
    studentId, studentId,
    classId, classId,
    questionId, questionId,
    paperId, paperId,
    mastery, mastery, mastery,
    dueOnly ? 1 : 0, today,
    chosenType, chosenType,
    chapter, chapter,
    chosenTag, chosenTag,
    needle, needle,
    today,
    safeLimit, safeOffset)

    return rows.map(row => {
      const {
        mistakeId, student_id, question_id, paper_id, exam_label, error_type, diagnosis,
        student_work_image, student_work_region, mastery: mState, wrong_count, review_stage, next_review_at,
        occurred_at, mistakeUpdated, studentName, studentCode, className,
        workWidth, workHeight, reviewCount,
        srcImage, srcRegion, srcWidth, srcHeight,
        ...qRow
      } = row
      const decoded = decode(qRow)
      const isDue = mState !== 'mastered' && (!next_review_at || next_review_at <= today)
      return {
        id: mistakeId,
        studentId: student_id,
        studentName,
        studentCode: studentCode || '',
        className: className || '',
        questionId: question_id,
        paperId: paper_id,
        examLabel: exam_label,
        errorType: error_type,
        diagnosis,
        workImage: student_work_image || null,
        workWidth: workWidth || 0,
        workHeight: workHeight || 0,
        workRegion: student_work_region && student_work_region !== 'null' ? JSON.parse(student_work_region) : null,
        mastery: mState,
        isDue,
        wrongCount: wrong_count,
        reviewStage: review_stage,
        nextReviewAt: next_review_at,
        reviewCount: Number(reviewCount) || 0,
        occurredAt: occurred_at,
        updated: mistakeUpdated,
        question: {
          id: decoded.id,
          seq: decoded.seq,
          code: decoded.code,
          chapter: decoded.chapter,
          chapterLabel: decoded.chapter_label,
          title: decoded.title,
          stem: decoded.stem,
          type: decoded.type,
          tags: decoded.tags,
          hasAnswer: Boolean(decoded.answer),
          hasAnalysis: Boolean(decoded.analysis),
          figures: decoded.figures ?? [],
          diagrams: decoded.diagrams ?? [],
          previewSource: srcImage ? {
            image: srcImage,
            width: srcWidth,
            height: srcHeight,
            region: srcRegion ? JSON.parse(srcRegion) : null,
          } : null,
        },
      }
    })
  }

  function studentSummary(studentId) {
    const student = one(`SELECT s.*, c.name AS className
      FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = ?`, studentId)
    if (!student) throw new NotebookError('找不到这位学生。')
    const today = todayIsoDate()
    const records = all(`SELECT m.*, q.body, q.chapter_label
      FROM mistake_records m
      JOIN questions q ON q.id = m.question_id
      WHERE m.student_id = ?`, studentId)

    let newCount = 0, reviewingCount = 0, masteredCount = 0, dueCount = 0
    const tagStats = new Map()
    const errorTypeStats = new Map()
    const chapterStats = new Map()

    for (const r of records) {
      if (r.mastery === 'new') newCount++
      else if (r.mastery === 'reviewing') reviewingCount++
      else if (r.mastery === 'mastered') masteredCount++
      if (r.mastery !== 'mastered' && (!r.next_review_at || r.next_review_at <= today)) dueCount++

      if (r.error_type) {
        errorTypeStats.set(r.error_type, (errorTypeStats.get(r.error_type) || 0) + r.wrong_count)
      }
      if (r.chapter_label) {
        const chEntry = chapterStats.get(r.chapter_label) || { chapterLabel: r.chapter_label, count: 0, unmastered: 0 }
        chEntry.count++
        if (r.mastery !== 'mastered') chEntry.unmastered++
        chapterStats.set(r.chapter_label, chEntry)
      }
      const parsed = JSON.parse(r.body)
      for (const t of parsed.tags ?? []) {
        const cur = tagStats.get(t) || { tag: t, count: 0, unmastered: 0, totalWrongs: 0 }
        cur.count++
        cur.totalWrongs += r.wrong_count
        if (r.mastery !== 'mastered') cur.unmastered++
        tagStats.set(t, cur)
      }
    }

    const total = records.length
    const masteryRate = total ? Math.round((masteredCount / total) * 100) : 0
    const topWeakTags = [...tagStats.values()]
      .sort((a, b) => (b.unmastered - a.unmastered) || (b.totalWrongs - a.totalWrongs))
      .slice(0, 6)
    const errorTotal = [...errorTypeStats.values()].reduce((s, n) => s + n, 0)
    const errorTypes = [...errorTypeStats.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({ type, count, percent: errorTotal ? Math.round((count / errorTotal) * 100) : 0 }))
    const topChapters = [...chapterStats.values()]
      .sort((a, b) => (b.unmastered - a.unmastered) || (b.count - a.count))
      .slice(0, 5)

    return {
      student: {
        id: student.id,
        name: student.name,
        code: student.code,
        classId: student.class_id,
        className: student.className || '',
        note: student.note,
        aiReport: student.ai_report || '',
        aiReportAt: student.ai_report_at || '',
      },
      counts: { total, new: newCount, reviewing: reviewingCount, mastered: masteredCount, due: dueCount },
      masteryRate,
      topWeakTags,
      errorTypes,
      topChapters,
    }
  }

  function questionMistakes(questionId) {
    return listMistakes({ questionId, limit: 100 })
  }

  function reviewMistake(id, { outcome, note = '', photo = null }) {
    if (!['pass', 'wrong', 'master', 'unmaster'].includes(outcome)) {
      throw new NotebookError('复习打卡结果须为 master（已掌握）、unmaster（退回待巩固）、pass（通过）或 wrong（再次做错）。')
    }
    return transaction(() => {
      const current = one('SELECT * FROM mistake_records WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这条错题记录。')
      const now = new Date().toISOString()
      const cleanNote = text(note, 1000, '复习备注')
      const imgId = photo ? savePhoto(photo) : null

      let nextStage = current.review_stage
      let nextMastery = current.mastery
      let nextWrongCount = current.wrong_count
      let nextReviewAt = current.next_review_at
      let logOutcome = 'pass'

      if (outcome === 'master') {
        nextStage = 3
        nextMastery = 'mastered'
        nextReviewAt = null
        logOutcome = 'pass'
      } else if (outcome === 'unmaster') {
        nextStage = 0
        nextMastery = 'new'
        nextReviewAt = addDaysIsoDate(now, REVIEW_INTERVALS[0])
        logOutcome = 'wrong'
      } else if (outcome === 'pass') {
        nextStage = Math.min(REVIEW_INTERVALS.length, current.review_stage + 1)
        if (nextStage >= 3) {
          nextMastery = 'mastered'
          nextReviewAt = null
        } else {
          nextMastery = 'reviewing'
          nextReviewAt = addDaysIsoDate(now, REVIEW_INTERVALS[nextStage] || 7)
        }
        logOutcome = 'pass'
      } else {
        nextWrongCount = current.wrong_count + 1
        nextStage = 0
        nextMastery = 'new'
        nextReviewAt = addDaysIsoDate(now, REVIEW_INTERVALS[0])
        logOutcome = 'wrong'
      }

      run(`UPDATE mistake_records SET mastery = ?, wrong_count = ?, review_stage = ?, next_review_at = ?, updated = ? WHERE id = ?`,
        nextMastery, nextWrongCount, nextStage, nextReviewAt, now, id)
      run('INSERT INTO mistake_reviews (id, mistake_id, outcome, note, image, created) VALUES (?, ?, ?, ?, ?, ?)',
        randomUUID(), id, logOutcome, cleanNote, imgId, now)

      return {
        id,
        mastery: nextMastery,
        wrongCount: nextWrongCount,
        reviewStage: nextStage,
        nextReviewAt,
        updated: now,
      }
    })
  }

  function updateMistake(id, { errorType, diagnosis, examLabel, mastery, nextReviewAt, studentWorkRegion } = {}) {
    return transaction(() => {
      const current = one('SELECT * FROM mistake_records WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这条错题记录。')
      const nextErrorType = errorType === undefined ? current.error_type : text(errorType, 40, '错因分类')
      const nextDiagnosis = diagnosis === undefined ? current.diagnosis : text(diagnosis, 2000, '错因诊断')
      const nextExamLabel = examLabel === undefined ? current.exam_label : text(examLabel, 120, '作业/考试名称')
      const nextMastery = mastery === undefined ? current.mastery : (VALID_MASTERY.has(mastery) ? mastery : current.mastery)
      const nextReview = nextReviewAt === undefined ? current.next_review_at : (nextReviewAt ? text(nextReviewAt, 20, '下次复习日期') : null)
      const nextRegion = studentWorkRegion === undefined
        ? current.student_work_region
        : JSON.stringify(studentWorkRegion === null ? null : rectangle(studentWorkRegion))
      const now = new Date().toISOString()
      run(`UPDATE mistake_records SET error_type = ?, diagnosis = ?, exam_label = ?, mastery = ?, next_review_at = ?, student_work_region = ?, updated = ? WHERE id = ?`,
        nextErrorType, nextDiagnosis, nextExamLabel, nextMastery, nextReview, nextRegion, now, id)
      return { id, errorType: nextErrorType, diagnosis: nextDiagnosis, examLabel: nextExamLabel, mastery: nextMastery, nextReviewAt: nextReview }
    })
  }

  function deleteMistake(id) {
    return transaction(() => {
      const current = one('SELECT id FROM mistake_records WHERE id = ?', id)
      if (!current) throw new NotebookError('找不到这条错题记录。')
      run('DELETE FROM mistake_records WHERE id = ?', id)
      gcOrphanImages()
    })
  }

  function paperMistakeMatrix(paperId, { classId = null } = {}) {
    const paper = one('SELECT id, title, subtitle FROM papers WHERE id = ?', paperId)
    if (!paper) throw new NotebookError('找不到这份试卷。')
    const items = all(`SELECT pi.question_id, pi.section_name, pi.sort_order, q.seq, q.body
      FROM paper_items pi JOIN questions q ON q.id = pi.question_id
      WHERE pi.paper_id = ? ORDER BY pi.sort_order ASC, pi.rowid ASC`, paperId)
      .map((row, idx) => {
        const parsed = JSON.parse(row.body)
        return {
          index: idx + 1,
          questionId: row.question_id,
          sectionName: row.section_name || parsed.type || '',
          title: parsed.title || parsed.stem.slice(0, 48),
          stem: parsed.stem.slice(0, 120),
        }
      })
    const students = all(`SELECT s.id, s.name, s.code, s.class_id, c.name AS className
      FROM students s LEFT JOIN classes c ON c.id = s.class_id
      WHERE s.archived = 0 AND (? IS NULL OR s.class_id = ?)
      ORDER BY s.rowid ASC`, classId, classId)
    const qIds = items.map(i => i.questionId)
    const existing = []
    if (qIds.length) {
      const placeholders = qIds.map(() => '?').join(',')
      for (const m of all(`SELECT id, student_id, question_id, error_type, diagnosis, wrong_count FROM mistake_records WHERE question_id IN (${placeholders})`, ...qIds)) {
        existing.push({
          id: m.id,
          studentId: m.student_id,
          questionId: m.question_id,
          errorType: m.error_type,
          diagnosis: m.diagnosis,
          wrongCount: m.wrong_count,
        })
      }
    }
    return { paper, items, students, existing, errorTypes: STANDARD_ERROR_TYPES }
  }

  return {
    studentOverview,
    createClass,
    updateClass,
    deleteClass,
    createStudent,
    updateStudent,
    saveStudentReport,
    deleteStudent,
    ensureStudent,
    recordMistakes,
    listMistakes,
    studentSummary,
    questionMistakes,
    reviewMistake,
    updateMistake,
    deleteMistake,
    paperMistakeMatrix,
  }
}
