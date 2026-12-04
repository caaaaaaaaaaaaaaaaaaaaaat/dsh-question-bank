import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { NotebookError } from '../store.js'
import { renderPaperHtml } from './paper-render.js'

const execFileAsync = promisify(execFile)

function findChromiumBinary() {
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
        join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/usr/bin/microsoft-edge',
        ]
  return candidates.find(p => p && existsSync(p)) || null
}

async function htmlToPdfBuffer(html) {
  const bin = findChromiumBinary()
  if (!bin) {
    throw new NotebookError('本机未检测到 Edge 或 Chrome 浏览器，请改用「导出离线 HTML」后在浏览器中另存为 PDF。')
  }
  const token = randomUUID()
  const htmlPath = join(tmpdir(), `dsh-paper-${token}.html`)
  const pdfPath = join(tmpdir(), `dsh-paper-${token}.pdf`)
  try {
    writeFileSync(htmlPath, html, 'utf8')
    const fileUrl = pathToFileURL(htmlPath).href
    const baseArgs = [
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--print-to-pdf-no-header',
      '--no-pdf-header-footer',
      `--print-to-pdf=${pdfPath}`,
      fileUrl,
    ]
    try {
      await execFileAsync(bin, ['--headless=new', ...baseArgs], { timeout: 20000, windowsHide: true })
    } catch {
      await execFileAsync(bin, ['--headless', ...baseArgs], { timeout: 20000, windowsHide: true })
    }
    if (!existsSync(pdfPath)) throw new NotebookError('PDF 生成未返回文件，请重试或导出离线 HTML。')
    return readFileSync(pdfPath)
  } finally {
    try { rmSync(htmlPath, { force: true }) } catch {}
    try { rmSync(pdfPath, { force: true }) } catch {}
  }
}

export function registerPaperTools({ register, store, str, int, boolean, array, object }) {
  register('qbank_cart_manage',
    '管理题库登记的「试题篮」（bucket="bank"，默认）或「错题卷篮」（bucket="mistake"）。支持查看、批量加入/移出、按题型归组或清空。',
    object({
      action: str('操作类型：get（查看）、add（加入题目）、remove（移出题目）、group（按题型自动分组排序）、clear（清空）'),
      bucket: str('篮子类型：bank（题库试题篮，默认）或 mistake（错题巩固卷篮）'),
      questionIds: array(str('题目 id'), 'add 或 remove 时传入的题目 id 列表'),
      score: { type: 'number', description: 'add 时可选的统一单题分值' },
    }, ['action']),
    { type: 'string' },
    args => {
      const bucket = args.bucket === 'mistake' ? 'mistake' : 'bank'
      switch (args.action) {
        case 'get': return JSON.stringify(store.cartGet(bucket))
        case 'add': return JSON.stringify(store.cartAdd({ bucket, questionIds: args.questionIds, score: args.score }))
        case 'remove': return JSON.stringify(store.cartRemove({ bucket, questionIds: args.questionIds }))
        case 'group': return JSON.stringify(store.cartReorder({ bucket, groupByType: true }))
        case 'clear': return JSON.stringify(store.cartClear(bucket))
        default: throw new NotebookError('action 须为 get、add、remove、group 或 clear。')
      }
    })

  register('qbank_create_paper',
    '将当前试题篮/错题卷篮（或指定的题目 id 列表）保存为一份正式试卷/错题巩固卷，支持后续在界面中直接导出 PDF。',
    object({
      title: str('试卷标题，例如：七年级上册有理数巩固卷'),
      subtitle: str('可选副标题，例如：第3周高频错题专项'),
      bucket: str('所属功能区：bank（题库试卷，默认）或 mistake（错题巩固卷）'),
      mode: str('试卷排版模式：blank（空白作答卷，默认）、review（含错因回顾卷）、teacher（教师讲评卷）'),
      studentId: str('可选：若为某学生专属巩固卷，填入学生 id'),
      questionIds: array(str('题目 id'), '可选：直接指定题目 id 列表；省略则自动使用对应篮子中的题目'),
      answerPosition: str('答案与解析位置：none（不附，默认）、end（附文末）、inline（逐题紧跟）'),
      clearCart: boolean('生成试卷后是否清空当前篮子，默认 false'),
    }, ['title']),
    { type: 'string' },
    args => {
      const paper = store.paperCreate({
        bucket: args.bucket || (args.mode === 'review' || args.studentId ? 'mistake' : 'bank'),
        title: args.title,
        subtitle: args.subtitle || '',
        mode: args.mode || 'blank',
        studentId: args.studentId || null,
        items: Array.isArray(args.questionIds) && args.questionIds.length ? args.questionIds : null,
        fromCart: !(Array.isArray(args.questionIds) && args.questionIds.length),
        clearCart: Boolean(args.clearCart),
        config: {
          ...(args.answerPosition ? { answerPosition: args.answerPosition } : {}),
        },
      })
      return JSON.stringify({
        id: paper.id,
        bucket: paper.bucket,
        title: paper.title,
        mode: paper.mode,
        totalCount: paper.totalCount,
        totalScore: paper.totalScore,
        byType: paper.byType,
        created: paper.created,
      })
    })
}

export function handlePaperAction(action, input, store) {
  switch (action) {
    case 'cart.get': return { handled: true, result: store.cartGet(input) }
    case 'cart.add': return { handled: true, result: store.cartAdd(input) }
    case 'cart.remove': return { handled: true, result: store.cartRemove(input) }
    case 'cart.update': return { handled: true, result: store.cartUpdate(input) }
    case 'cart.reorder': return { handled: true, result: store.cartReorder(input) }
    case 'cart.clear': return { handled: true, result: store.cartClear(input) }
    case 'paper.list': return { handled: true, result: store.paperList(input) }
    case 'paper.get': return { handled: true, result: store.paperGet(input.id) }
    case 'paper.create': return { handled: true, result: store.paperCreate(input) }
    case 'paper.update': return { handled: true, result: store.paperUpdate(input.id, input) }
    case 'paper.delete': store.paperDelete(input.id); return { handled: true, result: null }
    case 'paper.loadToCart': return { handled: true, result: store.paperLoadToCart(input.id, input) }
    default: return { handled: false }
  }
}

export function registerPaperStaticRoutes({ route, allowLocal, respond, store, getSharp, katexScript, printCss, extPapersJs, base }) {
  route('/print.css', (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' })
    res.end(printCss)
  })

  route('/ext-papers.js', (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' })
    res.end(extPapersJs)
  })

  async function servePaperDocument(req, res, standalone) {
    if (req.method !== 'GET' || !allowLocal(req)) return respond(res, 403, { error: '请在本机 DSH 中打开。' })
    try {
      const id = new URL(req.url, 'http://localhost').searchParams.get('id')
      if (!id) return respond(res, 400, { error: '缺少试卷编号。' })
      const paper = store.paperGet(id)
      const html = await renderPaperHtml(paper, {
        store,
        getSharp,
        standalone,
        baseUrl: base,
        katexScript: standalone ? katexScript.toString('utf8') : '',
        printCss: standalone ? printCss.toString('utf8') : '',
      })
      const headers = {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      }
      if (standalone) {
        const safeName = (paper.title || 'paper').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)
        headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(safeName + '.html')}`
      }
      res.writeHead(200, headers)
      res.end(html)
    } catch (error) {
      respond(res, error instanceof NotebookError ? 400 : 500, { error: error instanceof NotebookError ? error.message : '生成试卷失败。' })
    }
  }

  async function servePaperPdf(req, res) {
    if (req.method !== 'GET' || !allowLocal(req)) return respond(res, 403, { error: '请在本机 DSH 中打开。' })
    try {
      const id = new URL(req.url, 'http://localhost').searchParams.get('id')
      if (!id) return respond(res, 400, { error: '缺少试卷编号。' })
      const paper = store.paperGet(id)
      const html = await renderPaperHtml(paper, {
        store,
        getSharp,
        standalone: true,
        baseUrl: base,
        katexScript: katexScript.toString('utf8'),
        printCss: printCss.toString('utf8'),
      })
      const pdfBuf = await htmlToPdfBuffer(html)
      const safeName = (paper.title || 'paper').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(safeName + '.pdf')}`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(pdfBuf)
    } catch (error) {
      respond(res, error instanceof NotebookError ? 400 : 500, { error: error instanceof NotebookError ? error.message : '导出 PDF 失败，请改用离线 HTML 导出。' })
    }
  }

  route('/paper-print', (req, res) => servePaperDocument(req, res, false))
  route('/paper-export', (req, res) => servePaperDocument(req, res, true))
  route('/paper-pdf', (req, res) => servePaperPdf(req, res))
}
