import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply, toNormalizedBox } from '../host.js'
import { openNotebook } from '../store.js'

test('registered save tool resolves only images owned by the current session', async t => {
  const home = mkdtempSync(join(tmpdir(), 'qbank-host-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const handlers = new Map()
  const disposers = []
  const recognized = new Set()
  const ownedPhoto = { attachmentId: 'owned', mediaType: 'image/png', name: '练习.png', width: 24, height: 32 }
  apply({
    on: (_name, fn) => disposers.push(fn),
    effect: fn => fn(),
    webServer: { register: () => () => {} },
    tools: { register: tool => handlers.set(tool.name, tool) },
    attachments: { async readImage(ref) {
      recognized.add(ref.attachmentId)
      return { ref, data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=', 'base64') }
    } },
  })
  let sqlite
  t.after(() => {
    sqlite?.close()
    disposers.forEach(dispose => dispose())
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    rmSync(home, { recursive: true, force: true })
  })
  sqlite = openNotebook(join(home, 'plugins-data', 'question-bank', 'question-bank.sqlite'))
  const chapter = sqlite.createPath({ subject: '数学', book: '八年级上册', chapter: '三角形' })
  const inherited = { ...ownedPhoto, attachmentId: 'inherited' }
  const events = [
    { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'image', attachment: inherited }] } },
    { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'image', attachment: ownedPhoto }] } },
    { type: 'user/message', data: { source: { kind: 'plugin' }, content: [{ type: 'image', attachment: inherited }] } },
  ]
  const session = { id: 'lesson', inheritedEventCount: 1, seq: events.length, eventAt: seq => events[seq] }
  const exec = { agent: { session }, signal: new AbortController().signal }
  const ctx = JSON.parse(handlers.get('qbank_context').execute({}, exec))
  assert.deepEqual(ctx.images.map(entry => entry.message), [1])
  const tool = handlers.get('qbank_save')
  const args = { questions: [{ number: '3', stem: '请证明', figures: [[.1, .1, .7, .5]] }, { number: '5', stem: '计算 $x^2$。', review: '公式待核对' }] }
  await assert.rejects(tool.execute({ ...args, message: 0 }, exec), /当前会话/)
  const result = await tool.execute(args, exec)
  assert.deepEqual(await tool.execute(args, exec), result)
  assert.deepEqual(result.map(entry => entry.number), ['3', '5'])
  assert.ok(result.every(entry => entry.chapter === chapter.id))
  assert.deepEqual([...recognized], ['owned'])
  assert.equal(sqlite.question(result[0].id).sources[0].message, '1')
  assert.deepEqual(tool.output.presentationMeta(args, result).questions, result)

  // Open AI tools: manage_folders, check_duplicates, get_question, update_question
  assert.ok(handlers.has('qbank_manage_folders'))
  assert.ok(handlers.has('qbank_check_duplicates'))
  assert.ok(handlers.has('qbank_get_question'))
  assert.ok(handlers.has('qbank_update_question'))
  const mf = JSON.parse(handlers.get('qbank_manage_folders').execute({
    paths: [{ subject: '数学', book: '七年级上册', chapter: '第1章 有理数' }],
  }, exec))
  assert.equal(mf.created.length, 1)
  const dups = JSON.parse(handlers.get('qbank_check_duplicates').execute({
    chapter: chapter.id, stem: '计算 $x^2$。',
  }, exec))
  assert.ok(dups.some(d => d.id === result[1].id))
  const updated = JSON.parse(handlers.get('qbank_update_question').execute({
    id: result[1].id, chapter: mf.created[0].id, title: '代数求值',
  }, exec))
  assert.equal(updated.chapter, mf.created[0].id)
  assert.equal(updated.code, '#001')
})

test('toNormalizedBox converts 0-1000 corners and legacy 0-1 boxes with safe padding', () => {
  // Exact conversion without padding
  assert.deepEqual(toNormalizedBox([130, 765, 540, 830]), [0.13, 0.765, 0.41, 0.065])
  // Padded conversion expands slightly to prevent clipping arrows/letters
  const padded = toNormalizedBox([130, 765, 540, 830], { pad: true })
  assert.ok(padded[0] < 0.13 && padded[1] < 0.765)
  assert.ok(padded[0] + padded[2] > 0.54 && padded[1] + padded[3] > 0.83)
  // Clamping near edges stays within [0, 1]
  const clamped = toNormalizedBox([5, 10, 995, 990], { pad: true })
  assert.equal(clamped[0], 0)
  assert.equal(clamped[1], 0)
  assert.equal(clamped[0] + clamped[2], 1)
  assert.equal(clamped[1] + clamped[3], 1)
  // Legacy 0-1 [left, top, width, height] backward compatibility
  assert.deepEqual(toNormalizedBox([0.1, 0.2, 0.5, 0.3]), [0.1, 0.2, 0.5, 0.3])
  const paddedLegacy = toNormalizedBox([0.1, 0.2, 0.5, 0.3], { pad: true })
  assert.ok(paddedLegacy[0] < 0.1 && paddedLegacy[1] < 0.2 && paddedLegacy[2] > 0.5 && paddedLegacy[3] > 0.3)
})

test('qbank_save returns exact declared schema fields without extra keys', async t => {
  const home = mkdtempSync(join(tmpdir(), 'qbank-schema-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const handlers = new Map()
  const disposers = []
  apply({
    on: (_name, fn) => disposers.push(fn),
    effect: fn => fn(),
    webServer: { register: () => () => {} },
    tools: { register: tool => handlers.set(tool.name, tool) },
    attachments: { async readImage(ref) { return { ref, data: Buffer.from('') } } },
  })
  t.after(() => {
    disposers.forEach(dispose => dispose())
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    rmSync(home, { recursive: true, force: true })
  })
  const events = [{ type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'save' }] } }]
  const exec = { agent: { session: { id: 's1', inheritedEventCount: 0, seq: 1, eventAt: i => events[i] } }, signal: new AbortController().signal }
  const tool = handlers.get('qbank_save')
  const allowedKeys = new Set(Object.keys(tool.output.schema.items.properties))
  const res = await tool.execute({ questions: [{ number: '1', stem: '2024的倒数是（）' }] }, exec)
  assert.equal(res.length, 1)
  for (const k of Object.keys(res[0])) {
    assert.ok(allowedKeys.has(k), `Unexpected undeclared output key: ${k}`)
  }
})

