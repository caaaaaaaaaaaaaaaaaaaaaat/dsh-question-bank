const CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
const BIG_SPACE_TYPES = new Set(['解答题', '计算题', '证明题', '综合题', '实验题', '作图题', '应用题'])

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]))
}

function cnIndex(idx) {
  return CN_NUMS[idx] || String(idx + 1)
}

function renderMathTextHtml(raw) {
  const parts = String(raw ?? '').split(/(\$\$[\s\S]+?\$\$|\$[^$\r\n]+\$)/g)
  return parts.map((part, idx) => {
    if (idx % 2 === 0) return escapeHtml(part)
    const display = part.startsWith('$$')
    const formula = part.slice(display ? 2 : 1, display ? -2 : -1)
    return `<span class="paper-math ${display ? 'paper-math-display' : 'paper-math-inline'}" data-display="${display ? '1' : '0'}" data-tex="${escapeHtml(formula)}">${escapeHtml(formula)}</span>`
  }).join('')
}

async function cropImageDataUrl(imageRecord, box, getSharp) {
  if (!imageRecord?.data) return null
  const sharp = getSharp?.()
  if (sharp && Array.isArray(box) && box.length === 4 && imageRecord.width > 0 && imageRecord.height > 0) {
    try {
      const left = Math.max(0, Math.floor(box[0] * imageRecord.width))
      const top = Math.max(0, Math.floor(box[1] * imageRecord.height))
      const width = Math.max(2, Math.min(imageRecord.width - left, Math.ceil(box[2] * imageRecord.width)))
      const height = Math.max(2, Math.min(imageRecord.height - top, Math.ceil(box[3] * imageRecord.height)))
      const buf = await sharp(imageRecord.data)
        .extract({ left, top, width, height })
        .png()
        .toBuffer()
      return { kind: 'cropped', url: 'data:image/png;base64,' + buf.toString('base64') }
    } catch {}
  }
  const base64 = Buffer.from(imageRecord.data).toString('base64')
  return {
    kind: 'full',
    url: `data:${imageRecord.mediaType};base64,${base64}`,
    box: Array.isArray(box) && box.length === 4 ? box : null,
    width: imageRecord.width || 1,
    height: imageRecord.height || 1,
  }
}

function renderFigureTag(cropped, alt = '题目附图') {
  if (!cropped) return ''
  if (cropped.kind === 'cropped' || !cropped.box) {
    return `<img class="paper-fig-img" src="${cropped.url}" alt="${escapeHtml(alt)}" />`
  }
  const [l, t, w, h] = cropped.box
  const ratio = (w * cropped.width) / Math.max(0.0001, h * cropped.height)
  const targetW = Math.min(420, Math.max(120, Math.round(180 * ratio)))
  return `<div class="paper-fig-crop" style="width:${targetW}px;aspect-ratio:${ratio.toFixed(4)};"><img src="${cropped.url}" alt="${escapeHtml(alt)}" style="width:${(100 / w).toFixed(2)}%;transform:translate(${(-l * 100).toFixed(2)}%,${(-t * 100).toFixed(2)}%);" /></div>`
}

export async function renderPaperHtml(paper, { store, getSharp, standalone = false, baseUrl = '/dsh-question-bank', katexScript = '', printCss = '' }) {
  const cfg = paper.config || {}
  const imageCache = new Map()
  const loadImg = id => {
    if (!id) return null
    if (!imageCache.has(id)) imageCache.set(id, store.image(id))
    return imageCache.get(id)
  }

  // Group consecutive items by sectionName while preserving teacher's custom order
  const sections = []
  for (const item of paper.items) {
    const secName = item.sectionName || item.question.type || '综合练习'
    const last = sections[sections.length - 1]
    if (!last || last.name !== secName) {
      sections.push({ name: secName, items: [item] })
    } else {
      last.items.push(item)
    }
  }
  const showSections = sections.length > 1 || (sections.length === 1 && sections[0].name !== '未分类题型')

  let globalNum = 0
  const answerRows = []
  const sectionsHtml = []

  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const sec = sections[sIdx]
    const secScore = sec.items.reduce((sum, it) => sum + (Number(it.score) || 0), 0)
    const secScoreLabel = cfg.showScore && secScore > 0 ? `（共 ${sec.items.length} 题，${Math.round(secScore * 10) / 10} 分）` : `（共 ${sec.items.length} 题）`
    const itemsHtml = []

    for (const item of sec.items) {
      globalNum++
      const q = item.question
      const mediaHtml = []

      if (q.diagrams?.length) {
        for (const diag of q.diagrams) {
          const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(diag.svg)
          mediaHtml.push(`<img class="paper-fig-img" src="${svgUrl}" alt="${escapeHtml(diag.caption || '矢量配图')}" />`)
        }
      } else if (q.figures?.length && q.previewSource?.image) {
        const imgRec = loadImg(q.previewSource.image)
        for (const box of q.figures) {
          const cropped = await cropImageDataUrl(imgRec, box, getSharp)
          if (cropped) mediaHtml.push(renderFigureTag(cropped, '题目附图'))
        }
      }

      const metaBadges = []
      if (cfg.showCode && q.code) metaBadges.push(`<span class="paper-pill">${escapeHtml(q.code)}</span>`)
      if (cfg.showTags && q.tags?.length) {
        for (const tag of q.tags.slice(0, 3)) metaBadges.push(`<span class="paper-pill">${escapeHtml(tag)}</span>`)
      }
      if (paper.mode === 'teacher' && item.mistakeCount > 0) {
        metaBadges.push(`<span class="paper-pill paper-pill-warn">错 ${item.mistakeCount} 人</span>`)
      }

      let mistakeHtml = ''
      if (paper.mode === 'review' && item.mistake) {
        const parts = []
        if (item.mistake.errorType) parts.push(`<strong>错因：</strong>${escapeHtml(item.mistake.errorType)}`)
        if (item.mistake.diagnosis) parts.push(`<span>${renderMathTextHtml(item.mistake.diagnosis)}</span>`)
        if (item.mistake.examLabel) parts.push(`<span style="color:#92400e;">（来源：${escapeHtml(item.mistake.examLabel)}）</span>`)
        let workTag = ''
        if (cfg.includeStudentWork && item.mistake.workImage) {
          const wImg = loadImg(item.mistake.workImage)
          const croppedWork = await cropImageDataUrl(wImg, item.mistake.workRegion, getSharp)
          if (croppedWork) workTag = `<div class="paper-work-wrap">${renderFigureTag(croppedWork, '学生原错解')}</div>`
        }
        if (parts.length || workTag) {
          mistakeHtml = `<div class="paper-mistake-box">${parts.join(' · ')}${workTag}</div>`
        }
      }

      const needsBlank = paper.mode === 'blank' && cfg.answerPosition !== 'inline' && (
        BIG_SPACE_TYPES.has(q.type) || BIG_SPACE_TYPES.has(item.sectionName) || !q.type
      )
      const blankHtml = needsBlank ? `<div class="paper-blank-space paper-blank-${cfg.blankSpace || 'medium'}"></div>` : ''

      let inlineSolHtml = ''
      if (cfg.answerPosition === 'inline' && (q.answer || q.analysis)) {
        inlineSolHtml = `<div class="paper-inline-sol">
          ${q.answer ? `<div><span class="paper-inline-sol-label">【答案】</span>${renderMathTextHtml(q.answer)}</div>` : ''}
          ${q.analysis ? `<div style="margin-top:4px;"><span class="paper-inline-sol-label">【解析】</span><span class="paper-stem">${renderMathTextHtml(q.analysis)}</span></div>` : ''}
        </div>`
      }

      if (cfg.answerPosition === 'end' && (q.answer || q.analysis)) {
        answerRows.push({
          num: globalNum,
          answer: q.answer,
          analysis: q.analysis,
        })
      }

      const scoreBadge = cfg.showScore && item.score > 0 ? `<span class="paper-q-score">（${item.score}分）</span>` : ''
      itemsHtml.push(`<article class="paper-question">
        <div class="paper-q-head">
          <span class="paper-q-num">${globalNum}.</span>
          ${scoreBadge}
          <span class="paper-stem">${renderMathTextHtml(q.stem)}</span>
          ${metaBadges.length ? `<span class="paper-q-meta">${metaBadges.join('')}</span>` : ''}
        </div>
        ${mediaHtml.length ? `<div class="paper-figures">${mediaHtml.join('')}</div>` : ''}
        ${mistakeHtml}
        ${inlineSolHtml}
        ${blankHtml}
      </article>`)
    }

    sectionsHtml.push(`<section class="paper-section">
      ${showSections ? `<h2 class="paper-section-title">${cnIndex(sIdx)}、${escapeHtml(sec.name)}${escapeHtml(secScoreLabel)}</h2>` : ''}
      ${itemsHtml.join('\n')}
    </section>`)
  }

  const appendixHtml = cfg.answerPosition === 'end' && answerRows.length
    ? `<section class="paper-appendix">
        <h2 class="paper-appendix-title">${escapeHtml(paper.title)} · 参考答案与解析</h2>
        ${answerRows.map(row => `<div class="paper-ans-item">
          <div><span class="paper-ans-head">${row.num}.</span>${row.answer ? renderMathTextHtml(row.answer) : '<span style="color:#64748b;">（暂无简明答案，见解析）</span>'}</div>
          ${row.analysis ? `<div class="paper-ans-analysis">【解析】${renderMathTextHtml(row.analysis)}</div>` : ''}
        </div>`).join('\n')}
      </section>`
    : ''

  const modeLabel = { blank: '空白作答卷', review: '错题巩固回顾卷', teacher: '教师讲评卷' }[paper.mode] || '练习卷'
  const totalSummary = `共 ${paper.totalCount} 题` + (cfg.showScore && paper.totalScore > 0 ? ` · 满分 ${paper.totalScore} 分` : '')
  const defaultStudent = paper.studentName ? escapeHtml(paper.studentName) : '____________'

  const styleBlock = standalone
    ? `<style>${printCss}</style>`
    : `<link rel="stylesheet" href="${baseUrl}/print.css" />`
  const katexBlock = standalone
    ? `<script>${katexScript}</script>`
    : `<script src="${baseUrl}/katex.js"></script>`

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(paper.title)}</title>
  ${styleBlock}
</head>
<body>
  ${standalone ? `<div class="paper-toolbar">
    <div>
      <strong>${escapeHtml(paper.title)}</strong>
      <span style="opacity:.78;margin-left:8px;">${escapeHtml(modeLabel)} · ${escapeHtml(totalSummary)}</span>
    </div>
    <div class="paper-toolbar-actions">
      <button type="button" class="is-primary" onclick="window.print()">打印 / 另存为 PDF</button>
    </div>
  </div>` : ''}
  <main class="paper-sheet">
    <header class="paper-header">
      <h1 class="paper-title">${escapeHtml(paper.title)}</h1>
      ${paper.subtitle ? `<p class="paper-subtitle">${escapeHtml(paper.subtitle)}</p>` : ''}
      ${cfg.showStudentHeader ? `<div class="paper-student-bar">
        <span>姓名：${defaultStudent}</span>
        <span>班级：____________</span>
        <span>日期：${escapeHtml(new Date().toISOString().slice(0, 10))}</span>
        ${cfg.showScore && paper.totalScore > 0 ? `<span>得分：______ / ${paper.totalScore}</span>` : '<span>订正核对：______</span>'}
      </div>` : ''}
    </header>
    ${sectionsHtml.join('\n')}
    ${appendixHtml}
  </main>
  ${katexBlock}
  <script>
    (function renderAllMath() {
      var nodes = document.querySelectorAll('.paper-math');
      if (window.katex) {
        for (var i = 0; i < nodes.length; i++) {
          var el = nodes[i];
          var tex = el.getAttribute('data-tex') || '';
          var display = el.getAttribute('data-display') === '1';
          try {
            window.katex.render(tex, el, { displayMode: display, output: 'mathml', trust: false, throwOnError: false, maxExpand: 80, maxSize: 12 });
          } catch (e) {}
        }
      }
      window.__paperReady = true;
      try { window.parent && window.parent.postMessage({ type: 'dsh-qbank-paper-ready' }, '*'); } catch (e) {}
    })();
  </script>
</body>
</html>`
}
