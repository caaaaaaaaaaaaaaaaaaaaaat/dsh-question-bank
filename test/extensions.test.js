import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { openNotebook } from '../store.js'
import { apply } from '../host.js'
import { renderPaperHtml } from '../host/paper-render.js'

const samplePhoto = {
  mediaType: 'image/png',
  width: 64,
  height: 48,
  data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=', 'base64'),
}

const sampleSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><line x1="10" y1="10" x2="90" y2="90" stroke="#18202c"/></svg>'

function makeStore(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-qbank-ext-'))
  const file = join(dir, 'notebook.sqlite')
  const store = openNotebook(file)
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }) })
  const ch = store.createPath({ subject: '初中数学', book: '七年级上册', chapter: '第1章 有理数' })
  const saved = store.saveBatch({
    chapter: ch.id,
    request: 'seed/1',
    questions: [
      { number: '1', type: '解答题', title: '有理数混合运算', stem: '计算 $(-2)^3 + |{-5}|$。', tags: ['有理数运算', '绝对值'], answer: '$-3$', analysis: '先乘方再求和。', photo: samplePhoto, figures: [[0.1, 0.1, 0.5, 0.4]] },
      { number: '2', type: '选择题', title: '相反数概念', stem: '$-3$ 的相反数是（） A. 3 B. -3', tags: ['相反数'], answer: 'A', diagrams: [{ svg: sampleSvg, caption: '数轴' }] },
      { number: '3', type: '填空题', title: '绝对值方程', stem: '若 $|x|=4$，则 $x=$____。', tags: ['绝对值'], answer: '$\\pm 4$' },
    ],
  })
  return { store, ch, saved, dir, file }
}

test('schema v3 database migrates cleanly to v4 without losing existing questions', t => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-qbank-mig-'))
  const file = join(dir, 'v3.sqlite')
  let store
  t.after(() => { store?.close(); rmSync(dir, { recursive: true, force: true }) })

  const raw = new DatabaseSync(file)
  raw.exec(`
    CREATE TABLE folders (id TEXT PRIMARY KEY, parent TEXT REFERENCES folders(id), name TEXT NOT NULL, depth INTEGER NOT NULL) STRICT;
    CREATE TABLE questions (
      id TEXT PRIMARY KEY, chapter TEXT REFERENCES folders(id), request TEXT NOT NULL, number TEXT NOT NULL,
      body TEXT NOT NULL, created TEXT NOT NULL, revision INTEGER NOT NULL,
      seq INTEGER NOT NULL DEFAULT 0, chapter_label TEXT NOT NULL DEFAULT '未归类',
      tags_text TEXT NOT NULL DEFAULT '', stem_norm TEXT NOT NULL DEFAULT ''
    ) STRICT;
    CREATE TABLE images (id TEXT PRIMARY KEY, mediaType TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, data BLOB NOT NULL) STRICT;
    CREATE TABLE sources (id TEXT PRIMARY KEY, question TEXT NOT NULL, image TEXT, note TEXT NOT NULL, number TEXT NOT NULL, region TEXT NOT NULL, session TEXT, message TEXT, created TEXT NOT NULL) STRICT;
    CREATE TABLE settings (id INTEGER PRIMARY KEY, value TEXT NOT NULL) STRICT;
    INSERT INTO questions VALUES ('q1', NULL, 'r1', '1', '{"title":"旧题","stem":"1+1=?","type":"填空题","tags":[],"answer":"2","analysis":"","aiAnswer":false,"aiAnalysis":false,"review":"","figures":[],"diagrams":[]}', '2026-12-01T00:00:00Z', 1, 1, '未归类', '', '11');
    PRAGMA user_version = 3;
  `)
  raw.close()

  store = openNotebook(file)
  assert.equal(store.question('q1').title, '旧题')
  const cart = store.cartAdd({ questionId: 'q1', score: 5 })
  assert.equal(cart.totalCount, 1)
  assert.equal(cart.totalScore, 5)
  const stu = store.createStudent({ name: '张三' })
  const recs = store.recordMistakes({ records: [{ studentId: stu.id, questionId: 'q1', errorType: '计算失误' }] })
  assert.equal(recs.length, 1)
})

test('paper cart add/update/group-reorder/create/loadToCart and cascade delete work end-to-end', t => {
  const { store, saved } = makeStore(t)
  const [q1, q2, q3] = saved

  let cart = store.cartAdd({ questionIds: [q1.id, q2.id, q3.id] })
  assert.equal(cart.totalCount, 3)
  // Duplicate add is idempotent
  cart = store.cartAdd({ questionId: q2.id })
  assert.equal(cart.totalCount, 3)

  // Group by type: 选择题 (q2) -> 填空题 (q3) -> 解答题 (q1)
  cart = store.cartReorder({ groupByType: true })
  assert.deepEqual(cart.questionIds, [q2.id, q3.id, q1.id])

  // Update scores
  cart = store.cartUpdate({ items: [{ questionId: q2.id, score: 3 }, { questionId: q3.id, score: 4 }, { questionId: q1.id, score: 10 }] })
  assert.equal(cart.totalScore, 17)

  // Create paper & clear cart
  const paper = store.paperCreate({
    title: '有理数周测卷',
    subtitle: '第1周巩固',
    mode: 'blank',
    fromCart: true,
    clearCart: true,
    config: { answerPosition: 'end', blankSpace: 'large' },
  })
  assert.equal(paper.totalCount, 3)
  assert.equal(paper.totalScore, 17)
  assert.equal(store.cartGet().totalCount, 0)
  assert.equal(store.paperList().length, 1)

  // Reload paper back to cart
  const loaded = store.paperLoadToCart(paper.id)
  assert.equal(loaded.cart.totalCount, 3)
  assert.equal(loaded.cart.totalScore, 17)

  // Deleting a question cascades cleanly out of cart & paper_items
  store.deleteQuestion(q3.id)
  assert.equal(store.cartGet().totalCount, 2)
  assert.equal(store.paperGet(paper.id).totalCount, 2)
})

test('student error notebook closed loop: roster, mistakes, review intervals, summary, matrix & backup v2', t => {
  const { store, saved } = makeStore(t)
  const [q1, q2, q3] = saved

  const cls = store.createClass({ name: '初一(3)班', grade: '七年级' })
  const zhang = store.ensureStudent({ name: '张三', className: '初一(3)班', code: '01' })
  const zhangAgain = store.ensureStudent({ name: '张三', className: '初一(3)班' })
  assert.equal(zhang.id, zhangAgain.id)
  assert.equal(zhangAgain.existed, true)
  const li = store.createStudent({ name: '李四', classId: cls.id })

  // Record mistakes
  const r1 = store.recordMistakes({
    records: [
      { studentId: zhang.id, questionId: q1.id, errorType: '计算失误', diagnosis: '负数的奇次幂符号算错', examLabel: '第1周周测' },
      { studentId: zhang.id, questionId: q3.id, errorType: '审题漏条件', diagnosis: '漏写负解 -4', examLabel: '第1周周测' },
      { studentId: li.id, questionId: q1.id, errorType: '概念不清', diagnosis: '绝对值去符号出错', examLabel: '第1周周测' },
    ],
  })
  assert.equal(r1.length, 3)

  // Repeated mistake on same (student, question) increments wrong_count
  const rRepeat = store.recordMistakes({
    records: [{ studentId: zhang.id, questionId: q1.id, errorType: '计算失误', diagnosis: '再次算错符号' }],
  })
  assert.equal(rRepeat[0].repeated, true)
  assert.equal(rRepeat[0].wrongCount, 2)

  // High-frequency mistake sorting in question bank
  const highFreq = store.search({ sort: 'mistakes', minMistakes: 1 })
  assert.equal(highFreq[0].id, q1.id)
  assert.equal(highFreq[0].mistakeCount, 2)
  assert.equal(highFreq.length, 2) // q1 (2) and q3 (1)

  // Review check-in progression: pass -> stage 1 -> stage 2 -> stage 3 (mastered)
  const mistakeId = r1[1].id // zhang q3
  let rv = store.reviewMistake(mistakeId, { outcome: 'pass', note: '重做全对' })
  assert.equal(rv.mastery, 'reviewing')
  assert.equal(rv.reviewStage, 1)
  assert.ok(rv.nextReviewAt)
  rv = store.reviewMistake(mistakeId, { outcome: 'pass' })
  assert.equal(rv.mastery, 'reviewing')
  assert.equal(rv.reviewStage, 2)
  rv = store.reviewMistake(mistakeId, { outcome: 'pass' })
  assert.equal(rv.mastery, 'mastered')
  assert.equal(rv.nextReviewAt, null)

  // Wrong check-in resets to new & increments wrongCount
  rv = store.reviewMistake(mistakeId, { outcome: 'wrong', note: '又忘了负号' })
  assert.equal(rv.mastery, 'new')
  assert.equal(rv.wrongCount, 2)
  assert.equal(rv.reviewStage, 0)

  // Student analytics summary
  const summary = store.studentSummary(zhang.id)
  assert.equal(summary.counts.total, 2)
  assert.equal(summary.topWeakTags[0].tag, '绝对值') // appears in both q1 and q3
  assert.ok(summary.errorTypes.some(e => e.type === '计算失误'))

  // Paper matrix integration
  const paper = store.paperCreate({ title: '周测卷', items: [q1.id, q2.id], fromCart: false })
  const matrix = store.paperMistakeMatrix(paper.id)
  assert.equal(matrix.items.length, 2)
  assert.equal(matrix.students.length, 2)
  assert.equal(matrix.existing.length, 2) // zhang + li on q1

  // Backup v2 & Restore roundtrip preserves papers, cart, students (with ai_report), mistakes & reviews
  store.saveStudentReport(zhang.id, '1. 整体学情良好；2. 绝对值分类讨论需加强；3. 下周重点练5道绝对值综合题。')
  store.cartAdd({ bucket: 'mistake', items: [{ questionId: q1.id, mistakeId: r1[0].id }] })
  const snap = store.backup()
  assert.equal(snap.version, 2)
  assert.equal(snap.students.length, 2)
  assert.equal(snap.mistake_records.length, 3)
  const copy = openNotebook(':memory:')
  t.after(() => copy.close())
  copy.restore(snap)
  assert.equal(copy.studentOverview().students.length, 2)
  assert.match(copy.studentSummary(zhang.id).student.aiReport, /绝对值分类讨论/)
  assert.equal(copy.listMistakes({ studentId: zhang.id }).length, 2)
  assert.equal(copy.paperList().length, 1)
  assert.equal(copy.cartGet('mistake').items[0].mistake.studentName, '张三')
  assert.equal(copy.cartGet('bank').totalCount, 0)
})

test('host registers all 6 v2.0 AI tools and paper HTML renderer outputs standalone & print-ready docs', async t => {
  const home = mkdtempSync(join(tmpdir(), 'dsh-qbank-hostv2-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const tools = new Map()
  const routes = new Map()
  const disposers = []

  apply({
    on: (_name, fn) => disposers.push(fn),
    effect: fn => fn(),
    webServer: { register: r => { routes.set(r.path, r.handler); return () => {} } },
    tools: { register: tool => tools.set(tool.name, tool) },
    attachments: {
      async readImage(ref) {
        return { ref, data: samplePhoto.data }
      },
    },
  })

  let sqlite
  t.after(() => {
    sqlite?.close()
    disposers.forEach(d => d())
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(home, { recursive: true, force: true })
  })

  for (const name of [
    'qbank_cart_manage',
    'qbank_create_paper',
    'qbank_manage_students',
    'qbank_record_mistakes',
    'qbank_student_mistakes',
    'qbank_review_mistake',
    'qbank_save_student_report',
  ]) {
    assert.ok(tools.has(name), `expected tool ${name} to be registered`)
  }
  assert.ok(routes.has('/dsh-question-bank/paper-print'))
  assert.ok(routes.has('/dsh-question-bank/paper-export'))
  assert.ok(routes.has('/dsh-question-bank/paper-pdf'))
  assert.ok(routes.has('/dsh-question-bank/ext-papers.js'))
  assert.ok(routes.has('/dsh-question-bank/ext-mistakes.js'))

  // Seed via qbank_save + record mistake via AI tools with photo workRegion
  const ownedPhoto = { attachmentId: 'hw1', mediaType: 'image/png', name: 'hw.png', width: 64, height: 48 }
  const events = [
    { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'image', attachment: ownedPhoto }] } },
  ]
  const exec = {
    agent: { session: { id: 's-v2', inheritedEventCount: 0, seq: 1, eventAt: i => events[i] } },
    signal: new AbortController().signal,
  }
  const saved = await tools.get('qbank_save').execute({
    chapter: '',
    questions: [{ number: '1', type: '计算题', stem: '计算 $2^3 + 1$', answer: '9', analysis: '8+1=9' }],
  }, exec)
  const qId = saved[0].id

  const rosterRes = JSON.parse(tools.get('qbank_manage_students').execute({
    action: 'ensure',
    students: [{ name: '王小明', className: '七(1)班' }],
  }, exec))
  assert.equal(rosterRes.results[0].name, '王小明')

  const recRes = JSON.parse(await tools.get('qbank_record_mistakes').execute({
    studentName: '王小明',
    className: '七(1)班',
    examLabel: '课堂小测',
    items: [{ questionId: qId, errorType: '计算失误', diagnosis: '把 $2^3$ 算成了 6', workRegion: [100, 200, 600, 500] }],
  }, exec))
  assert.equal(recRes.recorded, 1)

  const repSaved = JSON.parse(tools.get('qbank_save_student_report').execute({
    studentId: rosterRes.results[0].id,
    report: '1. 整体表现积极；2. 运算细节需加强；3. 下周重点做基础巩固题。',
  }, exec))
  assert.match(repSaved.aiReport, /基础巩固题/)

  const stuReport = JSON.parse(tools.get('qbank_student_mistakes').execute({ studentName: '王小明' }, exec))
  assert.equal(stuReport.summary.counts.total, 1)
  assert.equal(stuReport.mistakes[0].diagnosis, '把 $2^3$ 算成了 6')
  assert.ok(Array.isArray(stuReport.mistakes[0].workRegion))

  const cartRes = JSON.parse(tools.get('qbank_cart_manage').execute({ action: 'add', questionIds: [qId], score: 5 }, exec))
  assert.equal(cartRes.totalCount, 1)

  const paperRes = JSON.parse(tools.get('qbank_create_paper').execute({
    bucket: 'bank',
    title: '王小明巩固卷',
    mode: 'review',
    studentId: rosterRes.results[0].id,
    answerPosition: 'end',
  }, exec))
  assert.equal(paperRes.totalCount, 1)

  // Render standalone HTML and verify KaTeX, title, formula, and answer appendix
  sqlite = openNotebook(join(home, 'plugins-data', 'question-bank', 'question-bank.sqlite'))
  const fullPaper = sqlite.paperGet(paperRes.id)
  const html = await renderPaperHtml(fullPaper, {
    store: sqlite,
    getSharp: () => null,
    standalone: true,
    katexScript: '/* katex */',
    printCss: 'body{}',
  })
  assert.match(html, /王小明巩固卷/)
  assert.match(html, /参考答案与解析/)
  assert.match(html, /data-tex="2\^3 \+ 1"/)
  assert.match(html, /\/\* katex \*\//)
})

test('AI-generated questions preserve origin/difficulty/parentQuestionId and support origin filtering & offline one-click mastery', t => {
  const { store, ch, saved } = makeStore(t)
  const parent = saved[0]
  const [aiQ] = store.saveBatch({
    chapter: ch.id,
    request: 'ai-gen/1',
    questions: [{
      number: 'AI-1',
      type: '解答题',
      title: '有理数拔高变式',
      stem: '计算 $(-3)^3 + |{-7}| - 2^2$。',
      tags: ['有理数运算', '绝对值'],
      answer: '$-24$',
      analysis: '依次计算乘方与绝对值。',
      origin: 'ai_generated',
      difficulty: 'hard',
      parentQuestionId: parent.id,
    }],
  })

  const full = store.question(aiQ.id)
  assert.equal(full.origin, 'ai_generated')
  assert.equal(full.difficulty, 'hard')
  assert.equal(full.parentQuestionId, parent.id)

  const onlyAi = store.search({ origin: 'ai_generated' })
  assert.equal(onlyAi.length, 1)
  assert.equal(onlyAi[0].id, aiQ.id)
  const onlyIntake = store.search({ origin: 'intake' })
  assert.equal(onlyIntake.length, 3)

  // Offline one-click master / unmaster
  const stu = store.createStudent({ name: '线下测试生' })
  const [rec] = store.recordMistakes({ records: [{ studentId: stu.id, questionId: parent.id }] })
  const mastered = store.reviewMistake(rec.id, { outcome: 'master' })
  assert.equal(mastered.mastery, 'mastered')
  assert.equal(mastered.nextReviewAt, null)
  const unmastered = store.reviewMistake(rec.id, { outcome: 'unmaster' })
  assert.equal(unmastered.mastery, 'new')
})

test('bank cart and mistake cart stay strictly isolated and default paper omits answer/analysis', t => {
  const { store, saved } = makeStore(t)
  const [q1, q2] = saved
  const stu = store.createStudent({ name: '陈同学' })
  const [m] = store.recordMistakes({ records: [{ studentId: stu.id, questionId: q2.id, errorType: '计算失误' }] })

  store.cartAdd({ bucket: 'bank', questionId: q1.id })
  store.cartAdd({ bucket: 'mistake', items: [{ questionId: q2.id, mistakeId: m.id }] })
  assert.deepEqual(store.cartGet('bank').questionIds, [q1.id])
  assert.deepEqual(store.cartGet('mistake').questionIds, [q2.id])

  const pBank = store.paperCreate({ bucket: 'bank', title: '常规题库卷', fromCart: true })
  const pMistake = store.paperCreate({ bucket: 'mistake', title: '陈同学巩固卷', mode: 'review', fromCart: true })
  assert.equal(pBank.config.answerPosition, 'none')
  assert.equal(pMistake.config.answerPosition, 'none')
  assert.equal(store.paperList({ bucket: 'bank' }).length, 1)
  assert.equal(store.paperList({ bucket: 'mistake' }).length, 1)
  assert.equal(store.paperList({ bucket: 'bank' })[0].id, pBank.id)
  assert.equal(store.paperList({ bucket: 'mistake' })[0].id, pMistake.id)
})
