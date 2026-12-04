import { createHash } from 'node:crypto'

export class NotebookError extends Error {}

export const photoTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])

export const digest = data => createHash('sha256').update(data).digest('hex')

export function sanitizeSvg(raw) {
  if (typeof raw !== 'string') throw new NotebookError('矢量图须为 SVG 代码。')
  const trimmed = raw.trim()
  if (trimmed.length < 20 || trimmed.length > 65536) throw new NotebookError('矢量图 SVG 长度无效（需在 20–65536 字符内）。')
  const match = trimmed.match(/<svg[\s\S]*<\/svg>/i)
  if (!match) throw new NotebookError('矢量图必须包含完整的 <svg>…</svg> 标签。')
  let svg = match[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript:|https?:|data:(?!image\/png|image\/jpeg))[^"]*"|'\s*(?:javascript:|https?:|data:(?!image\/png|image\/jpeg))[^']*')/gi, '')
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"')
  }
  return svg
}

export function formatCode(seq) {
  const n = Number.isInteger(seq) && seq > 0 ? seq : 0
  return n ? '#' + String(n).padStart(3, '0') : ''
}

export function normalizeStem(stem = '') {
  return String(stem)
    .replace(/（[^）]*流程图[^）]*）|\([^)]*流程图[^)]*\)/g, '')
    .replace(/\\dfrac/g, '\\frac')
    .replace(/\\(?:q?quad|[,;:! ])/g, '')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/[$￥]/g, '')
    .replace(/[\s\u3000]+/g, '')
    .replace(/[，,。\.；;：:？?！!（）()【】\[\]“”"'‘’`·—\-_]/g, '')
    .toLowerCase()
}

export function diceSimilarity(a, b) {
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const bigrams = new Map()
  for (let i = 0; i < a.length - 1; i++) {
    const g = a.slice(i, i + 2)
    bigrams.set(g, (bigrams.get(g) || 0) + 1)
  }
  let overlap = 0
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2)
    const count = bigrams.get(g) || 0
    if (count > 0) {
      overlap++
      bigrams.set(g, count - 1)
    }
  }
  return (2 * overlap) / (a.length - 1 + b.length - 1)
}

export function text(value, limit, label, required = false) {
  if ((value === undefined || value === null) && !required) return ''
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
    throw new NotebookError(`${label}须为${required ? '非空' : ''}文字，最多 ${limit} 字。`)
  }
  return value.trim()
}

export function rectangle(value) {
  if (!Array.isArray(value) || value.length !== 4 || value.some(n => !Number.isFinite(n) || n < 0 || n > 1)
    || value[2] <= 0 || value[3] <= 0 || value[0] + value[2] > 1.000001 || value[1] + value[3] > 1.000001) {
    throw new NotebookError('图片区域超出原图，须使用 [左, 上, 宽, 高] 的 0–1 比例。')
  }
  return value
}

export function addDaysIsoDate(baseIso, days) {
  const base = baseIso ? new Date(baseIso) : new Date()
  if (Number.isNaN(base.getTime())) return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
  return new Date(base.getTime() + days * 86400000).toISOString().slice(0, 10)
}

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10)
}
