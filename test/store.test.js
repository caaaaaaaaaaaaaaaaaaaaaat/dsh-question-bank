import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const imported = await import('../store.js').catch(error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
  return {}
})

const photo = {
  mediaType: 'image/png',
  width: 48,
  height: 64,
  data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=', 'base64'),
}
const box = [0.1, 0.2, 0.8, 0.6]

function setup(t) {
  assert.equal(typeof imported.openNotebook, 'function', 'the plugin should expose a SQLite notebook')
  const dir = mkdtempSync(join(tmpdir(), 'dsh-qbank-'))
  const path = join(dir, 'notebook.sqlite')
  let store = imported.openNotebook(path)
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }) })
  const subject = store.createFolder({ name: '数学' })
  const book = store.createFolder({ parent: subject.id, name: '八上' })
  const chapter = store.createFolder({ parent: book.id, name: '全等三角形' })
  return { chapter, get store() { return store }, reopen() { store.close(); store = imported.openNotebook(path) } }
}

test('one photo can be retained for two numbered questions and retried after a restart', t => {
  const repo = setup(t)
  const args = { chapter: repo.chapter.id, request: 'session/turn', questions: [
    { number: '3', stem: '计算 $x^2$。', photo, region: box, tags: ['全等'] },
    { number: '5', stem: '证明。', photo, figures: [box], review: '右下模糊', analysis: 'AI 草稿' },
  ] }
  const saved = repo.store.saveBatch(args)
  assert.equal(saved.length, 2)
  assert.equal(repo.store.search({ q: '全等', review: true }).length, 1)
  repo.reopen()
  assert.deepEqual(repo.store.saveBatch(args), saved)
  assert.equal(repo.store.search({}).length, 2)
  const question = repo.store.question(saved[1].id)
  assert.deepEqual(question.figures, [box])
  assert.deepEqual(Buffer.from(repo.store.image(question.sources[0].image).data), photo.data)
  assert.equal(repo.store.question(saved[0].id).sources[0].image, question.sources[0].image)
  assert.equal(repo.store.question(saved[0].id).stem, '计算 $x^2$。')
})

test('bad later questions roll back an entire batch and invalid restore preserves existing data', t => {
  const { store, chapter } = setup(t)
  assert.throws(() => store.saveBatch({ chapter: chapter.id, request: 'invalid', questions: [
    { number: '3', stem: '应回滚' }, { number: '5', stem: '无效区域', photo, region: [.9, .1, .5, .5] },
  ] }), /区域/u)
  assert.equal(store.search({}).length, 0)
  const [saved] = store.saveBatch({ chapter: chapter.id, request: 'valid', questions: [{ number: '1', stem: '保留', photo }] })
  const backup = store.backup()
  backup.images[0].data = Buffer.from('corrupt').toString('base64')
  assert.throws(() => store.restore(backup), /图片/u)
  assert.equal(store.question(saved.id).stem, '保留')
})

test('renaming, editing, added sources and preferences survive a portable backup', t => {
  const { store, chapter } = setup(t)
  const [saved] = store.saveBatch({ chapter: chapter.id, request: 'sample', questions: [{ number: '5', stem: '待确认', review: '公式', photo }] })
  store.renameFolder(chapter.id, '直角三角形')
  store.preferences({ chapter: chapter.id, answer: true, analysis: false, tags: true })
  store.update(saved.id, { stem: '更正 $x=5$', review: '', tags: ['勾股定理'], answer: '5' }, store.question(saved.id).revision)
  assert.throws(() => store.update(saved.id, { stem: '过期修改' }, 1), /更新/u)
  store.addSource(saved.id, { note: '漏写条件', photo })
  const copy = imported.openNotebook(':memory:')
  t.after(() => copy.close())
  copy.restore(store.backup())
  const question = copy.question(saved.id)
  assert.equal(question.stem, '更正 $x=5$')
  assert.equal(question.aiAnswer, false)
  assert.equal(question.sources.length, 2)
  assert.equal(question.sources[1].note, '漏写条件')
  assert.equal(copy.overview().folders.find(folder => folder.id === chapter.id).name, '直角三角形')
  assert.equal(copy.overview().preferences.answer, true)
  assert.equal(copy.search({ review: true }).length, 0)
})

test('multi-dimensional filters support subject/book scope, type, answer, analysis and tag states', t => {
  const { store, chapter } = setup(t)
  const folders = store.overview().folders
  const subject = folders.find(f => f.depth === 0)
  const book = folders.find(f => f.depth === 1)
  const ch2 = store.createFolder({ parent: book.id, name: '轴对称' })
  store.saveBatch({ chapter: chapter.id, request: 'r1', questions: [
    { number: '1', type: '选择题', stem: '选A', tags: ['全等'], answer: 'A' },
    { number: '2', type: '解答题', stem: '证明题', review: '图待核对', analysis: '辅助线' },
  ] })
  store.saveBatch({ chapter: ch2.id, request: 'r2', questions: [
    { number: '3', type: '填空题', stem: '填空', tags: ['对称'], answer: '5', analysis: '对称性质' },
  ] })
  assert.equal(store.search({ subject: subject.id }).length, 3)
  assert.equal(store.search({ book: book.id }).length, 3)
  assert.equal(store.search({ chapter: ch2.id }).length, 1)
  assert.equal(store.search({ type: '选择题' }).length, 1)
  assert.equal(store.search({ hasAnswer: 'yes' }).length, 2)
  assert.equal(store.search({ hasAnswer: 'no' }).length, 1)
  assert.equal(store.search({ hasAnalysis: 'yes' }).length, 2)
  assert.equal(store.search({ hasTags: 'yes' }).length, 2)
  assert.equal(store.search({ hasTags: 'no' }).length, 1)
  assert.equal(store.search({ reviewState: 'pending' }).length, 1)
  assert.equal(store.search({ reviewState: 'done' }).length, 2)
  assert.deepEqual(store.types({ book: book.id }).sort(), ['填空题', '解答题', '选择题'])
})

test('uncategorized questions, autoChapter preference, and search image previews work cleanly', t => {
  const { store, chapter } = setup(t)
  assert.equal(store.overview().preferences.autoChapter, true)
  store.preferences({ autoChapter: false })
  assert.equal(store.overview().preferences.autoChapter, false)
  const saved = store.saveBatch({
    chapter: null,
    request: 'auto-batch',
    questions: [
      { number: '1', title: '未归类几何题', type: '解答题', stem: '求证全等', photo, figures: [box], chapter: '' },
      { number: '2', title: '匹配到章节的题', type: '选择题', stem: '选B', photo, chapter: chapter.id },
      { number: '3', title: '未知章节回退未归类', stem: '回退测试', chapter: 'non-existent-id' },
    ],
  })
  assert.equal(saved[0].chapter, null)
  assert.equal(saved[1].chapter, chapter.id)
  assert.equal(saved[2].chapter, null)
  const uncat = store.search({ uncategorized: true })
  assert.equal(uncat.length, 2)
  const withFig = uncat.find(q => q.id === saved[0].id)
  assert.deepEqual(withFig.figures, [box])
  assert.equal(withFig.previewSource.width, photo.width)
  assert.ok(withFig.previewSource.image)
  // Can re-assign uncategorized question to a chapter and back to uncategorized
  store.update(saved[0].id, { chapter: chapter.id }, store.question(saved[0].id).revision)
  assert.equal(store.question(saved[0].id).chapter, chapter.id)
  store.update(saved[0].id, { chapter: '' }, store.question(saved[0].id).revision)
  assert.equal(store.question(saved[0].id).chapter, null)
})

test('per-chapter sequential codes increment automatically, chapter_label stays synced, and duplicates merge cleanly', t => {
  const { store, chapter } = setup(t)
  const q1 = store.saveBatch({
    chapter: chapter.id,
    request: 'seq-1',
    questions: [
      { number: '1', title: '数轴比较', stem: '如图，数轴上点 $A$ 和点 $B$ 分别表示数 $a$ 和 $b$，求 $a+b$。', tags: ['数轴'] },
      { number: '2', title: '倒数概念', stem: '2024 的倒数是多少？', tags: ['倒数'] },
    ],
  })
  assert.equal(q1[0].seq, 1)
  assert.equal(q1[0].code, '#001')
  assert.equal(q1[1].seq, 2)
  assert.equal(q1[1].code, '#002')
  assert.match(store.question(q1[0].id).chapterLabel, /全等三角形/)

  // Exact duplicate with spacing variation merges source instead of inserting a duplicate question
  const dup = store.saveBatch({
    chapter: chapter.id,
    request: 'seq-2',
    questions: [
      { number: '3', stem: '如图，数轴上点$A$和点$B$分别表示数$a$和$b$，求$a+b$', tags: ['数轴'] },
    ],
  })
  assert.equal(dup[0].duplicate, true)
  assert.equal(dup[0].id, q1[0].id)
  assert.equal(store.search({}).length, 2)
  assert.equal(store.question(q1[0].id).sources.length, 2)

  // Narrow-scope duplicate search finds it with exact=true
  const found = store.findDuplicates({ chapter: chapter.id, tags: ['数轴'], stem: '如图，数轴上点$A$和点$B$分别表示数$a$和$b$，求$a+b$' })
  assert.equal(found[0].id, q1[0].id)
  assert.equal(found[0].exact, true)

  // Renaming chapter refreshes chapter_label
  store.renameFolder(chapter.id, '有理数')
  assert.match(store.question(q1[0].id).chapterLabel, /有理数/)

  // Moving to uncategorized assigns uncategorized seq #001
  store.update(q1[1].id, { chapter: null }, store.question(q1[1].id).revision)
  const moved = store.question(q1[1].id)
  assert.equal(moved.seq, 1)
  assert.equal(moved.code, '#001')
  assert.equal(moved.chapterLabel, '未归类')
})

test('sanitized SVG redraw diagrams and model preferences persist safely', t => {
  const { store, chapter } = setup(t)
  store.preferences({ modelProvider: 'deepseek-official', modelId: 'deepseek-v4.1-flash', redrawDirtyDiagrams: true })
  assert.equal(store.overview().preferences.modelProvider, 'deepseek-official')
  assert.equal(store.overview().preferences.modelId, 'deepseek-v4.1-flash')
  assert.equal(store.overview().preferences.redrawDirtyDiagrams, true)

  const dirtySvg = '<svg viewBox="0 0 200 120" onload="alert(1)"><script>evil()</script><rect width="200" height="120" fill="#fff"/><polygon points="100,15 30,100 170,100" fill="none" stroke="#18202c" stroke-width="2"/></svg>'
  const [saved] = store.saveBatch({
    chapter: chapter.id,
    request: 'svg-1',
    questions: [{
      number: '1', title: '带辅助线重绘测试', stem: '如图，证明三角形全等。',
      diagrams: [{ svg: dirtySvg, caption: '重绘几何图', reason: '原图含手写辅助线' }],
    }],
  })
  const q = store.question(saved.id)
  assert.equal(q.diagrams.length, 1)
  assert.ok(!q.diagrams[0].svg.includes('<script>'))
  assert.ok(!q.diagrams[0].svg.includes('onload='))
  assert.ok(q.diagrams[0].svg.includes('xmlns="http://www.w3.org/2000/svg"'))
  assert.equal(store.search({ chapter: chapter.id })[0].diagrams.length, 1)
})

test('deleting folders preserves questions by moving them to uncategorized, and clearAll wipes cleanly', t => {
  const { store, chapter } = setup(t)
  const subject = store.overview().folders.find(f => f.depth === 0)
  const [saved] = store.saveBatch({
    chapter: chapter.id,
    request: 'del-1',
    questions: [{ number: '1', title: '保留的题', stem: '测试删除目录不丢题' }],
  })
  const res = store.deleteFolder(subject.id)
  assert.equal(res.deletedFolders, 3)
  assert.equal(res.movedQuestions, 1)
  assert.equal(store.overview().folders.length, 0)
  const moved = store.question(saved.id)
  assert.equal(moved.chapter, null)
  assert.equal(moved.chapterLabel, '未归类')
  assert.equal(moved.code, '#001')

  store.clearAll()
  assert.equal(store.search({}).length, 0)
  assert.equal(store.overview().folders.length, 0)
})

