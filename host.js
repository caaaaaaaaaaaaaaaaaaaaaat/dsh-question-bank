import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { NotebookError, openNotebook, sanitizeSvg } from './store.js'
import { handlePaperAction, registerPaperStaticRoutes, registerPaperTools } from './host/paper-routes.js'
import { buildDualTrackIntakePrompt, handleMistakeAction, registerMistakeStaticRoutes, registerMistakeTools } from './host/mistake-routes.js'

let sharpLoader
function getSharp() {
  if (sharpLoader !== undefined) return sharpLoader
  const candidates = [process.argv[1], import.meta.url].filter(Boolean)
  for (const base of candidates) {
    try {
      const req = createRequire(base)
      sharpLoader = req('sharp')
      return sharpLoader
    } catch {}
  }
  sharpLoader = null
  return null
}

function escapeXml(text) {
  return String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch]))
}

async function renderCropPreview(photoBuffer, imgW, imgH, crops) {
  const sharp = getSharp()
  if (!sharp || !imgW || !imgH || !crops.length) return null
  const panelW = 720
  const leftMargin = 58
  const topMargin = 44
  const rightMargin = 20
  const bottomMargin = 16
  const totalW = leftMargin + panelW + rightMargin
  const panels = []
  let totalH = 8

  for (const item of crops.slice(0, 8)) {
    const norm = toNormalizedBox(item.box, { pad: false })
    if (!Array.isArray(norm) || norm.length !== 4) continue
    const bx1 = Math.round(norm[0] * 1000)
    const by1 = Math.round(norm[1] * 1000)
    const bx2 = Math.round((norm[0] + norm[2]) * 1000)
    const by2 = Math.round((norm[1] + norm[3]) * 1000)
    // Generous local context window so even a blind 15% vertical drift on the first guess keeps the full figure visible in ONE preview call
    const ctxX1 = Math.max(0, Math.floor((bx1 - 120) / 10) * 10)
    const ctxX2 = Math.min(1000, Math.ceil((bx2 + 120) / 10) * 10)
    const ctxY1 = Math.max(0, Math.floor((by1 - 160) / 10) * 10)
    const ctxY2 = Math.min(1000, Math.ceil((by2 + 180) / 10) * 10)
    const exLeft = Math.max(0, Math.floor((ctxX1 / 1000) * imgW))
    const exTop = Math.max(0, Math.floor((ctxY1 / 1000) * imgH))
    const exW = Math.max(2, Math.min(imgW - exLeft, Math.ceil(((ctxX2 - ctxX1) / 1000) * imgW)))
    const exH = Math.max(2, Math.min(imgH - exTop, Math.ceil(((ctxY2 - ctxY1) / 1000) * imgH)))
    const panelH = Math.max(100, Math.min(620, Math.round(panelW * (exH / exW))))
    const cropImg = await sharp(photoBuffer)
      .extract({ left: exLeft, top: exTop, width: exW, height: exH })
      .resize(panelW, panelH, { fit: 'fill' })
      .png()
      .toBuffer()

    const mapX = g => leftMargin + ((g - ctxX1) / Math.max(1, ctxX2 - ctxX1)) * panelW
    const mapY = g => topMargin + ((g - ctxY1) / Math.max(1, ctxY2 - ctxY1)) * panelH
    const rx = mapX(bx1), ry = mapY(by1), rw = Math.max(2, mapX(bx2) - rx), rh = Math.max(2, mapY(by2) - ry)
    const svgParts = []
    const cardH = topMargin + panelH + bottomMargin
    svgParts.push(`<rect x="0" y="0" width="${totalW}" height="${cardH}" fill="#ffffff"/>`)
    svgParts.push(`<text x="${leftMargin}" y="16" font-family="sans-serif" font-size="13" font-weight="700" fill="#1e293b">${escapeXml(item.label)} · 当前红框 [${bx1}, ${by1}, ${bx2}, ${by2}]</text>`)
    // External top X ruler (major 50-unit labels + 25-unit minor guide lines)
    for (let gx = Math.ceil(ctxX1 / 25) * 25; gx <= ctxX2; gx += 25) {
      const px = mapX(gx).toFixed(1)
      const major = gx % 50 === 0
      svgParts.push(`<line x1="${px}" y1="${topMargin - (major ? 6 : 3)}" x2="${px}" y2="${topMargin}" stroke="#2563eb" stroke-width="${major ? 1.2 : 0.9}"/>`)
      svgParts.push(`<line x1="${px}" y1="${topMargin}" x2="${px}" y2="${topMargin + panelH}" stroke="#2563eb" stroke-opacity="${major ? 0.16 : 0.08}" stroke-width="1"/>`)
      if (major) svgParts.push(`<text x="${px}" y="${topMargin - 8}" font-family="sans-serif" font-size="11" font-weight="700" text-anchor="middle" fill="#1d4ed8">${gx}</text>`)
    }
    // External left Y ruler (always 20-unit crisp ticks & labels so vertical reading is within ±10 units)
    for (let gy = Math.ceil(ctxY1 / 20) * 20; gy <= ctxY2; gy += 20) {
      const py = mapY(gy).toFixed(1)
      const major = gy % 40 === 0
      svgParts.push(`<line x1="${leftMargin - (major ? 6 : 4)}" y1="${py}" x2="${leftMargin}" y2="${py}" stroke="#2563eb" stroke-width="${major ? 1.2 : 0.9}"/>`)
      svgParts.push(`<line x1="${leftMargin}" y1="${py}" x2="${leftMargin + panelW}" y2="${py}" stroke="#2563eb" stroke-opacity="${major ? 0.18 : 0.10}" stroke-width="1"/>`)
      svgParts.push(`<text x="${leftMargin - 8}" y="${(Number(py) + 3.5).toFixed(1)}" font-family="sans-serif" font-size="10.5" font-weight="${major ? 700 : 500}" text-anchor="end" fill="#1d4ed8">${gy}</text>`)
    }
    // Border around photo panel + crisp red box showing AI's proposed crop
    svgParts.push(`<rect x="${leftMargin}" y="${topMargin}" width="${panelW}" height="${panelH}" fill="none" stroke="#cbd5e1" stroke-width="1"/>`)
    svgParts.push(`<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="2.5"/>`)

    const overlaySvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${cardH}">${svgParts.join('')}</svg>`)
    const panelBuf = await sharp({
      create: { width: totalW, height: cardH, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
    })
      .composite([
        { input: overlaySvg, top: 0, left: 0 },
        { input: cropImg, top: topMargin, left: leftMargin },
        {
          input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${cardH}">
            ${svgParts.filter(s => s.includes('stroke-opacity') || s.includes('stroke="#dc2626"') || s.includes('stroke="#cbd5e1"')).join('')}
          </svg>`),
          top: 0, left: 0,
        },
      ])
      .png()
      .toBuffer()

    panels.push({ input: panelBuf, top: totalH, left: 0, height: cardH })
    totalH += cardH + 10
  }

  if (!panels.length) return null
  return await sharp({
    create: { width: totalW, height: totalH, channels: 3, background: { r: 248, g: 250, b: 252 } },
  })
    .composite(panels.map(({ input, top, left }) => ({ input, top, left })))
    .jpeg({ quality: 86 })
    .toBuffer()
}

async function renderSvgPreview(svgRaw) {
  const sharp = getSharp()
  if (!sharp) return null
  const cleanSvg = sanitizeSvg(svgRaw)
  return await sharp(Buffer.from(cleanSvg, 'utf8'), { density: 180 })
    .resize({ width: 560, height: 420, fit: 'inside', withoutEnlargement: false })
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .jpeg({ quality: 88 })
    .toBuffer()
}

export const name = 'question-bank'
export const inject = ['tools', 'attachments', 'webServer']
const base = '/dsh-question-bank'
const maxBackup = 64 * 1024 * 1024
const str = description => ({ type: 'string', description })
const int = description => ({ type: 'integer', description })
const boolean = description => ({ type: 'boolean', description })
const array = (items, description) => ({ type: 'array', items, description })
const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })
const rect = array({ type: 'number' }, '四个 0–1000 整数坐标：[左x1, 上y1, 右x2, 下y2]（整张图左上角为 0,0，右下角为 1000,1000；严禁按像素尺寸换算）。对于带图题，先用 qbank_preview_crop 核对红框并修正后再写入。')

export function toNormalizedBox(value, { pad = false } = {}) {
  if (!Array.isArray(value) || value.length !== 4 || value.some(n => !Number.isFinite(n))) return value
  let [a, b, c, d] = value
  let left, top, width, height
  if (Math.max(a, b, c, d) > 1.000001) {
    // 0–1000 corner format [x1, y1, x2, y2] (also guard if model gave [x, y, w, h] where c <= a or d <= b)
    const x1 = a / 1000
    const y1 = b / 1000
    const x2 = c > a ? c / 1000 : (a + c) / 1000
    const y2 = d > b ? d / 1000 : (b + d) / 1000
    left = x1
    top = y1
    width = x2 - x1
    height = y2 - y1
  } else {
    // Legacy 0–1 format [left, top, width, height]
    left = a
    top = b
    width = c
    height = d
  }
  if (width <= 0 || height <= 0) return value
  if (pad === 'tight') {
    const padX = 0.005
    const padY = 0
    const right = Math.min(1, left + width + padX)
    const bottom = Math.min(1, top + height + padY)
    left = Math.max(0, left - padX)
    top = Math.max(0, top - padY)
    width = Math.max(0.01, right - left)
    height = Math.max(0.01, bottom - top)
  } else if (pad) {
    const padX = Math.max(0.018, width * 0.05)
    const padY = Math.max(0.014, height * 0.08)
    const right = Math.min(1, left + width + padX)
    const bottom = Math.min(1, top + height + padY)
    left = Math.max(0, left - padX)
    top = Math.max(0, top - padY)
    width = Math.max(0.01, right - left)
    height = Math.max(0.01, bottom - top)
  } else {
    left = Math.max(0, Math.min(1, left))
    top = Math.max(0, Math.min(1, top))
    width = Math.min(1 - left, width)
    height = Math.min(1 - top, height)
  }
  const round = n => Math.round(n * 10000) / 10000
  return [round(left), round(top), round(width), round(height)]
}
const diagramInput = object({
  svg: str('标准矢量 SVG 代码（含 xmlns 和 viewBox、白底、清晰黑线与规范标注，严禁包含 script/foreignObject/外部链接），用于还原去除倾斜、笔迹与学生辅助线后的纯净原题图形。'),
  caption: str('简短图注，例如 重绘几何图、数轴示意图'),
  reason: str('重绘原因，例如 原图含手写辅助线、拍照倾斜或有批改涂鸦'),
}, ['svg'])
const questionInput = object({
  number: str('原题号，例如 3、5。未印题号的单题用 1。多张照片题号重复时用 页码-题号。'),
  chapter: str('该题所属章节编号（从 qbank_context 的 folders 中选择 depth=2 的 id）；无匹配章节时留空字符串 "" 存入未归类。'),
  title: str('简明中文短标题，概括本题核心考点或内容（建议填写）。'),
  type: str('例如 选择题、填空题、解答题。'),
  stem: str('忠实转录原始印刷题干和选项，忽略学生手写笔迹与批改。公式用 $…$ 或 $$…$$。看不清用【待核对】标出。'),
  image: int('题目所用图片，以所选用户消息里的图片顺序从 1 开始。单图默认 1。'),
  region: rect,
  figures: array(rect, '仅当题目本身含图形且原图干净清晰（不需要 SVG 重绘）时填写；务必先用 qbank_preview_crop 核对红框后再提交最终坐标。纯文字题或已用 diagrams 重绘矢量图的题请留空，不要重复填。'),
  diagrams: array(diagramInput, '仅当原题图形存在学生手绘辅助线、手写涂鸦或严重倾斜反光时，用标准 SVG 代码重绘纯净矢量原图（此时 figures 留空）。原图干净清晰时请省略 diagrams，只用 figures 精准裁图。'),
  tags: array(str('知识点'), '只在收录偏好开启或老师本次要求时填写。'),
  answer: str('参考答案，只在偏好开启或老师本次要求时填写。'),
  analysis: str('参考解析，只在偏好开启或老师本次要求时填写。'),
  review: str('只写实际疑点，例如 右下角条件模糊，或已重绘矢量图请核对。可确认时留空。'),
  origin: str('题目来源：拍照录入填 "intake"（默认）；由 AI 原创或变式生成的新题务必填 "ai_generated"。'),
  difficulty: str('AI 生成题相对难度：easy（降难基础）、same（同难变式）、hard（拔高拓展），普通录题留空。'),
  parentQuestionId: str('若是基于题库某道原题生成的变式题，填入该原题的 id。'),
}, ['number', 'stem'])
const savedShape = object({
  id: str('题目编号'), seq: int('章节内递增序号'), code: str('格式化编号如 #001'),
  chapter: str('章节编号，未归类时为空字符串'), chapterName: str('章节名或未归类'),
  number: str('原题号'), title: str('题目标题'), review: str('待核对事项'),
  duplicate: boolean('是否命中题库已有完全相同的题目并自动合并来源'),
}, ['id', 'chapter', 'chapterName', 'number', 'review'])

function directMessages(session) {
  const messages = []
  for (let seq = session.seq - 1; seq >= session.inheritedEventCount && messages.length < 12; seq--) {
    const event = session.eventAt(seq)
    if (event?.type !== 'user/message' || event.data.source?.kind !== 'user') continue
    const parts = Array.isArray(event.data.content) ? event.data.content : []
    const images = parts.filter(part => part.type === 'image' && part.attachment).map(part => part.attachment)
    messages.push({ seq, images })
  }
  return messages
}

function registerTools(ctx, store, previewedSessions, autoCartSessions) {
  const register = (toolName, description, parameters, schema, execute, present, customRender) => ctx.tools.register({
    name: toolName, description, parameters,
    execute,
    output: {
      schema,
      render: customRender ?? ((_args, value) => [{ type: 'text', text: JSON.stringify(value) }]),
      ...(present ? { presentationMeta: (_args, value) => ({ questions: value }) } : {}),
    },
  })

  register('qbank_context',
    '操作题库登记前先调用。返回现有教学目录（学科/教材/章节及 ID）、各章节题量、录题偏好及当前会话最近用户图片的消息序号。所有会话均可使用题库登记工具。',
    object({}), { type: 'string' }, (_args, exec) => {
      const overview = store.overview()
      const images = directMessages(exec.agent.session).filter(message => message.images.length).map(message => ({
        message: message.seq,
        images: message.images.map(({ name }, index) => ({
          index: index + 1,
          name: name ?? '',
          coordinateScale: 1000,
        })),
      }))
      return JSON.stringify({ ...overview, images })
    })

  register('qbank_preview_crop',
    '两步精准裁图工具（带图题在调用 qbank_save 前必调！）。传入你初步估计的 0–1000 坐标红框，工具会在放大后的局部原图上画出红框并在外部白边标出精确的 20 格全图 0–1000 坐标刻度返回给你目视核对。请把整张试卷中所有需要裁图的题目合并在一次调用中提交以节省 token。',
    object({
      message: int('图片所在的用户消息序号；省略时用最近的用户图片消息。'),
      image: int('图片序号，从 1 开始，单图默认 1。'),
      crops: array(object({
        label: str('题号或标识，例如 第3题、第6题'),
        box: rect,
      }, ['label', 'box']), '需要核对红框位置的附图列表（1–8 个）。'),
    }, ['crops']),
    object({
      summary: str('预览结果说明'),
      attachment: { type: 'object', additionalProperties: true },
    }, ['summary']),
    async (args, exec) => {
      const session = exec.agent.session
      const messages = directMessages(session)
      const latest = messages.find(m => m.images.length) ?? messages[0]
      const message = args.message === undefined ? latest : messages.find(c => c.seq === args.message)
      if (!message || !message.images.length) throw new NotebookError('当前会话中没有可预览裁剪的图片。')
      const idx = args.image ?? 1
      const ref = message.images[idx - 1]
      if (!ref) throw new NotebookError('找不到指定的图片序号。')
      if (!Array.isArray(args.crops) || !args.crops.length) throw new NotebookError('请至少传入一个待核对的红框区域。')
      const read = await ctx.attachments.readImage(ref, exec.signal)
      const previewBuf = await renderCropPreview(read.data, read.ref.width, read.ref.height, args.crops)
      if (!previewBuf) {
        return { summary: '当前环境不支持本地裁图预览，请直接提交合理的 0–1000 坐标。' }
      }
      const savedRef = await ctx.attachments.saveImage({
        mediaType: 'image/jpeg',
        data: previewBuf,
        name: 'crop-preview.jpg',
      })
      previewedSessions?.add(session.id)
      return {
        summary: '已生成局部放大红框预览图：红框代表你刚才给出的坐标，白色外框的蓝色刻度为原图 0–1000 真实全局坐标（左轴每 20 格、上轴每 25/50 格）。请直接对照外框蓝色刻度读出完整包住图形且不含上方题干和下方选项的精确 [左x1, 上y1, 右x2, 下y2]，紧贴图形外留出约 5–8 格白边即可，然后直接调用 qbank_save 保存（只要完整图形已出现在预览视野内，直接读刻度提交即可，无需再次预览；仅当图形主体超出当前预览窗口时才再调用 1 次）。',
        attachment: savedRef,
      }
    },
    false,
    (_args, value) => [
      { type: 'text', text: value.summary },
      ...(value.attachment ? [{ type: 'image', attachment: value.attachment }] : []),
    ])

  register('qbank_preview_svg',
    'SVG 重绘自检工具（手动重绘配图并写入 qbank_update_question 前必调！）。将你编写的 SVG 渲染为实际效果图返回给你，请与用户原图逐项比对顶点位置、虚实线、对角线、箭头与字母标注，确认与原图一致后再保存。',
    object({
      svg: str('待预览核对的完整 <svg>…</svg> 代码'),
    }, ['svg']),
    object({
      summary: str('预览结果说明'),
      attachment: { type: 'object', additionalProperties: true },
    }, ['summary']),
    async args => {
      const previewBuf = await renderSvgPreview(args.svg)
      if (!previewBuf) {
        return { summary: '当前环境不支持 SVG 渲染预览，请仔细检查坐标与虚实线后再保存。' }
      }
      const savedRef = await ctx.attachments.saveImage({
        mediaType: 'image/jpeg',
        data: previewBuf,
        name: 'svg-preview.jpg',
      })
      return {
        summary: '已渲染出你编写的 SVG 实际效果图（见附图）。请与原图逐项比对：1）各顶点字母（如 P/A/B/C/D）的相对方位与立体透视是否与原图一致；2）虚线（被遮挡棱/辅助线）与实线是否与原图完全吻合；3）是否漏画对角线、刻度、箭头或条件标注；4）文字是否重叠或裁切。若有出入请修正 SVG 后再调用 qbank_update_question（最多复核 1 次），完全吻合则直接保存。',
        attachment: savedRef,
      }
    },
    false,
    (_args, value) => [
      { type: 'text', text: value.summary },
      ...(value.attachment ? [{ type: 'image', attachment: value.attachment }] : []),
    ])

  register('qbank_manage_folders',
    '在题库登记中批量创建、添加或重命名教学目录（学科 → 教材 → 章节）。支持用户在任何会话里用口语描述来快速建目录。',
    object({
      paths: array(object({
        subject: str('学科名称，例如 初中数学'),
        book: str('教材名称，例如 浙教版·七年级上册'),
        chapter: str('章节名称，例如 第1章 有理数'),
      }, ['subject', 'book', 'chapter']), '一次批量创建多条完整「学科/教材/章节」路径（同名自动复用，不重复创建）。'),
      create: array(object({
        parent: str('父节点 id；创建顶层学科时省略或留空'),
        name: str('节点名称'),
      }, ['name']), '按父节点创建单个目录节点'),
      rename: array(object({
        id: str('要重命名的目录节点 id'),
        name: str('新名称'),
      }, ['id', 'name']), '重命名已有目录节点'),
      remove: array(str('要删除的目录节点 id（该目录下的题目会自动保留并移入未归类）'), '删除目录节点'),
    }),
    { type: 'string' },
    args => {
      const created = []
      const removed = []
      if (Array.isArray(args.paths)) {
        for (const p of args.paths.slice(0, 60)) {
          created.push(store.createPath(p))
        }
      }
      if (Array.isArray(args.create)) {
        for (const c of args.create.slice(0, 30)) {
          created.push(store.createFolder({ parent: c.parent || null, name: c.name }))
        }
      }
      if (Array.isArray(args.rename)) {
        for (const r of args.rename.slice(0, 30)) {
          store.renameFolder(r.id, r.name)
        }
      }
      if (Array.isArray(args.remove)) {
        for (const id of args.remove.slice(0, 20)) {
          removed.push({ id, ...store.deleteFolder(id) })
        }
      }
      return JSON.stringify({ created, removed, folders: store.overview().folders })
    })

  register('qbank_check_duplicates',
    '入库前或查重时调用。建议先通过 chapter / chapterLabel / tags 缩小范围，再传入题干 stem 筛查题库中是否已存在一模一样或高度相似的题目。',
    object({
      chapter: str('目标章节 id，缩小筛选范围（可选）'),
      uncategorized: boolean('是否仅在未归类题目中筛选'),
      chapterLabel: str('章节标签关键词，如 有理数、全等三角形（可选）'),
      tags: array(str('知识点'), '按知识点缩小筛选范围（可选）'),
      stem: str('待查重的题干正文'),
      q: str('额外关键词（可选）'),
    }),
    { type: 'string' },
    args => JSON.stringify(store.findDuplicates(args)))

  register('qbank_save',
    '在老师要求收录题目时调用。先调用 qbank_context 获取目录与图片，建议先用 qbank_check_duplicates 按章节和知识点缩小范围查重，再调用本工具。每道题自动在所属章节内生成递增编号；若存在完全相同的题目会自动合并来源不重复入库；纯文字题不要填 figures，带图题才填 figures；无匹配章节时 chapter 留空存入「未归类」。',
    object({
      chapter: str('qbank_context 返回的章节编号；留空字符串 "" 表示按各题自身 chapter 字段或存入未归类；省略时使用默认收录章。'),
      message: int('qbank_context 返回的用户图片消息序号；省略时用本次用户消息。引用上轮图须明确提供。'),
      allowDuplicate: boolean('仅在老师明确要求保留重复题时设为 true，默认 false 自动防重。'),
      questions: array(questionInput, '结构化题目。先按老师要求选择题号，再一次提交。'),
    }, ['questions']),
    array(savedShape, '实际保存的题目编号、章节内序号及防重状态。'),
    async (args, exec) => {
      const session = exec.agent.session
      const messages = directMessages(session)
      const latest = messages[0]
      const message = args.message === undefined ? latest : messages.find(candidate => candidate.seq === args.message)
      if (!latest || !message) throw new NotebookError('请从当前会话最近的用户消息选择图片。')
      if (!Array.isArray(args.questions) || args.questions.length < 1 || args.questions.length > 30) {
        throw new NotebookError('每次可收录 1–30 道题。')
      }
      const photos = new Map()
      const wasPreviewed = Boolean(previewedSessions?.has(session.id))
      const questions = []
      for (const question of args.questions) {
        exec.signal.throwIfAborted()
        let photo
        if (question.image !== undefined || message.images.length) {
          const index = question.image ?? (message.images.length === 1 ? 1 : undefined)
          if (!Number.isInteger(index) || index < 1 || !message.images[index - 1]) throw new NotebookError('请指定每题使用的有效图片序号。')
          if (!photos.has(index)) {
            const result = await ctx.attachments.readImage(message.images[index - 1], exec.signal)
            photos.set(index, { ...result.ref, data: result.data })
          }
          photo = photos.get(index)
        }
        const region = question.region ? toNormalizedBox(question.region, { pad: true }) : undefined
        const hasSvgDiagram = Array.isArray(question.diagrams) && question.diagrams.length > 0
        // Keep SVG redraw and raw crop mutually exclusive so clean crops aren't duplicated by SVGs and dirty SVGs aren't paired with messy crops
        const figures = !hasSvgDiagram && Array.isArray(question.figures) && question.figures.length
          ? question.figures.map(box => toNormalizedBox(box, { pad: wasPreviewed ? 'tight' : true }))
          : undefined
        questions.push({
          ...question,
          ...(region ? { region } : {}),
          ...(figures ? { figures } : { figures: [] }),
          photo,
          aiAnswer: Boolean(question.answer),
          aiAnalysis: Boolean(question.analysis),
        })
      }
      exec.signal.throwIfAborted()
      const overview = store.overview()
      const topChapter = args.chapter === undefined
        ? (overview.preferences.chapter ?? null)
        : (args.chapter === '' ? null : args.chapter)
      const saved = store.saveBatch({
        chapter: topChapter,
        request: `${session.id}/${latest.seq}`, session: session.id, message: String(message.seq),
        questions, allowDuplicate: Boolean(args.allowDuplicate),
      })
      if (autoCartSessions?.has(session.id) && saved.length) {
        const targetBucket = autoCartSessions.get(session.id) || 'bank'
        try { store.cartAdd({ bucket: targetBucket, questionIds: saved.map(q => q.id) }) } catch {}
      }
      const names = new Map(overview.folders.map(folder => [folder.id, folder.name]))
      return saved.map(question => ({
        id: question.id,
        seq: question.seq,
        code: question.code,
        chapter: question.chapter ?? '',
        chapterName: question.chapter ? (names.get(question.chapter) ?? '') : '未归类',
        number: question.number,
        title: question.title || question.stem || '',
        review: question.review ?? '',
        duplicate: Boolean(question.duplicate),
      }))
    }, true)

  register('qbank_search',
    '在本地题库登记检索题目列表；支持按章节、未归类、题型、知识点、编号或关键词查询。',
    object({
      chapter: str('章节编号'),
      uncategorized: boolean('仅查未归类题目'),
      q: str('编号（如 #001）、题干、章节或知识点关键词'),
      tag: str('精确的知识点名'),
      type: str('题型，如 选择题、解答题'),
      review: boolean('只查待核对题目'),
    }),
    { type: 'string' },
    args => JSON.stringify(store.search({ ...args, limit: 30 })))

  register('qbank_get_question',
    '按题目 id 读取完整题目详情（含题干、答案、解析、知识点、编号和归属章节）。',
    object({ id: str('题目 id') }, ['id']),
    { type: 'string' },
    args => JSON.stringify(store.question(args.id)))

  register('qbank_update_question',
    '修改题库登记中已有题目的章节归属、标题、题型、知识点、题干、答案、解析、重绘矢量图或核对状态。常用于将未归类题目批量归类、完善解析或通过 SVG 代码重绘干净原图。',
    object({
      id: str('题目 id'),
      chapter: str('目标章节 id；传空字符串 "" 表示设为未归类；省略则保持不变'),
      title: str('短标题'),
      type: str('题型'),
      stem: str('题干'),
      tags: array(str('知识点'), '知识点列表'),
      answer: str('答案'),
      analysis: str('解析'),
      diagrams: array(diagramInput, 'AI 代码重绘的纯净矢量 SVG 配图列表（用于替代含辅助线/笔迹/倾斜的原图）。'),
      review: str('待核对事项，传 "" 表示标记为已核对'),
    }, ['id']),
    { type: 'string' },
    args => {
      const { id, ...patch } = args
      if (patch.chapter === '') patch.chapter = null
      store.update(id, patch)
      return JSON.stringify(store.question(id))
    })

  registerPaperTools({ register, store, str, int, boolean, array, object })
  registerMistakeTools({ register, store, ctx, directMessages, toNormalizedBox, str, int, boolean, array, object, rect })
}

function respond(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  res.end(JSON.stringify(value))
}

function allowLocal(req) {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return false
  const host = req.headers.host?.toLowerCase() ?? ''
  if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host)) return false
  const origin = req.headers.origin
  if (origin && origin !== `http://${host}` && origin !== `https://${host}`) return false
  return !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'
}

async function readJson(req, max) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) throw new NotebookError('请求须使用 JSON。')
  if (Number(req.headers['content-length']) > max) throw new NotebookError('文件超过大小上限。')
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > max) throw new NotebookError('文件超过大小上限。')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new NotebookError('无法读取 JSON 文件。')
  }
}

function registerRoutes(ctx, store, directory, autoCartSessions) {
  let workspacePending
  const submitted = new Set()

  async function listAvailableModels(preferences) {
    const llm = ctx.get('llm')
    const defaultSvc = ctx.get('agentDefaultModel')
    let globalDefault = null
    try {
      const cur = defaultSvc?.currentSelection?.()
      if (cur?.provider && cur?.model) globalDefault = { provider: cur.provider, model: cur.model }
    } catch {}

    const providers = llm?.listProviders?.() ?? []
    const models = []
    for (const provider of providers) {
      try {
        const list = await llm.listModels(provider.id)
        for (const m of list) {
          const mods = Array.isArray(m.inputModalities) ? m.inputModalities : null
          models.push({
            provider: m.provider,
            providerName: provider.name || provider.id,
            id: m.id,
            name: m.name || m.id,
            description: m.description || '',
            inputModalities: mods,
            supportsImage: mods ? mods.includes('image') : null,
          })
        }
      } catch {}
    }

    const pluginSelected = preferences?.modelProvider && preferences?.modelId
      ? { provider: preferences.modelProvider, model: preferences.modelId }
      : null
    const target = pluginSelected ?? globalDefault
    let effective = null
    if (target) {
      const matched = models.find(m => m.provider === target.provider && m.id === target.model)
      if (matched) {
        effective = { ...matched, source: pluginSelected ? 'plugin' : 'global' }
      } else {
        let supportsImage = null
        let name = target.model
        let mods = null
        try {
          const info = await llm?.resolveModelInfo?.(target.provider, target.model)
          if (info) {
            name = info.name || target.model
            if (Array.isArray(info.inputModalities)) {
              mods = info.inputModalities
              supportsImage = mods.includes('image')
            }
          }
        } catch {}
        const prov = providers.find(p => p.id === target.provider)
        effective = {
          provider: target.provider,
          providerName: prov?.name || target.provider,
          id: target.model,
          name,
          inputModalities: mods,
          supportsImage,
          source: pluginSelected ? 'plugin' : 'global',
        }
      }
    }
    return { models, globalDefault, selected: pluginSelected, effective }
  }

  async function applySessionModel(agent, preferences) {
    const info = await listAvailableModels(preferences)
    if (info.selected && agent?.model?.select) {
      const llm = ctx.get('llm')
      try {
        await llm?.resolveCallConfig?.({ provider: info.selected.provider, model: info.selected.model })
        agent.model.select({ provider: info.selected.provider, model: info.selected.model })
      } catch (err) {
        throw new NotebookError('无法切换到所选模型「' + info.selected.model + '」，请在「设置」重新选择可用模型。' + (err?.message ? '（' + err.message + '）' : ''))
      }
    }
    return info.effective
  }

  const visionErrorPattern = /不支持.{0,12}(图片|图像|视觉|识图)|无法(查看|读取|识别|看到|解析|处理|接收).{0,12}(图片|图像)|看不到.{0,8}(图片|图像)|不能.{0,8}(看图|识图|识别图片)|缺少.{0,8}(视觉|图片)能力|未开启.{0,8}图片|image[_\s-]?url|does not support.{0,20}image|not support.{0,20}(image|vision|multimodal)|cannot (see|view|read|process|inspect).{0,16}image|unsupported.{0,16}(image|media|modality)|invalid.{0,16}image/i

  function inspectSessionOutcome(sessionId, { maxText = 400 } = {}) {
    const session = submitted.has(sessionId) && ctx.get('sessions')?.get(sessionId)
    if (!session) return { ended: !submitted.has(sessionId), visionError: false, sessionError: '', assistantText: '' }
    let ended = false
    let sessionError = ''
    let assistantText = ''
    for (let i = session.seq - 1; i >= 0; i--) {
      const event = session.eventAt(i)
      if (!event) continue
      if (event.type === 'turn/end') {
        ended = true
        const failMsg = event.data?.error?.message || event.data?.failure?.message || event.data?.reason?.failure?.message || (typeof event.data?.error === 'string' ? event.data.error : '')
        if (failMsg && !sessionError) sessionError = String(failMsg)
      } else if (event.type === 'turn/start') {
        break
      } else if (!assistantText && (event.type === 'assistant/message' || event.type === 'model/message' || event.data?.role === 'assistant')) {
        const parts = Array.isArray(event.data?.content) ? event.data.content : []
        const textOut = parts.filter(p => p?.type === 'text' && p.text).map(p => p.text).join('\n').trim()
        if (textOut) assistantText = textOut
      } else if (!sessionError && (event.type === 'error' || event.type === 'turn/error' || event.data?.failure?.message)) {
        const msg = event.data?.failure?.message || event.data?.message || event.data?.error
        if (typeof msg === 'string' && msg) sessionError = msg
      }
    }
    const combined = [sessionError, assistantText].filter(Boolean).join('\n')
    const visionError = Boolean(ended && combined && visionErrorPattern.test(combined))
    return {
      ended,
      visionError,
      sessionError: sessionError.slice(0, 400),
      assistantText: assistantText.slice(0, maxText),
    }
  }

  async function ensureWorkspace() {
    const registry = ctx.get('workspaceRegistry')
    const path = join(directory, 'workspace')
    mkdirSync(path, { recursive: true })
    let workspace = registry.list().find(item => item.path === path)
    if (!workspace) {
      workspacePending ??= registry.create(path, '题库登记 · 录题').finally(() => { workspacePending = undefined })
      workspace = await workspacePending
    }
    return workspace
  }

  function isSessionEnded(sessionId) {
    const session = submitted.has(sessionId) && ctx.get('sessions')?.get(sessionId)
    if (!session) return !submitted.has(sessionId)
    for (let i = session.seq - 1; i >= 0; i--) {
      const event = session.eventAt(i)
      if (event.type === 'turn/end') return true
      if (event.type === 'turn/start') return false
    }
    return false
  }

  async function startIntake(input) {
    const { folders, preferences } = store.overview()
    const scopeMode = input.scopeMode === 'manual' ? 'manual' : (input.scopeMode === 'auto' ? 'auto' : (preferences.autoChapter ? 'auto' : 'manual'))
    let chapter = null
    if (scopeMode === 'manual') {
      chapter = folders.find(node => node.depth === 2 && node.id === input.chapter)
      if (!chapter) throw new NotebookError('请选择收录章节，或切换为「AI 自动判断」。')
    }
    const photo = input.photo
    if (!photo || typeof photo.data !== 'string' || !['image/jpeg','image/png','image/webp','image/gif'].includes(photo.mediaType)) throw new NotebookError('请选择作业照片。')
    const numbers = String(input.numbers ?? '').trim()
    if (numbers && !/^\d+(?:[、,，\s]+\d+)*$/.test(numbers)) throw new NotebookError('请用逗号分隔题号，例如 3，5。')
    const note = String(input.note ?? '').trim().slice(0, 1000)
    let linkedStudent = null
    if (input.studentId) {
      const ov = store.studentOverview()
      linkedStudent = ov.students.find(s => s.id === input.studentId) || null
      if (!linkedStudent) throw new NotebookError('所选学生档案不存在，请刷新后重试。')
    }
    const examLabel = String(input.examLabel ?? '').trim().slice(0, 120)
    const onlyWrong = input.onlyWrong !== false
    const controller = ctx.get('sessionController')
    const workspace = await ensureWorkspace()
    const { sessionId } = await controller.create({ workspaceId: workspace.id, agentPreset: 'question-bank-intake' })
    const { agent } = await controller.resolveAgent(sessionId)
    await applySessionModel(agent, preferences)
    const allowedTools = ['qbank_context', 'qbank_check_duplicates', 'qbank_preview_crop', 'qbank_save']
    if (linkedStudent) allowedTools.push('qbank_record_mistakes')
    agent.ctx.tools.restrict({ allow: allowedTools })
    submitted.add(sessionId)
    const title = (linkedStudent ? linkedStudent.name + ' 错题 · ' : '') + (chapter ? chapter.name : 'AI 自动归类') + ' · ' + (numbers ? '第 ' + numbers + ' 题' : '智能录题')
    await controller.rename({ sessionId, title })
    const chapterInstruction = chapter
      ? '目标章节已手动指定为「' + chapter.name + '」，调用 qbank_save 时请传入 chapter="' + chapter.id + '"。'
      : '章节归属由你自动判断：先用 qbank_context 查看现有目录（depth=2 为章节）。若题目明确属于某个现有章节，在对应题目的 chapter 字段填入该章节 id；若现有目录为空或没有对应章节，请务必将顶层和该题的 chapter 均设为 ""（空字符串，存入「未归类」），不要强行归入无关章节。'
    const redrawEnabled = input.redrawDirtyDiagrams !== undefined ? Boolean(input.redrawDirtyDiagrams) : Boolean(preferences.redrawDirtyDiagrams)
    const cropEnabled = input.figures === true
    const cropGuide = cropEnabled
      ? '两步精准裁图（重要）：对包含原题图形且需要裁图的题目，先将所有待裁图形合并调用一次 qbank_preview_crop（传入 0–1000 初步估算坐标 [左x1, 上y1, 右x2, 下y2]，严禁按像素换算），目视检查返回图中的红框与外框 20 格蓝色刻度，直接读出精确坐标（完整包住方框、箭头、回环线和顶点字母，不框进上方题干或下方选项）后写入 qbank_save 的 figures；只要完整图形已在预览图内，看 1 次预览即可直接保存，无需重复预览。纯文字题不要调用 qbank_preview_crop，也不要填 figures。'
      : '本次无需框选附图，所有题目的 figures 均留空。'
    const diagramInstruction = redrawEnabled
      ? '配图二选一原则（严格审慎）：只要原题图形本身清晰可读（哪怕略有灰底或轻微倾斜），一律【只用 figures 原图精裁】，绝不要擅自生成 diagrams SVG；尤其禁止对立体几何（四棱锥/棱柱等）或复杂图形盲画 SVG。仅当简单平面几何/数轴/流程图被学生红笔涂鸦或手绘辅助线严重遮挡无法直接裁切时，才在 diagrams 中生成干净的白底黑线 SVG（此时 figures 留空）。纯文字题两者均留空。'
      : '本次不进行矢量重绘：请勿填写 diagrams 字段，带图题仅使用 figures 原图精裁；纯文字题 figures 与 diagrams 均留空。'
    const prompt = [
      '请收录所附作业照片。',
      chapterInstruction,
      numbers ? '仅收录原卷第 ' + numbers + ' 题。' : '收录图片中的全部题目。',
      ...[['tags','推荐知识点'],['answer','生成答案'],['analysis','生成解析'],['figures','框选附图']].map(([key,label]) => label + '：' + (input[key] === true ? '是' : '否')),
      ...(note ? ['补充说明：' + note] : []),
      ...(linkedStudent ? [buildDualTrackIntakePrompt({ student: linkedStudent, examLabel, onlyWrong })] : []),
      cropGuide,
      '抗干扰要求：照片可能存在倾斜、阴影、学生手写作答、红笔批改或边缘注释。母题题干请忽略所有学生手写痕迹，只忠实还原原始印刷题干与选项；若笔迹遮挡导致个别符号无法确认，用【待核对】标出并在 review 中说明。',
      diagramInstruction,
      linkedStudent
        ? '执行步骤：1）先调用 qbank_context 查看现有目录与图片；2）调用 qbank_check_duplicates 按目标章节/章节标签/知识点查重；3）若存在需要原图裁切的带图题，合并调用一次 qbank_preview_crop 核对并修正红框坐标；4）调用 qbank_save 提交结构化母题；5）立即调用 qbank_record_mistakes 将返回的题目 id 连同错因类型、错因诊断和学生手写区域登记到该学生错题本。'
        : '执行步骤：1）先调用 qbank_context 查看现有目录与图片；2）调用 qbank_check_duplicates 按目标章节/章节标签/知识点查重；3）若存在需要原图裁切的带图题，合并调用一次 qbank_preview_crop 核对并修正红框坐标；4）调用 qbank_save 提交结构化题目。',
      '每题务必填写简明中文标题 title 和题型 type，公式用 LaTeX。最后简短汇报保存的编号、是否命中重复题、配图方式' + (linkedStudent ? '以及学生错因分析结果。' : '（原图精裁 / SVG 重绘）。'),
    ].join('\n')
    try {
      await controller.prompt({ sessionId, mode: 'queue', requestId: randomUUID(), content: [
        { type: 'text', text: prompt }, { type: 'image', mediaType: photo.mediaType, data: photo.data },
      ] }, new AbortController().signal)
    } catch (error) {
      const msg = error?.message ?? ''
      if (visionErrorPattern.test(msg)) {
        throw new NotebookError('当前模型返回不支持图片识别，请切换为支持识图的模型后重试。（' + msg + '）')
      }
      throw new NotebookError('未能发送图片，请检查当前模型是否支持图片输入或连接正常。' + msg)
    }
    return { sessionId, title }
  }

  async function startFolderBuilder(input) {
    const instruction = String(input.instruction ?? '').trim()
    if (!instruction || instruction.length > 1200) throw new NotebookError('请用简短的口语描述想创建的学科、教材或章节。')
    const controller = ctx.get('sessionController')
    const workspace = await ensureWorkspace()
    const { sessionId } = await controller.create({ workspaceId: workspace.id, agentPreset: 'question-bank-intake' })
    const { agent } = await controller.resolveAgent(sessionId)
    await applySessionModel(agent, store.overview().preferences)
    agent.ctx.tools.restrict({ allow: ['qbank_context', 'qbank_manage_folders'] })
    submitted.add(sessionId)
    const title = 'AI 建目录 · ' + instruction.slice(0, 18)
    await controller.rename({ sessionId, title })
    const prompt = [
      '请根据老师的口语描述，使用 qbank_context 查看已有目录，再调用 qbank_manage_folders（优先用 paths 批量创建）建立清晰规范的三级教学目录（学科 → 教材 → 章节）。',
      '如果老师只提了教材版本和年级（例如「浙教版七年级上册数学」），请结合对应国内主流教材的标准章节目录补全各章；如果老师明确列出了章节，则严格按老师要求创建。',
      '老师描述：' + instruction,
    ].join('\n')
    try {
      await controller.prompt({ sessionId, mode: 'queue', requestId: randomUUID(), content: [{ type: 'text', text: prompt }] }, new AbortController().signal)
    } catch (error) {
      throw new NotebookError('发起 AI 建目录失败：' + (error.message ?? ''))
    }
    return { sessionId, title }
  }

  async function startDiagramRedraw(input) {
    const question = store.question(input.id)
    const source = question.sources.find(s => s.image)
    if (!source) throw new NotebookError('这道题没有关联的来源原图，无法对照重绘。')
    const photo = store.image(source.image)
    if (!photo) throw new NotebookError('找不到来源原图数据。')
    const instruction = String(input.instruction ?? '').trim().slice(0, 600)
    const controller = ctx.get('sessionController')
    const workspace = await ensureWorkspace()
    const { sessionId } = await controller.create({ workspaceId: workspace.id, agentPreset: 'question-bank-intake' })
    const { agent } = await controller.resolveAgent(sessionId)
    await applySessionModel(agent, store.overview().preferences)
    agent.ctx.tools.restrict({ allow: ['qbank_get_question', 'qbank_preview_svg', 'qbank_update_question'] })
    submitted.add(sessionId)
    const title = 'AI 重绘配图 · ' + (question.code || '') + ' ' + (question.title || '题目').slice(0, 14)
    await controller.rename({ sessionId, title })
    const prompt = [
      '请仔细对照所附原图以及下方题干，用标准矢量 SVG 代码为题目 id="' + question.id + '" 重绘一张忠实还原原图布局与几何关系的纯净配图，先调用 qbank_preview_svg 渲染自检，确认与原图完全吻合后再调用 qbank_update_question 写入 diagrams 字段。',
      '题干内容：\n' + question.stem,
      ...(instruction ? ['老师特别要求：' + instruction] : []),
      '重绘与自检规范：1）严格忠实还原原图的视角、各顶点相对位置（上下左右先后关系）、所有实线与虚线（被遮挡棱/底面对角线不可遗漏或画错）、刻度与箭头；2）自动去除学生手写笔迹、红笔批改和学生自画辅助线，只保留原题印刷图形；3）SVG 须含 xmlns="http://www.w3.org/2000/svg" 与合理 viewBox、纯白背景、清晰黑线（stroke="#18202c"）与清晰字母标注；4）必须先调用 qbank_preview_svg 查看你画出来的实际效果，与原图逐项比对修正后再调用 qbank_update_question 保存（保留原有字段不变，只更新 diagrams）。',
    ].join('\n')
    try {
      await controller.prompt({ sessionId, mode: 'queue', requestId: randomUUID(), content: [
        { type: 'text', text: prompt },
        { type: 'image', mediaType: photo.mediaType, data: Buffer.from(photo.data).toString('base64') },
      ] }, new AbortController().signal)
    } catch (error) {
      throw new NotebookError('发起 AI 重绘配图失败：' + (error.message ?? ''))
    }
    return { sessionId, title }
  }

  async function startQuestionGenerator(input) {
    const count = Math.min(8, Math.max(1, Number(input.count) || 2))
    const difficulty = ['easy', 'same', 'hard'].includes(input.difficulty) ? input.difficulty : 'same'
    const diffLabels = {
      easy: '降低难度（基础巩固，拆解步骤、减小计算量、条件更直接）',
      same: '保持相近难度（同考点举一反三、更换数据与情境，避免死记答案）',
      hard: '增大难度（拔高拓展，增加综合条件、易错陷阱或分类讨论）',
    }
    const qType = String(input.type ?? '').trim().slice(0, 40)
    const extraTags = Array.isArray(input.tags)
      ? input.tags.map(t => String(t).trim()).filter(Boolean).slice(0, 12)
      : String(input.tags ?? '').split(/[，、,]/).map(t => t.trim()).filter(Boolean).slice(0, 12)
    const instruction = String(input.instruction ?? '').trim().slice(0, 1000)
    const includeAnswer = input.answer !== false
    const includeAnalysis = input.analysis !== false
    const includeDiagram = Boolean(input.diagram)
    const addToCart = Boolean(input.addToCart)

    let parentQ = null
    if (input.parentQuestionId) {
      parentQ = store.question(input.parentQuestionId)
    }
    const targetChapterId = input.chapter !== undefined
      ? (input.chapter || null)
      : (parentQ?.chapter ?? null)
    const folders = store.overview().folders
    const targetChapterNode = targetChapterId ? folders.find(f => f.id === targetChapterId && f.depth === 2) : null
    if (!parentQ && !targetChapterNode && !extraTags.length && !qType && !instruction) {
      throw new NotebookError('请至少选择参考原题、目标章节、题型、知识点或填写出题要求。')
    }

    const controller = ctx.get('sessionController')
    const workspace = await ensureWorkspace()
    const { sessionId } = await controller.create({ workspaceId: workspace.id, agentPreset: 'question-bank-intake' })
    const { agent } = await controller.resolveAgent(sessionId)
    await applySessionModel(agent, store.overview().preferences)
    agent.ctx.tools.restrict({ allow: ['qbank_context', 'qbank_preview_svg', 'qbank_save'] })
    submitted.add(sessionId)
    if (addToCart) autoCartSessions?.set(sessionId, input.cartBucket === 'mistake' ? 'mistake' : 'bank')

    const title = parentQ
      ? 'AI 变式出题 · ' + (parentQ.code || '') + ' ' + (parentQ.title || '变式').slice(0, 12)
      : 'AI 智能出题 · ' + (qType || extraTags[0] || targetChapterNode?.name || '新题').slice(0, 14)
    await controller.rename({ sessionId, title })

    const chapterLine = targetChapterNode
      ? `归属章节：填入 chapter="${targetChapterNode.id}"（${targetChapterNode.name}）。`
      : '归属章节：先调用 qbank_context 查看目录，若能精准匹配现有章节则填入对应 id，否则 chapter 设为 "" 存入未归类。'

    const prompt = [
      `请你作为资深命题教师，原创生成 ${count} 道高质量练习题并直接调用 qbank_save 入库。`,
      parentQ
        ? `【参考母题（请据此举一反三出变式题，不要原样照抄）】\n原题型：${parentQ.type || '未指定'}\n原知识点：${(parentQ.tags || []).join('、') || '无'}\n原题干：\n${parentQ.stem}`
        : '【按指定要求自由命题】',
      chapterLine,
      qType ? `目标题型：${qType}（每题 type 字段务必填写此题型）。` : (parentQ?.type ? `目标题型：保持与母题一致（${parentQ.type}）。` : '目标题型：根据内容选择合适题型（选择题/填空题/解答题等）。'),
      `难度调控：${diffLabels[difficulty]}。`,
      extraTags.length ? `结合/覆盖知识点：${extraTags.join('、')}（请有机融入题目条件，并写入每题的 tags 字段）。` : '',
      instruction ? `老师补充要求：${instruction}` : '',
      `参考答案：${includeAnswer ? '必须生成准确完整的参考答案填入 answer，并自行验算确保无误' : '留空'}。`,
      `解题解析：${includeAnalysis ? '必须生成清晰的步骤解析填入 analysis' : '留空'}。`,
      includeDiagram
        ? '配图要求：若题目适合配几何图/数轴/函数图，可用标准白底黑线 SVG 写入 diagrams 字段（写入前调用 qbank_preview_svg 检查效果）；不需要配图时留空。'
        : '配图要求：尽量命制纯文字/公式清晰表达的题目，diagrams 与 figures 均留空。',
      '【重要元数据要求】调用 qbank_save 时，每道生成的题目必须设置：',
      `- origin: "ai_generated"`,
      `- difficulty: "${difficulty}"`,
      ...(parentQ ? [`- parentQuestionId: "${parentQ.id}"`] : []),
      '- number 依次填 "AI-1"、"AI-2"…；公式使用标准 LaTeX（$...$ 或 $$...$$）；allowDuplicate 设为 false。',
      '生成并调用 qbank_save 后，简短汇报生成的题目编号与考点设计思路。',
    ].filter(Boolean).join('\n')

    try {
      await controller.prompt({ sessionId, mode: 'queue', requestId: randomUUID(), content: [{ type: 'text', text: prompt }] }, new AbortController().signal)
    } catch (error) {
      throw new NotebookError('发起 AI 出题失败：' + (error.message ?? ''))
    }
    return { sessionId, title }
  }

  const route = (path, handler) => ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: base + path, handler }), name + path)
  const safeRead = rel => { try { return readFileSync(new URL(rel, import.meta.url)) } catch { return Buffer.from('') } }
  const style = readFileSync(new URL('./client/notebook.css', import.meta.url))
  const katex = readFileSync(new URL('./client/vendor/katex.min.js', import.meta.url))
  const printCss = safeRead('./client/print.css')
  const extPapersJs = safeRead('./client/ext-papers.js')
  const extMistakesJs = safeRead('./client/ext-mistakes.js')
  route('/notebook.css', (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' })
    res.end(style)
  })
  route('/katex.js', (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' })
    res.end(katex)
  })
  registerPaperStaticRoutes({ route, allowLocal, respond, store, getSharp, katexScript: katex, printCss, extPapersJs, base })
  registerMistakeStaticRoutes({ route, extMistakesJs })
  route('/image', (req, res) => {
    if (req.method !== 'GET' || !allowLocal(req)) return respond(res, 403, { error: '请在本机 DSH 中打开。' })
    const id = new URL(req.url, 'http://localhost').searchParams.get('id')
    const image = id && /^[a-f0-9]{64}$/.test(id) && store.image(id)
    if (!image) return respond(res, 404, { error: '找不到图片。' })
    res.writeHead(200, { 'Content-Type': image.mediaType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' })
    res.end(image.data)
  })
  route('/data', async (req, res) => {
    if (req.method !== 'POST' || !allowLocal(req) || req.headers['x-dsh-qbank'] !== '1') {
      return respond(res, 403, { error: '请在本机 DSH 中打开。' })
    }
    try {
      const action = new URL(req.url, 'http://localhost').searchParams.get('action')
      const input = await readJson(req, action === 'restore' ? maxBackup : 20 * 1024 * 1024)
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new NotebookError('请求内容无效。')
      let result
      switch (action) {
        case 'overview': result = store.overview(); break
        case 'models': result = await listAvailableModels(store.overview().preferences); break
        case 'intake': result = await startIntake(input); break
        case 'intakeStatus': {
          const rows = store.intakeResults(input.sessionId)
          const outcome = inspectSessionOutcome(input.sessionId)
          result = { rows, ...outcome }
          break
        }
        case 'aiFolders': result = await startFolderBuilder(input); break
        case 'aiFoldersStatus': {
          result = { ended: isSessionEnded(input.sessionId), overview: store.overview() }
          break
        }
        case 'aiRedrawDiagram': result = await startDiagramRedraw(input); break
        case 'aiRedrawStatus': {
          const outcome = inspectSessionOutcome(input.sessionId)
          result = { ...outcome, question: input.id ? store.question(input.id) : null }
          break
        }
        case 'aiGenerate': result = await startQuestionGenerator(input); break
        case 'aiGenerateStatus': {
          const rows = store.intakeResults(input.sessionId)
          const outcome = inspectSessionOutcome(input.sessionId)
          result = { rows, ...outcome }
          break
        }
        case 'list': {
          const scope = {
            chapter: input.chapter ?? null,
            uncategorized: Boolean(input.uncategorized),
            book: input.book ?? null,
            subject: input.subject ?? null,
          }
          result = { questions: store.search({ ...input, limit: 41 }), tags: store.tags(scope), types: store.types(scope) }
          break
        }
        case 'duplicates': {
          result = store.listDuplicateGroups({
            chapter: input.chapter ?? null,
            uncategorized: Boolean(input.uncategorized),
            book: input.book ?? null,
            subject: input.subject ?? null,
          })
          break
        }
        case 'question': result = store.question(input.id); break
        case 'delete': store.deleteQuestion(input.id); break
        case 'createFolder': result = store.createFolder(input); break
        case 'createPath': result = store.createPath(input); break
        case 'renameFolder': store.renameFolder(input.id, input.name); break
        case 'deleteFolder': result = store.deleteFolder(input.id); break
        case 'clearAll': {
          if (input.confirm !== true) throw new NotebookError('请二次确认清空题库。')
          const previous = store.backup()
          if (previous.folders.length || previous.questions.length) {
            const backups = join(directory, 'backups')
            mkdirSync(backups, { recursive: true })
            writeFileSync(join(backups, `before-clear-${randomUUID()}.json`), JSON.stringify(previous), { flag: 'wx' })
          }
          store.clearAll()
          result = store.overview()
          break
        }
        case 'preferences': result = store.preferences(input); break
        case 'update': store.update(input.id, input.patch, input.revision); break
        case 'addSource': {
          let photo
          if (input.photo) {
            try {
              const ref = await ctx.attachments.saveImage({
                mediaType: input.photo.mediaType, data: Buffer.from(input.photo.data, 'base64'), name: input.photo.name,
              })
              const stored = await ctx.attachments.readImage(ref)
              photo = { ...stored.ref, data: stored.data }
            } catch {
              throw new NotebookError('无法读取这张照片，请选择可打开的 JPEG、PNG、WebP 或 GIF。')
            }
          }
          store.addSource(input.id, { note: input.note, photo })
          break
        }
        case 'backup': result = store.backup(); break
        case 'restore': {
          if (input.confirm !== true) throw new NotebookError('请确认恢复题库。')
          const previous = store.backup()
          if (previous.folders.length || previous.questions.length) {
            const backups = join(directory, 'backups')
            mkdirSync(backups, { recursive: true })
            writeFileSync(join(backups, `before-restore-${randomUUID()}.json`), JSON.stringify(previous), { flag: 'wx' })
          }
          store.restore(input.snapshot)
          result = store.overview()
          break
        }
        default: {
          const paperRes = handlePaperAction(action, input, store)
          if (paperRes.handled) { result = paperRes.result; break }
          const mistakeRes = await handleMistakeAction(action, input, { store, ctx, ensureWorkspace, applySessionModel, submitted, isSessionEnded, inspectSessionOutcome })
          if (mistakeRes.handled) { result = mistakeRes.result; break }
          return respond(res, 404, { error: '找不到题库操作。' })
        }
      }
      respond(res, 200, { data: result ?? null })
    } catch (error) {
      if (!(error instanceof NotebookError)) ctx.logger('question-bank').warn(error)
      respond(res, error instanceof NotebookError ? 400 : 500, { error: error instanceof NotebookError ? error.message : '题库操作未完成，请稍后重试或检查备份。' })
    }
  })
}

export function apply(ctx) {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const directory = join(home, 'plugins-data', name)
  const store = openNotebook(join(directory, 'question-bank.sqlite'))
  const previewedSessions = new Set()
  const autoCartSessions = new Map()
  ctx.on('dispose', () => { previewedSessions.clear(); autoCartSessions.clear(); store.close() })
  registerTools(ctx, store, previewedSessions, autoCartSessions)
  registerRoutes(ctx, store, directory, autoCartSessions)
}
