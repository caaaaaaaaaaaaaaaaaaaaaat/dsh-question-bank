window.__ModuleLoader__.load({
  id: 'dsh-question-bank',
  factory: require => {
    const React = require('react')
    const { createElement: h, Fragment, useEffect, useMemo, useRef, useState } = React
    const base = '/dsh-question-bank'
    const key = 'question-bank'
    const levels = ['学科', '教材', '章节']
    const choose = event => event.currentTarget.value
    const btn = (label, action, props = {}) => h('button', { type: 'button', onClick: action, ...props }, label)
    const fieldLabel = (name, control, required = false) => h('label', { className: 'nb-label' },
      h('span', { className: 'nb-label-text' }, name, required && h('em', { className: 'nb-req' }, '*')), control)
    const imageUrl = id => base + '/image?id=' + encodeURIComponent(id)
    const svgDataUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    const kind = { order: 26, title: () => '题库登记', description: () => '智能录题、按章节归档与校对试题' }
    let formulaReady = Promise.resolve()

    /* Crisp Lucide-style inline SVG icons */
    const ICON_PATHS = {
      book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20', 'M8 7h6', 'M8 11h4'],
      scan: ['M3 7V5a2 2 0 0 1 2-2h2', 'M17 3h2a2 2 0 0 1 2 2v2', 'M21 17v2a2 2 0 0 1-2 2h-2', 'M7 21H5a2 2 0 0 1-2-2v-2', 'M8 12h8', 'M12 8v8'],
      image: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M9 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'M21 15l-5-5L5 21'],
      folder: ['M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z'],
      inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'],
      layers: ['M12 2L2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'],
      copy: ['M8 8h12v12H8z', 'M4 16V4h12'],
      trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6'],
      bulb: ['M9 18h6', 'M10 22h4', 'M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z'],
      search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35'],
      filter: ['M3 6h18', 'M7 12h10', 'M10 18h4'],
      refresh: ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
      download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
      upload: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12'],
      plus: ['M12 5v14', 'M5 12h14'],
      send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z'],
      chevronDown: ['M6 9l6 6 6-6'],
      chevronUp: ['M18 15l-6-6-6 6'],
      chevronRight: ['M9 18l6-6-6-6'],
      chevronLeft: ['M15 18l-6-6 6-6'],
      more: ['M12 12h.01', 'M19 12h.01', 'M5 12h.01'],
      check: ['M20 6L9 17l-5-5'],
      x: ['M18 6L6 18', 'M6 6l12 12'],
      grid: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'],
      list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
      crop: ['M6 2v14a2 2 0 0 0 2 2h14', 'M18 22V8a2 2 0 0 0-2-2H2'],
      sparkles: ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z', 'M5 3v4', 'M3 5h4'],
      shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
      sliders: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
      paste: ['M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2', 'M8 2h8v4H8z'],
      edit: ['M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7', 'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z'],
      fileText: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M16 13H8', 'M16 17H8', 'M10 9H8'],
      alert: ['M12 9v4', 'M12 17h.01', 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z'],
      zoomIn: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35', 'M11 8v6', 'M8 11h6'],
      cpu: ['M9 3v2', 'M15 3v2', 'M9 19v2', 'M15 19v2', 'M3 9h2', 'M3 15h2', 'M19 9h2', 'M19 15h2', 'M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M9 9h6v6H9z'],
      pen: ['M12 19l7-7 3 3-7 7-3-3z', 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z', 'M2 2l7.586 7.586'],
      cart: ['M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
      printer: ['M6 9V2h12v7', 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2', 'M6 14h12v8H6z'],
      users: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M23 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
      grip: ['M9 5h.01', 'M9 12h.01', 'M9 19h.01', 'M15 5h.01', 'M15 12h.01', 'M15 19h.01'],
    }

    function Icon({ name, size = 16, className = '' }) {
      const paths = ICON_PATHS[name] || []
      return h('svg', {
        className: 'nb-ico ' + className,
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      }, paths.map((d, i) => h('path', { key: i, d })))
    }

    function Spinner({ size = 16, className = '' }) {
      return h('span', {
        className: 'nb-spinner ' + className,
        style: { width: size + 'px', height: size + 'px' },
        'aria-hidden': true,
      })
    }

    function Switch({ checked, onChange, disabled, label: text }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': Boolean(checked),
        disabled,
        className: 'nb-switch-wrap',
        onClick: () => !disabled && onChange(!checked),
      },
      h('span', { className: 'nb-switch-track', 'data-checked': Boolean(checked) },
        h('span', { className: 'nb-switch-thumb' })),
      text && h('span', { className: 'nb-switch-label' }, text))
    }

    async function api(action, data = {}, signal) {
      const request = await fetch(base + '/data?action=' + action, {
        method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-dsh-qbank': '1' }, body: JSON.stringify(data),
      })
      const reply = await request.json()
      if (!request.ok) throw new Error(reply.error || '题库暂时无法访问。')
      return reply.data
    }

    function Sheet({ title, close, className = '', children }) {
      const ref = useRef(null)
      useEffect(() => {
        const dialog = ref.current
        dialog.showModal()
        return () => dialog.close()
      }, [])
      return h('dialog', {
        ref,
        className: 'nb-sheet ' + className,
        onCancel: close,
        onClick: e => { if (e.target === ref.current) close() },
        'aria-label': title,
      },
      h('div', { className: 'nb-sheet-header' },
        h('h2', null, title),
        btn(h(Icon, { name: 'x', size: 16 }), close, { className: 'nb-icon-btn', 'aria-label': '关闭' })),
      children)
    }

    function MathText({ value, className = '' }) {
      const formulas = value?.split(/(\$\$[\s\S]+?\$\$|\$[^$\r\n]+\$)/g) || []
      return h('div', { className: 'nb-prose ' + className }, formulas.map((part, index) => {
        if (index % 2 === 0) return part
        const display = part.startsWith('$$')
        const edge = display ? 2 : 1
        return h(Formula, { key: index, formula: part.slice(edge, -edge), display })
      }))
    }

    function Formula({ formula, display }) {
      const ref = useRef(null)
      useEffect(() => {
        let active = true
        formulaReady.then(() => {
          const node = ref.current
          if (!active || !window.katex || formula.length > 2000 || !node) return
          try {
            window.katex.render(formula, node, { displayMode: display, output: 'mathml', trust: false, throwOnError: false, maxExpand: 80, maxSize: 12 })
          } catch {
            node.textContent = formula
          }
        })
        return () => { active = false }
      }, [formula, display])
      return h('span', { key: formula, ref, className: display ? 'nb-math-display' : 'nb-math-inline' }, formula)
    }

    function pathFor(folders, id) {
      if (!id) return '未归类'
      const chain = []
      for (let node = folders.find(folder => folder.id === id); node; node = folders.find(folder => folder.id === node.parent)) {
        chain.unshift(node.name)
      }
      return chain.join(' / ') || '未归类'
    }

    function ancestorsOf(folders, chapterId) {
      const chapter = folders.find(f => f.id === chapterId && f.depth === 2)
      if (!chapter) return { subject: null, book: null, chapter: null, uncategorized: false }
      const book = folders.find(f => f.id === chapter.parent && f.depth === 1)
      const subject = book ? folders.find(f => f.id === book.parent && f.depth === 0) : null
      return { subject: subject?.id ?? null, book: book?.id ?? null, chapter: chapter.id, uncategorized: false }
    }

    function formatSize(bytes) {
      if (!bytes) return ''
      if (bytes < 1024) return bytes + ' B'
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
      return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
    }

    function formatDate(iso) {
      if (!iso) return ''
      try {
        const d = new Date(iso)
        return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      } catch { return '' }
    }

    function Figure({ box, source, className = '', fixedHeight, maxWidth, maxHeight, onClick, title }) {
      const [left, top, width, height] = box
      const natW = width * (source.width || 1)
      const natH = height * (source.height || 1)
      const ratio = natW / Math.max(0.0001, natH)
      const style = { aspectRatio: String(ratio) }
      if (fixedHeight) {
        const targetW = Math.max(48, Math.round(fixedHeight * ratio))
        style.width = targetW + 'px'
        style.maxWidth = '100%'
      } else if (maxWidth || maxHeight) {
        const baseW = source.width ? natW : 360
        const baseH = source.height ? natH : baseW / ratio
        const capW = maxWidth || 460
        const capH = maxHeight || 240
        const scale = Math.min(1.15, capW / Math.max(1, baseW), capH / Math.max(1, baseH))
        const targetW = Math.max(120, Math.round(baseW * scale))
        style.width = targetW + 'px'
        style.maxWidth = '100%'
      }
      return h('div', {
        className: 'nb-figure ' + className,
        style,
        onClick,
        title,
      },
      h('img', {
        src: imageUrl(source.image),
        draggable: false,
        alt: title || '题目附图',
        style: { width: (100 / width) + '%', transform: 'translate(' + (-left * 100) + '%, ' + (-top * 100) + '%)' },
      }))
    }

    function SvgDiagram({ diagram, className = '', onClick, title }) {
      return h('div', {
        className: 'nb-svg-diagram ' + className,
        onClick,
        title: title || diagram.caption || 'AI 重绘矢量图',
      },
      h('img', {
        src: svgDataUrl(diagram.svg),
        draggable: false,
        alt: diagram.caption || 'AI 重绘矢量图',
      }))
    }

    function visionBadge(supportsImage) {
      if (supportsImage === true) return h('span', { className: 'nb-badge nb-badge-ok' }, h(Icon, { name: 'check', size: 11 }), '支持识图')
      if (supportsImage === false) return h('span', { className: 'nb-type-pill' }, '未声明识图')
      return h('span', { className: 'nb-type-pill' }, '自定义 / 识图未知')
    }

    function ConfirmSheet({ title, message, confirmLabel = '确认删除', busy, close, onConfirm }) {
      return h(Sheet, { title, close },
        h('p', { className: 'nb-confirm-msg' }, message),
        h('div', { className: 'nb-actions nb-confirm-acts' },
          btn(confirmLabel, onConfirm, { className: 'nb-danger-btn', disabled: busy }),
          btn('取消', close, { className: 'nb-ghost-btn', disabled: busy })))
    }

    function ActionMenu({ items, label = '更多操作', className = '' }) {
      const [open, setOpen] = useState(false)
      const wrapRef = useRef(null)
      useEffect(() => {
        if (!open) return
        function onOut(e) {
          if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
        }
        document.addEventListener('pointerdown', onOut)
        return () => document.removeEventListener('pointerdown', onOut)
      }, [open])

      const visible = (items || []).filter(it => it && !it.hidden)
      if (!visible.length) return null

      return h('div', { className: 'nb-menu-wrap nb-action-menu-wrap ' + className, ref: wrapRef },
        btn(h(Icon, { name: 'more', size: 15 }), e => { e.stopPropagation(); setOpen(!open) }, {
          className: 'nb-icon-btn nb-action-menu-trigger',
          title: label,
          'aria-label': label,
          'aria-expanded': open,
        }),
        open && h('div', { className: 'nb-menu nb-action-menu', role: 'menu' },
          visible.map((it, idx) => it.divider
            ? h('div', { key: 'd-' + idx, className: 'nb-menu-divider' })
            : btn(h(Fragment, null,
              it.icon && h(Icon, { name: it.icon, size: 14 }),
              h('span', null, it.label)),
            e => { e.stopPropagation(); setOpen(false); it.onClick && it.onClick() },
            {
              key: idx,
              role: 'menuitem',
              className: it.danger ? 'nb-menu-danger' : '',
              disabled: it.disabled,
            }))))
    }

    function VisionSwitchBar({ modelsInfo, onSwitchModel, busy, title, detail }) {
      const allModels = modelsInfo?.models ?? []
      const eff = modelsInfo?.effective
      const candidates = allModels.filter(m => !(eff && m.provider === eff.provider && m.id === eff.id))
      const visionFirst = [...candidates].sort((a, b) => (b.supportsImage === true ? 1 : 0) - (a.supportsImage === true ? 1 : 0))
      return h('div', { className: 'nb-vision-alert', role: 'alert' },
        h('div', { className: 'nb-vision-alert-body' },
          h(Icon, { name: 'alert', size: 16 }),
          h('div', null,
            h('strong', null, title || '该模型无法识别图片，建议切换模型后重试'),
            detail && h('p', null, detail))),
        visionFirst.length > 0 && h('div', { className: 'nb-vision-alert-act' },
          h('select', {
            'aria-label': '切换其他模型',
            defaultValue: '',
            disabled: busy,
            onChange: e => {
              const v = choose(e)
              if (!v) return
              const [provider, ...rest] = v.split('::')
              onSwitchModel(provider, rest.join('::'))
            },
          },
          h('option', { value: '' }, '快速切换模型…'),
          visionFirst.map(m => h('option', { key: m.provider + '::' + m.id, value: m.provider + '::' + m.id },
            m.name + (m.supportsImage === true ? '（支持识图）' : '（' + m.providerName + '）'))))))
    }

    function SourcePhoto({ source, figureMode, onFigure }) {
      const start = useRef(null)
      const [box, setBox] = useState(null)
      function coordinates(event) {
        const bounds = event.currentTarget.getBoundingClientRect()
        const clamp = n => Math.max(0, Math.min(1, n))
        return [clamp((event.clientX - bounds.left) / bounds.width), clamp((event.clientY - bounds.top) / bounds.height)]
      }
      function draw(event) {
        if (!start.current) return
        const [x, y] = coordinates(event)
        const [left, top] = start.current
        const rectangle = [Math.min(x, left), Math.min(y, top), Math.abs(x - left), Math.abs(y - top)]
        setBox(rectangle)
        return rectangle
      }
      function finish(event) {
        const rectangle = draw(event)
        start.current = null
        setBox(null)
        if (rectangle && Math.min(rectangle[2], rectangle[3]) >= .01) onFigure(rectangle)
      }
      const selected = figureMode ? box : source.region
      return h('div', {
        className: 'nb-photo', 'data-drawing': figureMode,
        onPointerDown: event => {
          if (!figureMode || event.button !== 0) return
          start.current = coordinates(event)
          event.currentTarget.setPointerCapture(event.pointerId)
        },
        onPointerMove: figureMode ? draw : undefined,
        onPointerUp: figureMode ? finish : undefined,
        onPointerCancel: () => { start.current = null; setBox(null) },
      },
      h('img', { src: imageUrl(source.image), alt: '来源原图', draggable: false }),
      selected && h('span', {
        'aria-hidden': true, className: 'nb-region',
        style: { left: selected[0] * 100 + '%', top: selected[1] * 100 + '%', width: selected[2] * 100 + '%', height: selected[3] * 100 + '%' },
      }))
    }

    /* ---------------- Question Detail & Proofreading View ---------------- */
    function Detail({
      item, folders, modelsInfo, onSwitchModel, mutate, close, refresh, busy, openLightbox, onDeleted,
      inCart, onToggleCart, enableErrorNotebook, mistakesExt, onFeedback, onOpenAiGen, onOpenQuestion,
    }) {
      const [edit, setEdit] = useState(null)
      const [compare, setCompare] = useState(false)
      const [figureMode, setFigureMode] = useState(false)
      const [replaceIndex, setReplaceIndex] = useState(null)
      const [add, setAdd] = useState(false)
      const [redrawOpen, setRedrawOpen] = useState(false)
      const [quickMistakeOpen, setQuickMistakeOpen] = useState(false)
      const [confirmDelete, setConfirmDelete] = useState(false)
      const [confirmDiscard, setConfirmDiscard] = useState(false)
      const source = item.sources.find(entry => entry.image)
      const figures = edit?.figures ?? item.figures
      const diagrams = edit?.diagrams ?? item.diagrams ?? []
      const field = (k, value) => setEdit(current => ({ ...current, [k]: value }))
      const isDirty = Boolean(edit && (
        (edit.chapter || '') !== (item.chapter || '') ||
        (edit.title || '') !== (item.title || '') ||
        (edit.stem || '') !== (item.stem || '') ||
        (edit.type || '') !== (item.type || '') ||
        (edit.tags || '') !== item.tags.join('、') ||
        (edit.answer || '') !== (item.answer || '') ||
        (edit.analysis || '') !== (item.analysis || '') ||
        (edit.review || '') !== (item.review || '') ||
        JSON.stringify(edit.figures ?? []) !== JSON.stringify(item.figures ?? []) ||
        JSON.stringify(edit.diagrams ?? []) !== JSON.stringify(item.diagrams ?? [])
      ))

      function enterEdit(withPhoto = false) {
        setEdit({ ...item, chapter: item.chapter ?? '', tags: item.tags.join('、'), diagrams: item.diagrams ?? [] })
        setCompare(withPhoto)
      }
      function startRecrop(index = null) {
        if (!edit) enterEdit(true)
        else setCompare(true)
        setReplaceIndex(index !== null ? index : (figures.length === 1 ? 0 : null))
        setFigureMode(true)
      }
      async function removeDiagramDirect(index) {
        const next = index === null ? [] : (item.diagrams ?? []).filter((_, p) => p !== index)
        if (await mutate('update', { id: item.id, revision: item.revision, patch: { diagrams: next } }, '已移除重绘矢量图。')) {
          refresh()
        }
      }
      async function save(markDone) {
        const patch = {
          chapter: edit.chapter || null, title: edit.title, stem: edit.stem, type: edit.type,
          tags: edit.tags.split(/[，、,]/).map(tag => tag.trim()).filter(Boolean),
          answer: edit.answer, analysis: edit.analysis, review: markDone ? '' : edit.review,
          figures: edit.figures, diagrams: edit.diagrams,
        }
        if (await mutate('update', { id: item.id, revision: edit.revision, patch }, markDone ? '已保存并标记为已核对。' : '题目已保存。')) {
          setEdit(null)
          setFigureMode(false)
          setReplaceIndex(null)
          refresh()
        }
      }

      return h('section', { className: 'nb-detail', 'aria-label': '题目详情' },
        h('div', { className: 'nb-detail-topbar' },
          btn(h(Fragment, null, h(Icon, { name: 'chevronLeft', size: 15 }), '返回题库'), () => {
            if (!edit || !isDirty) close()
            else setConfirmDiscard(true)
          }, { className: 'nb-ghost-btn' }),
          h('span', { className: 'nb-breadcrumb' }, pathFor(folders, item.chapter)),
          h('div', { className: 'nb-detail-top-actions' },
            !edit && onToggleCart && btn(h(Fragment, null, h(Icon, { name: inCart ? 'check' : 'cart', size: 13 }), inCart ? '已在题篮' : '+ 题篮'),
              () => onToggleCart(item.id),
              { className: inCart ? 'nb-btn-soft nb-in-cart-btn' : 'nb-btn-soft' }),
            !edit && enableErrorNotebook && mistakesExt && btn(h(Fragment, null, h(Icon, { name: 'users', size: 13 }), '记为错题'),
              () => setQuickMistakeOpen(true), { className: 'nb-btn-soft' }),
            !edit && onOpenAiGen && btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 13 }), 'AI 出变式'),
              () => onOpenAiGen(item), { className: 'nb-ai-gen-btn' }),
            source && !edit && btn(h(Fragment, null, h(Icon, { name: 'pen', size: 13 }), diagrams.length ? '重新绘图' : 'AI 重绘'),
              () => setRedrawOpen(true), { className: 'nb-btn-soft', title: '当原图含辅助线、手写注释或倾斜时，让 AI 用代码生成纯净矢量配图' }),
            source && (edit
              ? btn(h(Fragment, null, h(Icon, { name: 'image', size: 14 }), compare ? '收起对照图' : '并排对照原图'),
                () => { setCompare(!compare); if (compare) setFigureMode(false) },
                { className: 'nb-btn-soft', 'aria-pressed': compare })
              : btn(h(Fragment, null, h(Icon, { name: 'image', size: 14 }), '查看原图'),
                () => openLightbox({ title: (item.code ? item.code + ' · ' : '') + '来源原图', image: source.image }),
                { className: 'nb-btn-soft' })),
            !edit && btn(h(Fragment, null, h(Icon, { name: 'edit', size: 14 }), item.review ? '核对题目' : '编辑题目'),
              () => enterEdit(Boolean(source)), { className: 'nb-primary' }))),

        h('div', { className: 'nb-detail-body', 'data-compare': compare && Boolean(source) },
          compare && source && h('div', { className: 'nb-card nb-original' },
            h('div', { className: 'nb-card-head' },
              h('div', { className: 'nb-card-title' }, h(Icon, { name: 'image', size: 15 }), h('h3', null, '来源原图')),
              edit && (figures.length < 8 || replaceIndex !== null) && btn(h(Fragment, null, h(Icon, { name: 'crop', size: 14 }), figureMode ? '取消框选' : '框选附图'),
                () => { setFigureMode(!figureMode); if (figureMode) setReplaceIndex(null) },
                { className: figureMode ? 'nb-primary nb-btn-sm' : 'nb-btn-soft nb-btn-sm' })),
            figureMode && h('p', { className: 'nb-inline-tip' },
              replaceIndex !== null
                ? '在原图上按住左键拖拽新选框，松开后将替换对应附图，完成后点击「保存修改」。'
                : '在原图上按住左键拖拽选框，松开后自动截取为附图，完成后点击「保存修改」。'),
            h(SourcePhoto, {
              source, figureMode,
              onFigure: box => {
                if (replaceIndex !== null && replaceIndex >= 0 && replaceIndex < figures.length) {
                  field('figures', figures.map((old, idx) => idx === replaceIndex ? box : old))
                } else {
                  field('figures', [...figures, box])
                }
                setFigureMode(false)
                setReplaceIndex(null)
              },
            })),

          h('div', { className: 'nb-detail-main' },
            h('div', { className: 'nb-card nb-detail-card' },
              h('header', { className: 'nb-detail-head' },
                h('div', { className: 'nb-detail-badges' },
                  item.code && h('span', { className: 'nb-code-pill' }, item.code),
                  item.origin === 'ai_generated' && h('span', { className: 'nb-ai-gen-pill' },
                    h(Icon, { name: 'sparkles', size: 11 }),
                    'AI 生成题' + ({ easy: ' · 降难基础', same: ' · 同难变式', hard: ' · 拔高拓展' }[item.difficulty] || '')),
                  item.type && h('span', { className: 'nb-type-pill nb-type-accent' }, item.type),
                  h('span', { className: 'nb-ch-pill' + (!item.chapter ? ' is-uncat' : '') },
                    item.chapter ? (folders.find(f => f.id === item.chapter)?.name || '已归类') : '未归类'),
                  item.review
                    ? h('span', { className: 'nb-badge nb-badge-amber', title: item.review }, h(Icon, { name: 'alert', size: 12 }), '待核对')
                    : h('span', { className: 'nb-badge nb-badge-ok' }, h(Icon, { name: 'check', size: 12 }), '已核对'),
                  item.parentQuestionId && onOpenQuestion && btn('查看参考母题 →', () => onOpenQuestion(item.parentQuestionId), { className: 'nb-link-btn' })),
                h('h2', null, item.title || '题目正文')),

              edit ? h('form', { onSubmit: event => { event.preventDefault(); save(false) }, className: 'nb-form' },
                fieldLabel('标题', h('input', { value: edit.title, maxLength: 180, placeholder: '可选短标题', onChange: event => field('title', choose(event)) })),
                fieldLabel('题干及选项', h('textarea', { required: true, rows: 6, value: edit.stem, maxLength: 28000, onChange: event => field('stem', choose(event)) }), true),
                edit.stem.includes('$') && h('div', { className: 'nb-math-preview-box' },
                  h('span', { className: 'nb-preview-cap' }, '公式实时预览'),
                  h(MathText, { value: edit.stem, className: 'nb-math-preview' })),
                h('div', { className: 'nb-fields' },
                  fieldLabel('归属章节', h('select', { value: edit.chapter, onChange: event => field('chapter', choose(event)) },
                    h('option', { value: '' }, '未归类'),
                    folders.filter(node => node.depth === 2).map(node => h('option', { value: node.id, key: node.id }, pathFor(folders, node.id))))),
                  fieldLabel('题型', h('input', { value: edit.type, maxLength: 40, placeholder: '如 选择题 / 解答题', onChange: event => field('type', choose(event)) }))),
                fieldLabel('知识点（用顿号或逗号分隔）', h('input', { value: edit.tags, placeholder: '例如 全等判定、平方根', onChange: event => field('tags', choose(event)) })),
                fieldLabel('待核对事项', h('input', { value: edit.review, maxLength: 1000, placeholder: '留空即表示已核对', onChange: event => field('review', choose(event)) })),
                h('details', { className: 'nb-edit-solutions' }, h('summary', null, '编辑答案与解析'),
                  h('div', { className: 'nb-edit-solutions-body' },
                    fieldLabel('答案', h('textarea', { value: edit.answer, rows: 2, maxLength: 16000, onChange: event => field('answer', choose(event)) })),
                    fieldLabel('解析', h('textarea', { value: edit.analysis, rows: 3, maxLength: 16000, onChange: event => field('analysis', choose(event)) })))),
                h('div', { className: 'nb-actions' },
                  h('button', { disabled: busy || !edit.stem.trim(), className: 'nb-primary' }, '保存修改'),
                  item.review && btn('保存并标记已核对', () => save(true), { className: 'nb-btn-soft', disabled: busy || !edit.stem.trim() }),
                  btn('取消', () => { setEdit(null); setFigureMode(false); setReplaceIndex(null) }, { className: 'nb-ghost-btn' })))
                : h(Fragment, null,
                  item.review && h('div', { className: 'nb-review-callout' },
                    h(Icon, { name: 'alert', size: 15 }),
                    h('span', null, item.review)),
                  h(MathText, { value: item.stem, className: 'nb-detail-stem' }),
                  item.tags.length > 0 && h('div', { className: 'nb-tags' },
                    item.tags.map(tag => h('span', { key: tag, className: 'nb-tag-chip' }, tag)))),

              /* AI 代码重绘的纯净矢量图 */
              diagrams.length > 0 && h('div', { className: 'nb-figures-wrap' },
                h('div', { className: 'nb-subhead-row' },
                  h('span', { className: 'nb-subhead' }, h(Icon, { name: 'sparkles', size: 13 }), ' AI 重绘纯净矢量图（' + diagrams.length + '）'),
                  !edit && h('div', { className: 'nb-figure-acts' },
                    source && btn('对照原图', () => openLightbox({ title: '来源原图对照', image: source.image }), { className: 'nb-link-btn' }),
                    diagrams.length === 1 && btn('移除重绘图', () => removeDiagramDirect(0), { className: 'nb-link-btn nb-quiet-danger', disabled: busy, title: '撤回 AI 重绘矢量图，恢复显示原图裁切' }))),
                h('div', { className: 'nb-figures' }, diagrams.map((diagram, index) =>
                  h('div', { key: index, className: 'nb-figure-item' },
                    h(SvgDiagram, {
                      diagram, className: 'is-clickable',
                      onClick: () => openLightbox({
                        title: diagram.caption || 'AI 重绘矢量图',
                        svg: diagram.svg,
                        image: source?.image,
                      }),
                    }),
                    (diagram.caption || diagram.reason) && h('span', { className: 'nb-muted nb-diag-note' },
                      [diagram.caption, diagram.reason && ('（' + diagram.reason + '）')].filter(Boolean).join(' ')),
                    edit
                      ? btn('移除重绘图', () => field('diagrams', diagrams.filter((_, p) => index !== p)), { className: 'nb-btn-sm nb-ghost-btn' })
                      : diagrams.length > 1 && btn('移除此重绘图', () => removeDiagramDirect(index), { className: 'nb-link-btn nb-quiet-danger', disabled: busy }))))),

              /* 原图裁切附图：已有 AI 矢量重绘图且非编辑态时默认折叠，避免重复杂乱；任何时候支持一键重新框选 */
              source && figures.length > 0 && (diagrams.length > 0 && !edit
                ? h('details', { className: 'nb-sub-disclosure' },
                  h('summary', null,
                    h('span', null, '原图裁切附图（' + figures.length + '）· 已由上方 AI 矢量图替代'),
                    h('span', { className: 'nb-sub-disclosure-hint' }, '展开查看 / 重新框选')),
                  h('div', { className: 'nb-sub-disclosure-body' },
                    h('div', { className: 'nb-subhead-row' },
                      h('span', { className: 'nb-muted' }, '如裁切偏差，可直接拖拽重新框选'),
                      btn(h(Fragment, null, h(Icon, { name: 'crop', size: 13 }), '重新框选'), () => startRecrop(null), { className: 'nb-link-btn' })),
                    h('div', { className: 'nb-figures' }, figures.map((box, index) =>
                      h('div', { key: index, className: 'nb-figure-item' },
                        h(Figure, {
                          box, source, maxWidth: 460, maxHeight: 240, className: 'is-clickable', title: '点击放大查看',
                          onClick: () => openLightbox({ title: '题目附图（点击可查看原图）', image: source.image, box, source }),
                        }),
                        figures.length > 1 && btn('重新框选此图', () => startRecrop(index), { className: 'nb-link-btn' }))))))
                : h('div', { className: 'nb-figures-wrap' },
                  h('div', { className: 'nb-subhead-row' },
                    h('span', { className: 'nb-subhead' }, '原图裁切附图（' + figures.length + '）'),
                    btn(h(Fragment, null, h(Icon, { name: 'crop', size: 13 }), '重新框选'), () => startRecrop(null), { className: 'nb-link-btn' })),
                  h('div', { className: 'nb-figures' }, figures.map((box, index) =>
                    h('div', { key: index, className: 'nb-figure-item' },
                      h(Figure, {
                        box, source, maxWidth: 460, maxHeight: 240, className: 'is-clickable', title: '点击放大查看',
                        onClick: () => openLightbox({ title: '题目附图（点击可查看原图）', image: source.image, box, source }),
                      }),
                      edit && h('div', { className: 'nb-figure-acts' },
                        btn('重新框选', () => startRecrop(index), { className: 'nb-btn-sm nb-btn-soft' }),
                        btn('移除', () => field('figures', figures.filter((_, position) => index !== position)), { className: 'nb-btn-sm nb-ghost-btn' }))))))),

              source && !figures.length && !diagrams.length && !edit && h('div', { className: 'nb-collapsed-source' },
                h('span', { className: 'nb-muted' }, '本题为纯文字题，已收纳来源原图。'),
                btn(h(Fragment, null, h(Icon, { name: 'zoomIn', size: 13 }), '弹框查看原图'),
                  () => openLightbox({ title: (item.code ? item.code + ' · ' : '') + '来源原图', image: source.image }),
                  { className: 'nb-link-btn' }))),

            !edit && (item.answer || item.analysis) && h('details', { className: 'nb-card nb-disclosure', open: true },
              h('summary', null, h('span', null, '答案与解析')),
              h('div', { className: 'nb-disclosure-body' },
                item.answer && h('div', { className: 'nb-sol-block' },
                  h('h3', null, '参考答案', item.aiAnswer && h('span', { className: 'nb-ai-pill' }, 'AI 参考')),
                  h(MathText, { value: item.answer })),
                item.analysis && h('div', { className: 'nb-sol-block' },
                  h('h3', null, '解题解析', item.aiAnalysis && h('span', { className: 'nb-ai-pill' }, 'AI 参考')),
                  h(MathText, { value: item.analysis })))),

            !edit && h('details', { className: 'nb-card nb-disclosure' },
              h('summary', null, h('span', null, '来源记录（' + item.sources.length + '）')),
              h('div', { className: 'nb-disclosure-body' },
                item.sources.map((entry, index) => h('div', { className: 'nb-source-row', key: entry.id },
                  h('div', { className: 'nb-source-info' },
                    h('div', { className: 'nb-source-meta' },
                      h('strong', null, index === 0 ? '首次收录' : '追加来源'),
                      entry.number && h('span', { className: 'nb-type-pill' }, '原卷题号 ' + entry.number),
                      h('small', null, new Date(entry.created).toLocaleString('zh-CN'))),
                    entry.note && h('p', null, entry.note)),
                  entry.image && btn(h(Fragment, null, h(Icon, { name: 'zoomIn', size: 13 }), '查看原图'),
                    () => openLightbox({ title: '来源原图', image: entry.image }),
                    { className: 'nb-btn-soft nb-btn-sm' }))),
                btn(h(Fragment, null, h(Icon, { name: 'plus', size: 14 }), '追加来源'), () => setAdd(true), { className: 'nb-btn-soft nb-btn-sm' }))),

            !edit && enableErrorNotebook && mistakesExt?.QuestionMistakesPanel && h(mistakesExt.QuestionMistakesPanel, {
              question: item,
              onChanged: refresh,
              onOpenQuick: () => setQuickMistakeOpen(true),
            }),

            /* 不强调的静默删除入口（触发二次确认弹窗） */
            !edit && h('div', { className: 'nb-detail-danger-foot' },
              btn(h(Fragment, null, h(Icon, { name: 'trash', size: 13 }), '删除这道题'),
                () => setConfirmDelete(true), { className: 'nb-quiet-danger' })))),

        add && h(SourceEditor, { busy, close: () => setAdd(false), add: async (note, photo) => {
          if (await mutate('addSource', { id: item.id, note, photo }, '来源已追加。')) { setAdd(false); refresh() }
        } }),
        redrawOpen && h(RedrawDialog, {
          item, modelsInfo, onSwitchModel, busy,
          close: () => setRedrawOpen(false),
          onDone: () => { setRedrawOpen(false); refresh() },
        }),
        quickMistakeOpen && mistakesExt?.QuickMistakeSheet && h(mistakesExt.QuickMistakeSheet, {
          question: item,
          close: () => setQuickMistakeOpen(false),
          onSaved: msg => { if (onFeedback) onFeedback(msg); refresh() },
        }),
        confirmDiscard && h(ConfirmSheet, {
          title: '放弃未保存的修改',
          message: '当前编辑内容尚未保存，返回题库后本次修改将会丢失。',
          confirmLabel: '放弃修改',
          busy: false,
          close: () => setConfirmDiscard(false),
          onConfirm: () => { setConfirmDiscard(false); close() },
        }),
        confirmDelete && h(ConfirmSheet, {
          title: '删除题目',
          message: '确定要删除「' + (item.title || item.code || '这道题') + '」吗？删除后将无法恢复。',
          confirmLabel: '确认删除',
          busy,
          close: () => setConfirmDelete(false),
          onConfirm: async () => {
            if (await mutate('delete', { id: item.id }, '题目已删除。')) {
              setConfirmDelete(false)
              onDeleted()
            }
          },
        }))
    }

    function RedrawDialog({ item, modelsInfo, onSwitchModel, busy, close, onDone }) {
      const [instruction, setInstruction] = useState('')
      const [running, setRunning] = useState(false)
      const [jobId, setJobId] = useState(null)
      const [err, setErr] = useState('')
      const [visionFail, setVisionFail] = useState('')

      useEffect(() => {
        if (!jobId) return
        let active = true
        let timer
        async function poll() {
          try {
            const res = await api('aiRedrawStatus', { sessionId: jobId, id: item.id })
            if (!active) return
            if (res.ended) {
              setRunning(false)
              setJobId(null)
              if (res.visionError) {
                setVisionFail(res.sessionError || res.assistantText || '模型返回不支持图片识别，请切换其他模型重试。')
                return
              }
              if (res.sessionError) {
                setErr(res.sessionError)
                return
              }
              onDone()
              return
            }
          } catch (e) {
            if (!active) return
            setErr(e.message)
            setRunning(false)
            setJobId(null)
            return
          }
          timer = setTimeout(poll, 1500)
        }
        poll()
        return () => { active = false; clearTimeout(timer) }
      }, [jobId])

      async function start(e) {
        e.preventDefault()
        setErr('')
        setVisionFail('')
        setRunning(true)
        try {
          const res = await api('aiRedrawDiagram', { id: item.id, instruction: instruction.trim() })
          setJobId(res.sessionId)
        } catch (error) {
          if (/不支持.*图|无法.*图|image|vision/i.test(error.message)) setVisionFail(error.message)
          else setErr(error.message)
          setRunning(false)
        }
      }

      const presets = [
        '去除学生手绘的辅助线与红笔标注，只保留原题几何图形',
        '矫正拍照倾斜与阴影，重绘清晰黑白矢量图',
        '重绘规范的数轴或数值转换机流程图，字母清晰',
      ]

      return h(Sheet, { title: 'AI 代码重绘纯净配图', close, className: 'nb-folder-sheet' },
        visionFail && h(VisionSwitchBar, {
          modelsInfo,
          onSwitchModel: async (p, m) => { await onSwitchModel(p, m); setVisionFail('') },
          busy,
          title: '模型返回无法识别图片，请切换模型后重试',
          detail: visionFail,
        }),
        h('form', { className: 'nb-form', onSubmit: start },
          h('p', { className: 'nb-muted' }, 'AI 将对照来源原图与题干，用矢量 SVG 代码重新绘制一张去除手写笔迹、辅助线与拍照倾斜的干净配图（保留原图随时可对照）。'),
          fieldLabel('重绘要求（可选）', h('textarea', {
            rows: 3, maxLength: 600, disabled: running,
            placeholder: '例如：去掉虚线辅助线 BE 和旁边手写算式，保留 △ABC 和点 D 标注…',
            value: instruction, onChange: e => setInstruction(choose(e)),
          })),
          !running && h('div', { className: 'nb-example-chips' },
            presets.map((p, i) => btn(p, () => setInstruction(p), { key: i, className: 'nb-example-chip' }))),
          running && h('div', { className: 'nb-ai-building', role: 'status' },
            h(Spinner, { size: 16 }),
            h('span', null, 'AI 正在识别原图并生成矢量 SVG 代码，请稍候…')),
          err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
          h('div', { className: 'nb-actions' },
            h('button', { className: 'nb-primary', disabled: running },
              running ? '正在重绘…' : h(Fragment, null, h(Icon, { name: 'pen', size: 14 }), '开始 AI 重绘')),
            btn('取消', close, { className: 'nb-ghost-btn', disabled: running }))))
    }

    function useAiGenJob(onDone, addToCart) {
      const [running, setRunning] = useState(false)
      const [jobId, setJobId] = useState(null)
      const [elapsed, setElapsed] = useState(0)
      const [rows, setRows] = useState([])
      const [err, setErr] = useState('')

      useEffect(() => {
        if (!running) { setElapsed(0); return }
        const id = setInterval(() => setElapsed(s => s + 1), 1000)
        return () => clearInterval(id)
      }, [running])

      useEffect(() => {
        if (!jobId) return
        let active = true
        let timer
        async function poll() {
          try {
            const res = await api('aiGenerateStatus', { sessionId: jobId })
            if (!active) return
            if (res.rows.length || res.ended) {
              setRunning(false)
              setJobId(null)
              if (res.sessionError && !res.rows.length) {
                setErr(res.sessionError)
                return
              }
              setRows(res.rows)
              if (res.rows.length && onDone) onDone(res.rows.length, addToCart)
              else if (!res.rows.length) setErr('AI 已完成回复但未写入新题，可在左侧「题库登记 · 录题」工作区查看详情。')
              return
            }
          } catch (e) {
            if (!active) return
            setErr(e.message)
            setRunning(false)
            setJobId(null)
            return
          }
          timer = setTimeout(poll, 1500)
        }
        poll()
        return () => { active = false; clearTimeout(timer) }
      }, [jobId])

      async function launch(payload) {
        setErr('')
        setRows([])
        setRunning(true)
        try {
          const res = await api('aiGenerate', payload)
          setJobId(res.sessionId)
        } catch (error) {
          setErr(error.message)
          setRunning(false)
        }
      }

      return { running, elapsed, rows, setRows, err, launch }
    }

    function AiGenResultPane({ rows, addToCart, cartBucket, close, openQuestion, openCart, onAgain }) {
      const cartLabel = cartBucket === 'mistake' ? '错题卷篮' : '试题篮'
      return h('div', { className: 'nb-aigen-done' },
        h('div', { className: 'nb-banner nb-banner-ok' },
          h('span', null, h(Icon, { name: 'sparkles', size: 15 }),
            '已生成 ' + rows.length + ' 道 AI 题目并入库' + (addToCart ? '（已自动加入' + cartLabel + '）' : '') + '。')),
        h('div', { className: 'nb-intake-results' },
          rows.map(row => btn(h(Fragment, null,
            h('span', { className: 'nb-res-main' },
              h('strong', null, (row.code ? row.code + ' ' : '') + (row.title || row.stem || 'AI 生成题')),
              h('span', { className: 'nb-res-sub' },
                h('span', { className: 'nb-ai-gen-pill' }, 'AI 出题'),
                h('span', { className: 'nb-ch-pill' }, row.chapterName || '未归类'))),
            h('span', { className: 'nb-res-go' }, '查看', h(Icon, { name: 'chevronRight', size: 14 }))),
          () => { close(); openQuestion(row.id) }, { key: row.id, className: 'nb-res-row' }))),
        h('div', { className: 'nb-actions' },
          addToCart && openCart && btn(h(Fragment, null, h(Icon, { name: 'cart', size: 14 }), '去' + cartLabel),
            () => { close(); openCart() }, { className: 'nb-primary' }),
          btn('再出几道', onAgain, { className: 'nb-btn-soft' }),
          btn('完成', close, { className: 'nb-ghost-btn' })))
    }

    /* Dedicated lightweight modal for Variant Generation (auto-inherits chapter, type & tags!) */
    function AiVariantSheet({ parentQuestion, cartBucket = 'bank', availableTags, close, onDone, openQuestion, openCart }) {
      const [difficulty, setDifficulty] = useState('same')
      const [count, setCount] = useState(2)
      const [instruction, setInstruction] = useState('')
      const [qType, setQType] = useState('')
      const [extraTags, setExtraTags] = useState(() => (parentQuestion?.tags || []).join('、'))
      const [answer, setAnswer] = useState(true)
      const [analysis, setAnalysis] = useState(true)
      const [addToCart, setAddToCart] = useState(cartBucket === 'mistake')
      const { running, elapsed, rows, setRows, err, launch } = useAiGenJob(onDone, addToCart)

      function appendTag(t) {
        const list = extraTags.split(/[，、,]/).map(s => s.trim()).filter(Boolean)
        if (!list.includes(t)) setExtraTags([...list, t].join('、'))
      }

      function start(e) {
        e.preventDefault()
        launch({
          parentQuestionId: parentQuestion.id,
          chapter: parentQuestion.chapter || '',
          difficulty,
          type: qType,
          count,
          tags: extraTags,
          instruction: instruction.trim(),
          answer,
          analysis,
          diagram: false,
          addToCart,
          cartBucket,
        })
      }

      return h(Sheet, { title: 'AI 出变式题', close, className: 'nb-folder-sheet nb-aigen-sheet' },
        h('div', { className: 'nb-aigen-parent-box' },
          h('div', { className: 'nb-aigen-parent-head' },
            h('span', { className: 'nb-code-pill' }, parentQuestion.code || '母题'),
            parentQuestion.type && h('span', { className: 'nb-type-pill nb-type-accent' }, parentQuestion.type),
            h('strong', null, parentQuestion.title || '参考原题')),
          h(MathText, { value: (parentQuestion.stem || '').slice(0, 120), className: 'nb-aigen-parent-stem' })),

        rows.length > 0
          ? h(AiGenResultPane, { rows, addToCart, cartBucket, close, openQuestion, openCart, onAgain: () => setRows([]) })
          : h('form', { className: 'nb-form', onSubmit: start },
            h('div', { className: 'nb-label' },
              h('span', { className: 'nb-label-text' }, '变式难度'),
              h('div', { className: 'nb-seg-group nb-seg-full' },
                [['easy', '降难巩固'], ['same', '同难变式'], ['hard', '拔高拓展']].map(([v, l]) =>
                  btn(l, () => setDifficulty(v), { key: v, 'aria-pressed': difficulty === v, disabled: running })))),

            h('div', { className: 'nb-label' },
              h('span', { className: 'nb-label-text' }, '生成数量'),
              h('div', { className: 'nb-seg-group nb-seg-full' },
                [1, 2, 3].map(n => btn(n + ' 道', () => setCount(n), { key: n, 'aria-pressed': count === n, disabled: running })))),

            fieldLabel('补充要求（可选）', h('input', {
              maxLength: 500, disabled: running,
              placeholder: '如：换个生活情境、数字好算一点、叠加其他考点…（可留空直接生成）',
              value: instruction, onChange: e => setInstruction(choose(e)),
            })),

            h('div', { className: 'nb-aigen-switches nb-aigen-switches-3' },
              h(Switch, { label: '附参考答案', checked: answer, disabled: running, onChange: setAnswer }),
              h(Switch, { label: '附解题解析', checked: analysis, disabled: running, onChange: setAnalysis }),
              h(Switch, { label: '自动进' + (cartBucket === 'mistake' ? '错题篮' : '试题篮'), checked: addToCart, disabled: running, onChange: setAddToCart })),

            running && h('div', { className: 'nb-ai-building', role: 'status' },
              h(Spinner, { size: 16 }),
              h('span', null, 'AI 正在按母题生成变式并验算答案' + (elapsed > 0 ? ' · ' + elapsed + 's' : '') + '…')),
            err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
            h('div', { className: 'nb-actions' },
              h('button', { className: 'nb-primary nb-ai-primary', disabled: running },
                running ? '正在生成…' : h(Fragment, null, h(Icon, { name: 'sparkles', size: 14 }), '生成 ' + count + ' 道变式题')),
              btn('取消', close, { className: 'nb-ghost-btn', disabled: running }))))
    }

    /* Dedicated modal for Free AI Question Creation (conversational first, advanced options collapsed!) */
    function AiCreateSheet({ folders, initialChapter, availableTags, close, onDone, openQuestion, openCart }) {
      const chapters = useMemo(() => folders.filter(f => f.depth === 2), [folders])
      const [instruction, setInstruction] = useState('')
      const [qType, setQType] = useState('')
      const [difficulty, setDifficulty] = useState('same')
      const [count, setCount] = useState(2)
      const [chapter, setChapter] = useState(initialChapter || '')
      const [tagsInput, setTagsInput] = useState('')
      const [answer, setAnswer] = useState(true)
      const [analysis, setAnalysis] = useState(true)
      const [diagram, setDiagram] = useState(false)
      const [addToCart, setAddToCart] = useState(false)
      const { running, elapsed, rows, setRows, err, launch } = useAiGenJob(onDone, addToCart)

      function appendTag(t) {
        const list = tagsInput.split(/[，、,]/).map(s => s.trim()).filter(Boolean)
        if (!list.includes(t)) setTagsInput([...list, t].join('、'))
      }

      function start(e) {
        e.preventDefault()
        launch({
          parentQuestionId: null,
          chapter,
          difficulty,
          type: qType,
          count,
          tags: tagsInput,
          instruction: instruction.trim(),
          answer,
          analysis,
          diagram,
          addToCart,
          cartBucket: 'bank',
        })
      }

      const activeChapterName = useMemo(() => {
        if (!chapter) return ''
        return folders.find(f => f.id === chapter)?.name || ''
      }, [folders, chapter])

      const examples = useMemo(() => {
        const list = []
        if (activeChapterName) {
          list.push('围绕「' + activeChapterName + '」核心考点出几道易错巩固题')
        }
        if (availableTags?.length >= 2) {
          list.push('综合「' + availableTags[0] + '」与「' + availableTags[1] + '」出几道练习题')
        } else if (availableTags?.length === 1) {
          list.push('针对「' + availableTags[0] + '」出几道由浅入深的巩固题')
        }
        const neutral = [
          '围绕当前所教章节的核心概念，出几道适合课堂小测的基础题',
          '结合常见审题陷阱与易错点，出几道综合提升题',
          '模仿期中/单元测试风格，出几道贴近真实考试的练习题',
        ]
        for (const n of neutral) {
          if (list.length < 3) list.push(n)
        }
        return list.slice(0, 3)
      }, [activeChapterName, availableTags])

      return h(Sheet, { title: 'AI 智能出题', close, className: 'nb-folder-sheet nb-aigen-sheet' },
        rows.length > 0
          ? h(AiGenResultPane, { rows, addToCart, cartBucket: 'bank', close, openQuestion, openCart, onAgain: () => setRows([]) })
          : h('form', { className: 'nb-form', onSubmit: start },
            fieldLabel('出题主题或口语要求', h('textarea', {
              rows: 3, maxLength: 1000, disabled: running, autoFocus: true,
              placeholder: '一句话描述想出的学科、考点或场景要求（不限学科，可直接口语输入）…',
              value: instruction, onChange: e => setInstruction(choose(e)),
            })),
            !running && h('div', { className: 'nb-example-chips' },
              examples.map((ex, i) => btn(ex.slice(0, 18) + (ex.length > 18 ? '…' : ''), () => setInstruction(ex), { key: i, className: 'nb-example-chip' }))),

            h('div', { className: 'nb-label' },
              h('span', { className: 'nb-label-text' }, '题型'),
              h('div', { className: 'nb-err-type-chips' },
                btn('不限', () => setQType(''), { className: 'nb-sub-pill' + (!qType ? ' is-active' : ''), disabled: running }),
                ['选择题', '填空题', '判断题', '简答题', '计算题', '解答题'].map(t => btn(t, () => setQType(t), {
                  key: t, className: 'nb-sub-pill' + (qType === t ? ' is-active' : ''), disabled: running,
                })))),

            h('div', { className: 'nb-fields' },
              h('div', { className: 'nb-label' },
                h('span', { className: 'nb-label-text' }, '难度'),
                h('div', { className: 'nb-seg-group nb-seg-full' },
                  [['easy', '基础'], ['same', '中等'], ['hard', '拔高']].map(([v, l]) =>
                    btn(l, () => setDifficulty(v), { key: v, 'aria-pressed': difficulty === v, disabled: running })))),
              h('div', { className: 'nb-label' },
                h('span', { className: 'nb-label-text' }, '数量'),
                h('div', { className: 'nb-seg-group' },
                  [1, 2, 3, 5].map(n => btn(n + ' 题', () => setCount(n), { key: n, 'aria-pressed': count === n, disabled: running }))))),

            fieldLabel('结合知识点（可选）', h('input', {
              value: tagsInput, maxLength: 240, disabled: running,
              placeholder: '多个用顿号或逗号分隔，留空则由 AI 按主题自动标注',
              onChange: e => setTagsInput(choose(e)),
            })),
            availableTags?.length > 0 && !running && h('div', { className: 'nb-example-chips' },
              h('span', { className: 'nb-muted' }, '当前题库知识点：'),
              availableTags.slice(0, 8).map(t => btn('+ ' + t, () => appendTag(t), { key: t, className: 'nb-example-chip' }))),

            h('div', { className: 'nb-aigen-switches nb-aigen-switches-3' },
              h(Switch, { label: '附参考答案', checked: answer, disabled: running, onChange: setAnswer }),
              h(Switch, { label: '附解题解析', checked: analysis, disabled: running, onChange: setAnalysis }),
              h(Switch, { label: '自动进试题篮', checked: addToCart, disabled: running, onChange: setAddToCart })),

            running && h('div', { className: 'nb-ai-building', role: 'status' },
              h(Spinner, { size: 16 }),
              h('span', null, 'AI 正在原创命题并验算答案' + (elapsed > 0 ? ' · ' + elapsed + 's' : '') + '…')),
            err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
            h('div', { className: 'nb-actions' },
              h('button', { className: 'nb-primary nb-ai-primary', disabled: running || (!instruction.trim() && !qType && !chapter && !tagsInput.trim()) },
                running ? '正在生成…' : h(Fragment, null, h(Icon, { name: 'sparkles', size: 14 }), '开始生成 ' + count + ' 道题')),
              btn('取消', close, { className: 'nb-ghost-btn', disabled: running }))))
    }

    function SourceEditor({ busy, close, add }) {
      const [note, setNote] = useState('')
      const [photo, setPhoto] = useState(null)
      const [error, setError] = useState('')
      async function readPhoto(event) {
        setPhoto(null)
        setError('')
        const file = event.currentTarget.files[0]
        if (!file) return
        if (file.size > 8 * 1024 * 1024) { setError('照片需小于 8 MB。'); return }
        const reader = new FileReader()
        reader.onload = () => setPhoto({ mediaType: file.type, name: file.name, data: reader.result.split(',')[1] })
        reader.onerror = () => setError('读取照片失败。')
        reader.readAsDataURL(file)
      }
      return h(Sheet, { title: '追加来源', close }, h('form', { className: 'nb-form',
        onSubmit: event => { event.preventDefault(); add(note, photo) } },
      fieldLabel('作答照片', h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', onChange: readPhoto })),
      fieldLabel('讲评或来源备注', h('textarea', { rows: 3, maxLength: 2000, value: note, placeholder: '记录讲评重点、易错提示或试题出处…', onChange: event => setNote(choose(event)) })),
      error && h('p', { role: 'alert', className: 'nb-form-error' }, error),
      h('div', { className: 'nb-actions' },
        h('button', { className: 'nb-primary', disabled: busy || (!photo && !note.trim()) }, '添加来源'),
        btn('取消', close, { className: 'nb-ghost-btn' }))))
    }

    /* ---------------- Smart Intake View (First Landing Page!) ---------------- */
    function Intake({
      overview, defaults, modelsInfo, onSwitchModel, initialChapter, create, browse, onSaved,
      enableErrorNotebook, initialStudentId, mistakesExt,
    }) {
      const folders = overview.folders
      const subjects = useMemo(() => folders.filter(f => f.depth === 0), [folders])
      const allChapters = useMemo(() => folders.filter(f => f.depth === 2), [folders])

      const [scopeMode, setScopeMode] = useState(() => (defaults.autoChapter === false ? 'manual' : 'auto'))
      const userTouchedMode = useRef(false)
      useEffect(() => {
        if (!userTouchedMode.current) {
          setScopeMode(defaults.autoChapter === false ? 'manual' : 'auto')
        }
      }, [defaults.autoChapter])

      const seedChapter = initialChapter || defaults.chapter || allChapters[0]?.id || ''
      const seedAnc = ancestorsOf(folders, seedChapter)

      const [subjectId, setSubjectId] = useState(seedAnc.subject || subjects[0]?.id || '')
      const [bookId, setBookId] = useState(seedAnc.book || '')
      const [chapterId, setChapterId] = useState(seedAnc.chapter || '')

      const booksForSubject = useMemo(() => folders.filter(f => f.depth === 1 && f.parent === subjectId), [folders, subjectId])
      const chaptersForBook = useMemo(() => folders.filter(f => f.depth === 2 && f.parent === bookId), [folders, bookId])

      useEffect(() => {
        if (initialChapter && allChapters.some(c => c.id === initialChapter)) {
          const anc = ancestorsOf(folders, initialChapter)
          setSubjectId(anc.subject || '')
          setBookId(anc.book || '')
          setChapterId(anc.chapter || '')
        }
      }, [initialChapter])

      useEffect(() => {
        if (!subjects.length) return
        if (!subjectId || !subjects.some(s => s.id === subjectId)) {
          const targetCh = defaults.chapter || allChapters[0]?.id
          const anc = ancestorsOf(folders, targetCh)
          setSubjectId(anc.subject || subjects[0].id)
          setBookId(anc.book || '')
          setChapterId(anc.chapter || '')
        }
      }, [folders, defaults.chapter])

      useEffect(() => {
        if (bookId && booksForSubject.some(b => b.id === bookId)) return
        setBookId(booksForSubject[0]?.id || '')
      }, [subjectId, booksForSubject])

      useEffect(() => {
        if (chapterId && chaptersForBook.some(c => c.id === chapterId)) return
        setChapterId(chaptersForBook[0]?.id || '')
      }, [bookId, chaptersForBook])

      const [file, setFile] = useState(null)
      const [dragOver, setDragOver] = useState(false)
      const fileInput = useRef(null)
      const [url, setUrl] = useState('')
      const [scanningUrl, setScanningUrl] = useState('')
      const [partial, setPartial] = useState(false)
      const [numbers, setNumbers] = useState('')
      const [note, setNote] = useState('')
      const [studentLink, setStudentLink] = useState(() => ({
        enabled: Boolean(initialStudentId),
        studentId: initialStudentId || '',
        examLabel: '',
        onlyWrong: true,
      }))
      useEffect(() => {
        if (initialStudentId) {
          setStudentLink(prev => ({ ...prev, enabled: true, studentId: initialStudentId }))
        }
      }, [initialStudentId])
      const [options, setOptions] = useState({
        figures: true,
        redrawDirtyDiagrams: Boolean(defaults.redrawDirtyDiagrams),
        tags: Boolean(defaults.tags),
        answer: Boolean(defaults.answer),
        analysis: Boolean(defaults.analysis),
      })
      const [busy, setBusy] = useState(false)
      const [status, setStatus] = useState('')
      const [statusError, setStatusError] = useState(false)
      const [visionFailDetail, setVisionFailDetail] = useState('')
      const [job, setJob] = useState(() => sessionStorage.getItem('qbank.lastIntake'))
      const [jobRunning, setJobRunning] = useState(false)
      const [elapsed, setElapsed] = useState(0)
      const [rows, setRows] = useState([])

      function pickImageFile(candidate) {
        if (!candidate) return
        if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(candidate.type)) {
          setStatusError(true)
          setStatus('仅支持 PNG、JPEG、WebP 或 GIF 图片格式。')
          return
        }
        if (candidate.size > 8 * 1024 * 1024) {
          setStatusError(true)
          setStatus('照片须小于 8 MB。')
          return
        }
        setStatusError(false)
        setStatus('')
        if (scanningUrl) {
          URL.revokeObjectURL(scanningUrl)
          setScanningUrl('')
        }
        setFile(candidate)
      }

      useEffect(() => {
        function onPaste(event) {
          const items = event.clipboardData?.items
          if (!items) return
          for (const item of items) {
            if (item.type && item.type.startsWith('image/')) {
              const pasted = item.getAsFile()
              if (pasted) {
                event.preventDefault()
                pickImageFile(pasted)
                break
              }
            }
          }
        }
        window.addEventListener('paste', onPaste)
        return () => window.removeEventListener('paste', onPaste)
      }, [scanningUrl])

      useEffect(() => {
        if (!busy && !jobRunning) { setElapsed(0); return }
        setElapsed(0)
        const id = setInterval(() => setElapsed(s => s + 1), 1000)
        return () => clearInterval(id)
      }, [busy, jobRunning])

      useEffect(() => {
        if (!job) return
        let active = true
        let timer
        setJobRunning(true)
        async function poll() {
          try {
            const result = await api('intakeStatus', { sessionId: job })
            if (!active) return
            if (result.rows.length || result.ended) {
              setJobRunning(false)
              setRows(result.rows)
              if (result.visionError && !result.rows.length) {
                setStatusError(true)
                setVisionFailDetail(result.sessionError || result.assistantText || '当前模型返回无法识别图片，请在上方切换支持识图的模型后重试。')
                setStatus('当前模型未能识别图片，请切换模型后重新发送。')
                return
              }
              if (result.sessionError && !result.rows.length) {
                setStatusError(true)
                setStatus('模型调用失败：' + result.sessionError)
                return
              }
              setStatusError(false)
              setVisionFailDetail('')
              setStatus(result.rows.length
                ? '已处理 ' + result.rows.length + ' 道题，点击下方条目可查看或核对。'
                : '模型已回复，本次尚无新入库记录（可能已存在重复题），可在左侧「题库登记 · 录题」工作区查看详情。')
              if (result.rows.length && onSaved) onSaved()
              return
            }
          } catch { if (!active) return }
          timer = setTimeout(poll, 1600)
        }
        poll()
        return () => { active = false; clearTimeout(timer) }
      }, [job])

      useEffect(() => {
        if (!file) { setUrl(''); return }
        const preview = URL.createObjectURL(file)
        setUrl(preview)
        return () => URL.revokeObjectURL(preview)
      }, [file])

      useEffect(() => () => {
        if (scanningUrl) URL.revokeObjectURL(scanningUrl)
      }, [scanningUrl])

      const scopeReady = scopeMode === 'auto' || Boolean(chapterId)
      const studentReady = !enableErrorNotebook || !studentLink.enabled || Boolean(studentLink.studentId)
      const canSubmit = Boolean(scopeReady && studentReady && file && !busy && (!partial || numbers.trim()))
      const isWaiting = busy || jobRunning

      async function submit(event) {
        if (event) event.preventDefault()
        if (!canSubmit) return
        setBusy(true)
        setStatusError(false)
        setVisionFailDetail('')
        setStatus('正在提交照片并等待模型识别…')
        const holdPreview = URL.createObjectURL(file)
        if (scanningUrl) URL.revokeObjectURL(scanningUrl)
        setScanningUrl(holdPreview)
        try {
          if (file.size > 8 * 1024 * 1024) throw new Error('照片须小于 8 MB。')
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result.split(',')[1])
            reader.onerror = () => reject(new Error('照片读取失败。'))
            reader.readAsDataURL(file)
          })
          const result = await api('intake', {
            ...options,
            scopeMode,
            chapter: scopeMode === 'manual' ? chapterId : null,
            numbers: partial ? numbers : '',
            note: note.trim(),
            ...(enableErrorNotebook && studentLink.enabled && studentLink.studentId ? {
              studentId: studentLink.studentId,
              examLabel: studentLink.examLabel.trim(),
              onlyWrong: studentLink.onlyWrong !== false,
            } : {}),
            photo: { mediaType: file.type, name: file.name, data },
          })
          setRows([])
          sessionStorage.setItem('qbank.lastIntake', result.sessionId)
          setJob(result.sessionId)
          setJobRunning(true)
          setStatus('已发送至「题库登记 · 录题」工作区（' + result.title + '），等待模型查重并入库…')
          setFile(null)
          setNote('')
          if (fileInput.current) fileInput.current.value = ''
        } catch (error) {
          setStatusError(true)
          setStatus(error.message)
          if (/不支持.*图|无法.*图|识图|image|vision/i.test(error.message)) {
            setVisionFailDetail(error.message)
          }
          setJobRunning(false)
        } finally {
          setBusy(false)
        }
      }

      const activeStep = rows.length ? 4 : isWaiting ? 3 : file ? 2 : scopeReady ? 1 : 0
      const steps = [scopeMode === 'auto' ? 'AI 自动归类' : '选择章节', '截图 / 上传', '查重识别', '校对入库']
      const displayPreviewUrl = url || (isWaiting ? scanningUrl : '')

      return h('section', { className: 'nb-intake-shell', 'aria-label': '智能录题' },
        h('div', { className: 'nb-intake-scroll' },
          h('div', { className: 'nb-intake-container' },
            h('header', { className: 'nb-intake-hero' },
              h('div', { className: 'nb-hero-badge', 'aria-hidden': true }, h(Icon, { name: 'scan', size: 22 })),
              h('h2', null, '上传题目，开始智能录题'),
              h('p', null, '支持截图粘贴、拖拽或选择作业照片；自动查重、去手写干扰、提取公式并重绘干净配图')),

            visionFailDetail && h(VisionSwitchBar, {
              modelsInfo,
              onSwitchModel: async (p, m) => { await onSwitchModel(p, m); setVisionFailDetail(''); setStatusError(false); setStatus('') },
              busy,
              title: '模型返回无法识别图片，请切换模型后重试',
              detail: visionFailDetail,
            }),

            h('div', { className: 'nb-intake-bento' },
              h('div', {
                className: 'nb-dropzone' + (dragOver ? ' is-drag' : '') + (displayPreviewUrl ? ' has-image' : '') + (isWaiting ? ' is-scanning' : ''),
                onDragOver: event => { event.preventDefault(); setDragOver(true) },
                onDragLeave: () => setDragOver(false),
                onDrop: event => {
                  event.preventDefault()
                  setDragOver(false)
                  const dropped = event.dataTransfer?.files?.[0]
                  if (dropped) pickImageFile(dropped)
                },
                onClick: () => { if (!displayPreviewUrl && !isWaiting) fileInput.current?.click() },
              },
              h('input', {
                ref: fileInput,
                type: 'file',
                'aria-label': '作业照片',
                accept: 'image/jpeg,image/png,image/webp,image/gif',
                className: 'nb-visually-hidden',
                onChange: e => pickImageFile(e.target.files[0] || null),
              }),

              isWaiting
                ? h('div', { className: 'nb-scan-stage', role: 'status', 'aria-live': 'polite' },
                  h('div', { className: 'nb-scan-frame' },
                    displayPreviewUrl && h('img', { src: displayPreviewUrl, alt: '正在识别的照片' }),
                    h('div', { className: 'nb-scan-beam', 'aria-hidden': true }),
                    h('div', { className: 'nb-scan-overlay' },
                      h('div', { className: 'nb-scan-pill' },
                        h(Spinner, { size: 18 }),
                        h('div', { className: 'nb-scan-copy' },
                          h('strong', null, busy ? '正在发送作业照片…' : 'AI 正在识别并查重入库…'),
                          h('span', null,
                            (scopeMode === 'auto' ? '提取公式附图、按章节查重并自动归类' : '提取公式附图、查重并写入目标章节'),
                            elapsed > 0 ? ' · 已用时 ' + elapsed + 's' : ''))))),
                  h('div', { className: 'nb-drop-bar' },
                    h('div', { className: 'nb-drop-filemeta' },
                      h('span', { className: 'nb-pulse-dot' }),
                      h('span', { className: 'nb-drop-filename' }, '等待模型返回结构化结果…')),
                    btn('上传下一张', e => { e.stopPropagation(); fileInput.current?.click() }, { className: 'nb-btn-soft nb-btn-sm' })))

                : url
                  ? h('div', { className: 'nb-drop-preview' },
                    h('div', { className: 'nb-drop-img-frame' },
                      h('img', { src: url, alt: '待录入照片' })),
                    h('div', { className: 'nb-drop-bar' },
                      h('div', { className: 'nb-drop-filemeta' },
                        h(Icon, { name: 'image', size: 15 }),
                        h('span', { className: 'nb-drop-filename' }, file?.name || '粘贴的截图'),
                        file?.size ? h('small', null, formatSize(file.size)) : null),
                      h('div', { className: 'nb-drop-actions' },
                        btn('更换图片', e => { e.stopPropagation(); fileInput.current?.click() }, { className: 'nb-btn-soft nb-btn-sm' }),
                        btn('清除', e => {
                          e.stopPropagation()
                          setFile(null)
                          if (fileInput.current) fileInput.current.value = ''
                        }, { className: 'nb-ghost-btn nb-btn-sm' }))))
                  : h('div', { className: 'nb-drop-empty' },
                    h('div', { className: 'nb-drop-icon' }, h(Icon, { name: 'image', size: 26 })),
                    h('strong', { className: 'nb-drop-title' }, '拖拽截图到此处，或点击选择图片'),
                    h('p', { className: 'nb-drop-kbd' },
                      '支持 ', h('kbd', null, 'Ctrl'), ' / ', h('kbd', null, '⌘'), ' + ', h('kbd', null, 'V'), ' 直接粘贴截图'),
                    h('div', { className: 'nb-drop-caps' },
                      h('span', null, h(Icon, { name: 'upload', size: 12 }), '点击选择'),
                      h('span', { className: 'nb-cap-dot' }, '·'),
                      h('span', null, h(Icon, { name: 'paste', size: 12 }), '粘贴截图'),
                      h('span', { className: 'nb-cap-dot' }, '·'),
                      h('span', null, h(Icon, { name: 'crop', size: 12 }), '自动裁图')))),

              h('div', { className: 'nb-intake-side' },
                h('div', { className: 'nb-card nb-scope-card' },
                  h('div', { className: 'nb-card-head' },
                    h('div', { className: 'nb-card-title' }, h(Icon, { name: 'folder', size: 15 }), h('h3', null, '收录范围')),
                    h('div', { className: 'nb-seg-group', role: 'group', 'aria-label': '章节归属方式' },
                      btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 12 }), 'AI 判断'),
                        () => { userTouchedMode.current = true; setScopeMode('auto') },
                        { 'aria-pressed': scopeMode === 'auto' }),
                      btn('手动指定',
                        () => { userTouchedMode.current = true; setScopeMode('manual') },
                        { 'aria-pressed': scopeMode === 'manual' }))),

                  scopeMode === 'auto'
                    ? h('div', { className: 'nb-auto-box' },
                      h('div', { className: 'nb-auto-lead' },
                        h('span', { className: 'nb-auto-ico' }, h(Icon, { name: 'sparkles', size: 15 })),
                        h('div', null,
                          h('strong', null, 'AI 自动匹配所属章节'),
                          h('p', null, allChapters.length
                            ? '将对照现有 ' + allChapters.length + ' 个章节自动归类并查重；无对应章节则存入「未归类」。'
                            : '当前尚未建立章节目录，可直接存入「未归类」，也可先让 AI 一句话建目录。'))),
                      !allChapters.length && btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 12 }), '让 AI 口语化建目录'),
                        create, { className: 'nb-link-btn nb-auto-create-link' }))
                    : !allChapters.length
                      ? h('div', { className: 'nb-scope-empty' },
                        h('p', null, '还没有可用的学科与章节目录，可以让 AI 一句话帮你建好。'),
                        btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 13 }), '让 AI 帮我建目录'), create, { className: 'nb-primary nb-btn-sm' }))
                      : h('div', { className: 'nb-scope-fields' },
                        h('div', { className: 'nb-manual-top' },
                          h('span', { className: 'nb-label-text' }, '学科课程', h('em', { className: 'nb-req' }, '*')),
                          btn(h(Fragment, null, h(Icon, { name: 'plus', size: 12 }), '新建目录'), create, { className: 'nb-link-btn' })),
                        h('select', {
                          'aria-label': '学科课程',
                          value: subjectId,
                          onChange: e => setSubjectId(choose(e)),
                        }, subjects.map(s => h('option', { key: s.id, value: s.id }, s.name))),
                        h('div', { className: 'nb-scope-row2' },
                          fieldLabel('教材', h('select', {
                            'aria-label': '教材',
                            value: bookId,
                            onChange: e => setBookId(choose(e)),
                          }, booksForSubject.length
                            ? booksForSubject.map(b => h('option', { key: b.id, value: b.id }, b.name))
                            : h('option', { value: '' }, '暂无教材'))),
                          fieldLabel('收录章节', h('select', {
                            'aria-label': '收录章节',
                            required: true,
                            value: chapterId,
                            onChange: e => setChapterId(choose(e)),
                          }, chaptersForBook.length
                            ? chaptersForBook.map(c => h('option', { key: c.id, value: c.id }, c.name))
                            : h('option', { value: '' }, '暂无章节'))))),

                  h('div', { className: 'nb-range-block' },
                    h('div', { className: 'nb-range-row' },
                      h('span', { className: 'nb-label-text' }, '题号范围'),
                      h('div', { className: 'nb-seg-group' },
                        btn('整页题目', () => setPartial(false), { 'aria-pressed': !partial }),
                        btn('指定题号', () => setPartial(true), { 'aria-pressed': partial }))),
                    partial && h('input', {
                      type: 'text',
                      'aria-label': '要收录的题号',
                      value: numbers,
                      placeholder: '输入原卷题号，例如 3，5',
                      onChange: e => setNumbers(choose(e)),
                    }))),

                enableErrorNotebook && mistakesExt?.IntakeStudentPanel && h(mistakesExt.IntakeStudentPanel, {
                  value: studentLink,
                  onChange: setStudentLink,
                  onQuickCreateDone: onSaved,
                }),

                (status || rows.length > 0 || isWaiting)
                  ? h('div', { className: 'nb-card nb-status-card' + (statusError ? ' is-error' : '') },
                    h('div', { className: 'nb-card-head' },
                      h('div', { className: 'nb-card-title' },
                        isWaiting
                          ? h(Spinner, { size: 15 })
                          : h(Icon, { name: statusError ? 'alert' : 'check', size: 15 }),
                        h('h3', null, isWaiting ? '等待模型回复' : statusError ? '发送遇到问题' : '本次识别结果')),
                      !isWaiting && btn('关闭', () => {
                        setStatus('')
                        setStatusError(false)
                        setRows([])
                        sessionStorage.removeItem('qbank.lastIntake')
                        setJob(null)
                      }, { className: 'nb-link-btn' })),
                    status && h('p', { role: statusError ? 'alert' : 'status', className: 'nb-status-text' }, status),
                    isWaiting && h('div', { className: 'nb-loading-bar', 'aria-hidden': true }, h('span')),
                    rows.length > 0 && h('div', { className: 'nb-intake-results' },
                      rows.map(row => btn(h(Fragment, null,
                        h('span', { className: 'nb-res-main' },
                          h('strong', null, row.code ? row.code + ' ' + (row.title || row.stem || '已收录题目') : (row.title || row.stem || '已收录题目')),
                          h('span', { className: 'nb-res-sub' },
                            h('span', { className: 'nb-ch-pill' }, row.chapterName || '未归类'),
                            row.review && h('span', { className: 'nb-badge nb-badge-amber' }, '待核对'))),
                        h('span', { className: 'nb-res-go' }, row.review ? '去核对' : '查看', h(Icon, { name: 'chevronRight', size: 14 }))),
                      () => browse(row.id), { key: row.id, className: 'nb-res-row' }))))
                  : h('div', { className: 'nb-card nb-tips-card' },
                    h('div', { className: 'nb-card-head' },
                      h('div', { className: 'nb-card-title nb-tips-title' }, h(Icon, { name: 'bulb', size: 15 }), h('h3', null, '识别小贴士'))),
                    h('ul', { className: 'nb-tips-list' },
                      h('li', null, h(Icon, { name: 'sparkles', size: 14 }), h('span', null, '自动按章节与知识点查重，相同题目自动合并来源')),
                      h('li', null, h(Icon, { name: 'crop', size: 14 }), h('span', null, '只框选题目区域，避开页眉页脚与无关涂鸦')),
                      h('li', null, h(Icon, { name: 'paste', size: 14 }), h('span', null, '直接按 Ctrl+V 即可粘贴截图，无需先保存文件')),
                      h('li', null, h(Icon, { name: 'folder', size: 14 }), h('span', null, '也可在任意对话中直接让 AI 帮你建目录、整理未归类题目')))))),

            h('ol', { className: 'nb-stepper', 'aria-label': '录题步骤' },
              steps.map((step, idx) => {
                const n = idx + 1
                const done = activeStep >= n && !(n === 3 && isWaiting)
                const spinning = n === 3 && isWaiting
                const current = activeStep === idx || spinning
                return h(Fragment, { key: step },
                  h('li', { className: 'nb-step' + (done ? ' is-done' : '') + (current ? ' is-current' : '') },
                    h('span', { className: 'nb-step-num' },
                      spinning ? h(Spinner, { size: 11 }) : done ? h(Icon, { name: 'check', size: 11 }) : n),
                    h('span', { className: 'nb-step-label' }, step)),
                  idx < steps.length - 1 && h('li', { className: 'nb-step-line' + (done ? ' is-done' : ''), 'aria-hidden': true }))
              })))),

        h('div', { className: 'nb-composer-dock' },
          h('form', { className: 'nb-composer', onSubmit: submit },
            h('div', { className: 'nb-composer-top' },
              h('textarea', {
                rows: 1,
                value: note,
                maxLength: 1000,
                placeholder: '补充说明或描述特殊要求（如：只收几何证明题，保留配图，可留空直接发送）',
                'aria-label': '补充说明',
                onChange: e => setNote(choose(e)),
                onKeyDown: e => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && canSubmit) {
                    e.preventDefault()
                    submit()
                  }
                },
              }),
              h('button', {
                type: 'submit',
                className: 'nb-send-btn',
                disabled: !canSubmit,
                title: canSubmit ? '发送录题 (Ctrl + Enter)' : (file ? '请先选择目标章节' : '请先上传或粘贴作业照片'),
                'aria-label': busy ? '正在发送…' : '发送录题',
              }, busy ? h(Spinner, { size: 16, className: 'nb-spinner-inv' }) : h(Icon, { name: 'send', size: 16 }))),
            h('div', { className: 'nb-composer-bar' },
              h('div', { className: 'nb-composer-switches' },
                [['figures', '保留附图'], ['redrawDirtyDiagrams', '辅助线重绘'], ['tags', '推荐知识点'], ['answer', '生成答案'], ['analysis', '生成解析']].map(([k, title]) =>
                  h(Switch, {
                    key: k,
                    label: title,
                    checked: options[k],
                    disabled: busy,
                    onChange: checked => setOptions(prev => ({ ...prev, [k]: checked })),
                  }))),
              h('span', { className: 'nb-composer-shortcut' },
                h('kbd', null, 'Ctrl'), ' + ', h('kbd', null, 'Enter'), ' 发送'))),
          h('p', { className: 'nb-composer-foot' },
            h(Icon, { name: 'shield', size: 12 }),
            '题目与原图保存在本机 SQLite，识别会话留存于「题库登记 · 录题」工作区')))
    }

    /* ---------------- Duplicate Detection Sheet ---------------- */
    function DuplicateSheet({ scope, close, openQuestion, onChanged }) {
      const [groups, setGroups] = useState(null)
      const [busyId, setBusyId] = useState('')
      const [err, setErr] = useState('')

      async function load() {
        setErr('')
        try {
          const data = await api('duplicates', {
            uncategorized: scope.uncategorized,
            subject: scope.uncategorized || scope.chapter || scope.book ? null : scope.subject,
            book: scope.uncategorized || scope.chapter ? null : scope.book,
            chapter: scope.uncategorized ? null : scope.chapter,
          })
          setGroups(data)
        } catch (e) { setErr(e.message) }
      }
      useEffect(() => { load() }, [])

      const [confirmId, setConfirmId] = useState('')

      async function remove(id) {
        setBusyId(id)
        try {
          await api('delete', { id })
          setConfirmId('')
          onChanged()
          await load()
        } catch (e) { setErr(e.message) }
        finally { setBusyId('') }
      }

      return h(Sheet, { title: '重复题检测', close, className: 'nb-dup-sheet' },
        err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
        !groups
          ? h('div', { className: 'nb-dup-loading' }, h(Spinner, { size: 18 }), h('span', null, '正在扫描当前范围内的题目…'))
          : groups.length === 0
            ? h('div', { className: 'nb-dup-empty' },
              h(Icon, { name: 'check', size: 22 }),
              h('strong', null, '未发现重复题目'),
              h('p', { className: 'nb-muted' }, '当前范围内的题干指纹与相似度均无冲突。'))
            : h('div', { className: 'nb-dup-groups' },
              h('p', { className: 'nb-muted' }, '共检测到 ' + groups.length + ' 组重复或高度相似的题目，建议保留解析与标签更完整的一条：'),
              groups.map((group, idx) => h('div', { key: group.key, className: 'nb-dup-group' },
                h('div', { className: 'nb-dup-group-head' },
                  h('strong', null, '第 ' + (idx + 1) + ' 组（' + group.items.length + ' 题）'),
                  h('span', { className: 'nb-badge ' + (group.exact ? 'nb-badge-amber' : 'nb-badge-ok') },
                    group.exact ? '完全相同' : '高度相似')),
                group.items.map(it => h('div', { key: it.id, className: 'nb-dup-item' },
                  h('div', { className: 'nb-dup-item-info' },
                    h('div', { className: 'nb-dup-item-meta' },
                      it.code && h('span', { className: 'nb-code-pill' }, it.code),
                      h('span', { className: 'nb-ch-pill' }, it.chapterLabel || '未归类'),
                      it.hasAnswer && h('span', { className: 'nb-ind is-ok' }, '有答案'),
                      it.hasAnalysis && h('span', { className: 'nb-ind is-ok' }, '有解析'),
                      it.figureCount > 0 && h('span', { className: 'nb-ind' }, '附图 ' + it.figureCount)),
                    h('p', { className: 'nb-dup-stem' }, it.title || it.stem)),
                  h('div', { className: 'nb-dup-item-acts' },
                    confirmId === it.id
                      ? h(Fragment, null,
                        btn('确认删除', () => remove(it.id), { className: 'nb-danger-btn nb-btn-sm', disabled: busyId === it.id }),
                        btn('取消', () => setConfirmId(''), { className: 'nb-ghost-btn nb-btn-sm', disabled: busyId === it.id }))
                      : h(Fragment, null,
                        btn('查看', () => { close(); openQuestion(it.id) }, { className: 'nb-btn-soft nb-btn-sm' }),
                        btn(h(Icon, { name: 'trash', size: 13 }), () => setConfirmId(it.id), {
                          className: 'nb-icon-btn-xs nb-danger-ico', disabled: busyId === it.id, title: '删除这条重复题', 'aria-label': '删除',
                        })))))))))
    }

    /* ---------------- Main Notebook Application ---------------- */
    function Notebook({ target, compact }) {
      const [view, setView] = useState(() => (target?.id ? '题库' : '录题'))
      const [overview, setOverview] = useState(null)
      const [modelsInfo, setModelsInfo] = useState(null)
      const [extTick, setExtTick] = useState(0)
      const emptyCart = { items: [], questionIds: [], totalCount: 0, totalScore: 0, byType: [] }
      const [bankCart, setBankCart] = useState({ ...emptyCart, bucket: 'bank' })
      const [mistakeCart, setMistakeCart] = useState({ ...emptyCart, bucket: 'mistake' })
      const [cartModalBucket, setCartModalBucket] = useState(null) // null | 'bank' | 'mistake'
      const [matrixPaperId, setMatrixPaperId] = useState(null)
      const [aiGenCtx, setAiGenCtx] = useState(null) // null | { kind: 'create' | 'variant', parentQuestion, cartBucket }
      const [intakeStudentId, setIntakeStudentId] = useState('')
      const [scope, setScope] = useState({ subject: null, book: null, chapter: null, uncategorized: false })
      const [collapsedBooks, setCollapsedBooks] = useState({})
      const [filter, setFilter] = useState('')
      const [filtersOpen, setFiltersOpen] = useState(false)
      const [reviewState, setReviewState] = useState('all')
      const [originFilter, setOriginFilter] = useState('all')
      const [sortMode, setSortMode] = useState('recent')
      const [tag, setTag] = useState('')
      const [qType, setQType] = useState('')
      const [hasAnswer, setHasAnswer] = useState('all')
      const [hasAnalysis, setHasAnalysis] = useState('all')
      const [hasTags, setHasTags] = useState('all')
      const [viewMode, setViewMode] = useState('card')
      const [page, setPage] = useState(0)
      const [listing, setListing] = useState(null)
      const [selected, setSelected] = useState(null)
      const [item, setItem] = useState(null)
      const [lightbox, setLightbox] = useState(null)
      const [dupOpen, setDupOpen] = useState(false)
      const [version, setVersion] = useState(0)
      const [detailVersion, setDetailVersion] = useState(0)
      const [form, setForm] = useState(null)
      const [restore, setRestore] = useState(null)
      const [confirmClearAll, setConfirmClearAll] = useState(false)
      const [feedback, setFeedback] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const [menu, setMenu] = useState(false)
      const loadRestore = useRef(null)
      const menuRef = useRef(null)

      const refresh = () => setVersion(n => n + 1)

      useEffect(() => {
        const onExt = () => setExtTick(n => n + 1)
        window.addEventListener('dsh-qbank-ext-ready', onExt)
        return () => window.removeEventListener('dsh-qbank-ext-ready', onExt)
      }, [])

      const extDeps = useMemo(() => ({
        React, h, Fragment, useEffect, useMemo, useRef, useState,
        api, base, btn, choose, fieldLabel, formatDate, imageUrl,
        Icon, Spinner, Switch, Sheet, ConfirmSheet, ActionMenu, MathText, Figure, SvgDiagram,
      }), [])

      const papersExt = useMemo(() => {
        const factory = window.__DSH_QBANK_EXT__?.papers
        return typeof factory === 'function' ? factory(extDeps) : null
      }, [extTick, extDeps])

      const mistakesExt = useMemo(() => {
        const factory = window.__DSH_QBANK_EXT__?.mistakes
        return typeof factory === 'function' ? factory(extDeps) : null
      }, [extTick, extDeps])

      const enableErrorNotebook = overview?.preferences?.enableErrorNotebook !== false
      const bankCartIds = useMemo(() => new Set(bankCart?.questionIds ?? []), [bankCart])
      const mistakeCartIds = useMemo(() => new Set(mistakeCart?.questionIds ?? []), [mistakeCart])

      useEffect(() => {
        if (!enableErrorNotebook && view === '错题本') setView('题库')
      }, [enableErrorNotebook, view])

      async function toggleCart(bucket, questionId, mistakeId = null) {
        setError('')
        const ids = bucket === 'mistake' ? mistakeCartIds : bankCartIds
        const setter = bucket === 'mistake' ? setMistakeCart : setBankCart
        try {
          const updated = ids.has(questionId)
            ? await api('cart.remove', { bucket, questionId })
            : await api('cart.add', { bucket, questionId, mistakeId })
          setter(updated)
        } catch (reason) { setError(reason.message) }
      }

      async function batchAddCart(bucket, entries, msg) {
        setError('')
        const setter = bucket === 'mistake' ? setMistakeCart : setBankCart
        try {
          const payload = Array.isArray(entries) && typeof entries[0] === 'string'
            ? { bucket, questionIds: entries }
            : { bucket, items: entries }
          const updated = await api('cart.add', payload)
          setter(updated)
          if (msg) setFeedback(msg)
        } catch (reason) { setError(reason.message) }
      }

      useEffect(() => {
        const watcher = setInterval(refresh, 4500)
        function visible() { if (!document.hidden) refresh() }
        document.addEventListener('visibilitychange', visible)
        window.addEventListener('dsh-qbank-saved', refresh)
        return () => {
          clearInterval(watcher)
          document.removeEventListener('visibilitychange', visible)
          window.removeEventListener('dsh-qbank-saved', refresh)
        }
      }, [])

      useEffect(() => {
        if (!menu) return
        function outside(e) {
          if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false)
        }
        document.addEventListener('pointerdown', outside)
        return () => document.removeEventListener('pointerdown', outside)
      }, [menu])

      useEffect(() => {
        if (target?.id) { setView('题库'); setSelected(target.id); setDetailVersion(n => n + 1) }
      }, [target?.id, target?.revision])

      useEffect(() => {
        const controller = new AbortController()
        api('overview', {}, controller.signal).then(setOverview).catch(reason => {
          if (reason.name !== 'AbortError') setError(reason.message)
        })
        api('models', {}, controller.signal).then(setModelsInfo).catch(() => {})
        api('cart.get', { bucket: 'bank' }, controller.signal).then(setBankCart).catch(() => {})
        api('cart.get', { bucket: 'mistake' }, controller.signal).then(setMistakeCart).catch(() => {})
        return () => controller.abort()
      }, [version])

      async function switchPluginModel(provider, modelId) {
        await mutate('preferences', { modelProvider: provider, modelId },
          provider && modelId ? '已切换题库登记默认模型为「' + modelId + '」。' : '已恢复跟随 DSH 全局默认模型。')
      }

      const folders = overview?.folders ?? []
      const subjects = useMemo(() => folders.filter(f => f.depth === 0), [folders])
      const booksInSubject = useMemo(() =>
        scope.subject ? folders.filter(f => f.depth === 1 && f.parent === scope.subject) : folders.filter(f => f.depth === 1),
      [folders, scope.subject])
      const chapters = useMemo(() => folders.filter(f => f.depth === 2), [folders])

      useEffect(() => {
        if (!overview) return
        const controller = new AbortController()
        const timer = setTimeout(() => api('list', {
          uncategorized: scope.uncategorized,
          subject: scope.uncategorized || scope.chapter || scope.book ? null : scope.subject,
          book: scope.uncategorized || scope.chapter ? null : scope.book,
          chapter: scope.uncategorized ? null : scope.chapter,
          q: filter,
          tag,
          type: qType,
          reviewState,
          origin: originFilter,
          sort: sortMode,
          minMistakes: sortMode === 'mistakes' ? 1 : 0,
          hasAnswer,
          hasAnalysis,
          hasTags,
          offset: page * 40,
        }, controller.signal).then(setListing).catch(reason => {
          if (reason.name !== 'AbortError') setError(reason.message)
        }), 110)
        return () => { clearTimeout(timer); controller.abort() }
      }, [Boolean(overview), scope, version, filter, tag, qType, reviewState, originFilter, sortMode, hasAnswer, hasAnalysis, hasTags, page])

      useEffect(() => {
        if (!selected) return
        const controller = new AbortController()
        api('question', { id: selected }, controller.signal).then(setItem).catch(reason => {
          if (reason.name !== 'AbortError') { setError(reason.message); setSelected(null) }
        })
        return () => controller.abort()
      }, [selected, detailVersion])

      async function mutate(action, data, message) {
        setError('')
        setFeedback('')
        setBusy(true)
        try {
          await api(action, data)
          setFeedback(message ?? '')
          refresh()
          return true
        } catch (reason) {
          setError(reason.message)
          return false
        } finally {
          setBusy(false)
        }
      }

      function selectAll() {
        setScope({ subject: null, book: null, chapter: null, uncategorized: false })
        setSelected(null); setTag(''); setQType(''); setPage(0)
      }
      function selectUncategorized() {
        setScope({ subject: null, book: null, chapter: null, uncategorized: true })
        setSelected(null); setTag(''); setQType(''); setPage(0)
      }
      function selectChapter(id) {
        if (!id) { selectAll(); return }
        setScope(ancestorsOf(folders, id))
        setSelected(null); setTag(''); setQType(''); setPage(0)
      }
      function selectSubject(id) {
        setScope({ subject: id || null, book: null, chapter: null, uncategorized: false })
        setSelected(null); setTag(''); setQType(''); setPage(0)
      }
      function selectBook(id) {
        const bk = id ? folders.find(f => f.id === id) : null
        setScope({ subject: bk ? bk.parent : scope.subject, book: id || null, chapter: null, uncategorized: false })
        setSelected(null); setTag(''); setQType(''); setPage(0)
      }

      function clearAllFilters() {
        setFilter(''); setReviewState('all'); setOriginFilter('all'); setSortMode('recent'); setTag(''); setQType('')
        setHasAnswer('all'); setHasAnalysis('all'); setHasTags('all'); setPage(0)
      }

      const countByChapter = useMemo(() => {
        const map = new Map()
        for (const c of overview?.counts ?? []) map.set(c.chapter ?? '__uncat__', c)
        return map
      }, [overview])

      const totalAll = useMemo(() => (overview?.counts ?? []).reduce((s, c) => s + c.total, 0), [overview])
      const uncatStat = countByChapter.get('__uncat__') ?? { total: 0, review: 0 }

      const scopeChapterIds = useMemo(() => {
        if (scope.uncategorized) return new Set(['__uncat__'])
        if (scope.chapter) return new Set([scope.chapter])
        if (scope.book) return new Set(chapters.filter(c => c.parent === scope.book).map(c => c.id))
        if (scope.subject) {
          const bIds = new Set(folders.filter(f => f.depth === 1 && f.parent === scope.subject).map(f => f.id))
          return new Set(chapters.filter(c => bIds.has(c.parent)).map(c => c.id))
        }
        return null
      }, [scope, folders, chapters])

      const scopeTotal = useMemo(() => {
        let sum = 0
        for (const c of overview?.counts ?? []) {
          const k = c.chapter ?? '__uncat__'
          if (!scopeChapterIds || scopeChapterIds.has(k)) sum += c.total
        }
        return sum
      }, [overview, scopeChapterIds])

      const scopePending = useMemo(() => {
        let sum = 0
        for (const c of overview?.counts ?? []) {
          const k = c.chapter ?? '__uncat__'
          if (!scopeChapterIds || scopeChapterIds.has(k)) sum += c.review
        }
        return sum
      }, [overview, scopeChapterIds])

      const activeFilterChips = useMemo(() => {
        const chips = []
        if (reviewState === 'pending') chips.push({ key: 'review', label: '待核对', clear: () => setReviewState('all') })
        if (reviewState === 'done') chips.push({ key: 'review', label: '已核对', clear: () => setReviewState('all') })
        if (qType) chips.push({ key: 'type', label: '题型：' + qType, clear: () => setQType('') })
        if (tag) chips.push({ key: 'tag', label: '知识点：' + tag, clear: () => setTag('') })
        if (hasAnswer === 'yes') chips.push({ key: 'ans', label: '有答案', clear: () => setHasAnswer('all') })
        if (hasAnswer === 'no') chips.push({ key: 'ans', label: '无答案', clear: () => setHasAnswer('all') })
        if (hasAnalysis === 'yes') chips.push({ key: 'ana', label: '有解析', clear: () => setHasAnalysis('all') })
        if (hasAnalysis === 'no') chips.push({ key: 'ana', label: '无解析', clear: () => setHasAnalysis('all') })
        if (hasTags === 'yes') chips.push({ key: 'htag', label: '有知识点', clear: () => setHasTags('all') })
        if (hasTags === 'no') chips.push({ key: 'htag', label: '无知识点', clear: () => setHasTags('all') })
        if (originFilter === 'ai_generated') chips.push({ key: 'orig', label: '仅 AI 生成题', clear: () => setOriginFilter('all') })
        if (originFilter === 'intake') chips.push({ key: 'orig', label: '仅录入原题', clear: () => setOriginFilter('all') })
        return chips
      }, [reviewState, originFilter, qType, tag, hasAnswer, hasAnalysis, hasTags])

      const scopeHeading = scope.uncategorized
        ? '未归类'
        : scope.chapter
          ? folders.find(f => f.id === scope.chapter)?.name
          : scope.book
            ? folders.find(f => f.id === scope.book)?.name
            : scope.subject
              ? folders.find(f => f.id === scope.subject)?.name
              : '全部题目'
      const scopeBreadcrumb = scope.uncategorized
        ? '尚未匹配到具体章节的题目'
        : scope.chapter
          ? pathFor(folders, scope.chapter).split(' / ').slice(0, -1).join(' / ')
          : scope.book
            ? folders.find(f => f.id === scope.subject)?.name || ''
            : ''

      async function download() {
        setBusy(true)
        setError('')
        try {
          const snapshot = await api('backup')
          const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot)], { type: 'application/json' }))
          const link = document.createElement('a')
          link.href = url
          link.download = '题库登记-' + new Date().toISOString().slice(0, 10) + '.json'
          link.click()
          setTimeout(() => URL.revokeObjectURL(url), 1000)
          setFeedback('题库备份已下载。')
        } catch (reason) { setError(reason.message) }
        finally { setBusy(false) }
      }

      /* Clean Unified Left Directory Sidebar */
      function renderDirectory() {
        const isAllActive = !scope.uncategorized && !scope.subject && !scope.book && !scope.chapter
        return h('div', { className: 'nb-dir-inner' },
          h('div', { className: 'nb-dir-head' },
            h('span', { className: 'nb-dir-heading' }, '教学目录'),
            btn(h(Fragment, null, h(Icon, { name: 'plus', size: 13 }), '新建'),
              () => setForm({ path: true }),
              { className: 'nb-link-btn', title: '口语化 AI 建目录或手动新建' })),

          h('div', { className: 'nb-dir-quick' },
            btn(h(Fragment, null,
              h('span', { className: 'nb-dir-item-l' }, h(Icon, { name: 'layers', size: 14 }), '全部题目'),
              h('small', { className: 'nb-dir-count' }, totalAll)),
            selectAll,
            { className: 'nb-dir-quick-btn' + (isAllActive ? ' is-active' : ''), 'aria-current': isAllActive ? 'true' : undefined }),

            btn(h(Fragment, null,
              h('span', { className: 'nb-dir-item-l' }, h(Icon, { name: 'inbox', size: 14 }), '未归类'),
              h('span', { className: 'nb-chapter-meta' },
                uncatStat.review > 0 && h('span', { className: 'nb-pending-dot', title: uncatStat.review + ' 道待核对' }),
                h('small', { className: 'nb-dir-count' }, uncatStat.total))),
            selectUncategorized,
            { className: 'nb-dir-quick-btn' + (scope.uncategorized ? ' is-active' : ''), 'aria-current': scope.uncategorized ? 'true' : undefined })),

          subjects.length > 0 && h('div', { className: 'nb-subject-strip', role: 'group', 'aria-label': '学科筛选' },
            btn('全部学科', () => selectSubject(null), {
              className: 'nb-sub-pill' + (!scope.subject && !scope.uncategorized ? ' is-active' : ''),
            }),
            subjects.map(sub => h('div', { key: sub.id, className: 'nb-sub-pill-wrap' + (scope.subject === sub.id ? ' is-active' : '') },
              btn(sub.name, () => selectSubject(sub.id), {
                className: 'nb-sub-pill' + (scope.subject === sub.id ? ' is-active' : ''),
              }),
              btn(h(Icon, { name: 'more', size: 11 }),
                e => { e.stopPropagation(); setForm({ id: sub.id, depth: 0, name: sub.name }) },
                { className: 'nb-sub-pill-more', title: '管理学科「' + sub.name + '」', 'aria-label': '管理' + sub.name })))),

          h('div', { className: 'nb-dir-scroll' },
            booksInSubject.length === 0
              ? h('div', { className: 'nb-dir-empty' },
                h('p', null, subjects.length ? '当前学科还没有教材章节' : '还没有教学目录'),
                btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 12 }), '让 AI 帮我建目录'),
                  () => setForm({ path: true }), { className: 'nb-link-btn' }))
              : booksInSubject.map(book => {
                const bookChapters = chapters.filter(c => c.parent === book.id)
                const isCollapsed = Boolean(collapsedBooks[book.id])
                const isBookActive = scope.book === book.id && !scope.chapter
                const bookTotal = bookChapters.reduce((sum, c) => sum + (countByChapter.get(c.id)?.total ?? 0), 0)
                return h('div', { key: book.id, className: 'nb-dir-group' },
                  h('div', { className: 'nb-dir-group-head' + (isBookActive ? ' is-active' : '') },
                    btn(h(Icon, { name: isCollapsed ? 'chevronRight' : 'chevronDown', size: 13 }),
                      () => setCollapsedBooks(prev => ({ ...prev, [book.id]: !prev[book.id] })),
                      { className: 'nb-dir-chev', 'aria-label': isCollapsed ? '展开' : '收起' }),
                    btn(h(Fragment, null,
                      h('span', { className: 'nb-dir-group-name' }, book.name),
                      bookTotal > 0 && h('small', { className: 'nb-group-count' }, bookTotal)),
                    () => selectBook(book.id),
                    { className: 'nb-dir-group-btn' }),
                    h('span', { className: 'nb-dir-hover-acts' },
                      btn(h(Icon, { name: 'plus', size: 12 }),
                        () => setForm({ parent: book.id, depth: 2 }),
                        { className: 'nb-icon-btn-xs', title: '添加章节', 'aria-label': '在' + book.name + '新建章节' }),
                      btn(h(Icon, { name: 'more', size: 12 }),
                        () => setForm({ id: book.id, depth: 1, name: book.name }),
                        { className: 'nb-icon-btn-xs', title: '重命名教材', 'aria-label': '重命名' + book.name }))),
                  !isCollapsed && h('ul', { className: 'nb-chapter-list is-indented' },
                    bookChapters.map(ch => {
                      const stat = countByChapter.get(ch.id)
                      const isActive = scope.chapter === ch.id
                      return h('li', { key: ch.id, className: 'nb-chapter-item' + (isActive ? ' is-active' : '') },
                        btn(h(Fragment, null,
                          h('span', { className: 'nb-chapter-name' }, ch.name),
                          h('span', { className: 'nb-chapter-meta' },
                            stat?.review > 0 && h('span', { className: 'nb-pending-dot', title: stat.review + ' 道待核对' }),
                            stat?.total ? h('small', null, stat.total) : null)),
                        () => selectChapter(ch.id),
                        { className: 'nb-chapter-btn', 'aria-current': isActive ? 'true' : undefined }),
                        h('span', { className: 'nb-dir-hover-acts' },
                          btn(h(Icon, { name: 'more', size: 12 }),
                            () => setForm({ id: ch.id, depth: 2, name: ch.name }),
                            { className: 'nb-icon-btn-xs', title: '重命名章节', 'aria-label': '重命名' + ch.name })))
                    }),
                    bookChapters.length === 0 && h('li', { className: 'nb-chapter-empty' }, '暂无章节')))
              })),

          h('div', { className: 'nb-dir-foot' },
            scope.book
              ? btn(h(Fragment, null, h(Icon, { name: 'plus', size: 14 }), '新建章节'),
                () => setForm({ parent: scope.book, depth: 2 }), { className: 'nb-dir-add-btn' })
              : btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 14 }), '新建教学目录'),
                () => setForm({ path: true }), { className: 'nb-dir-add-btn' })))
      }

      function renderCompactScopeBar() {
        const currentVal = scope.uncategorized ? '__uncat__' : (scope.chapter || '')
        return h('div', { className: 'nb-compact-scope' },
          h('select', {
            'aria-label': '筛选章节',
            value: currentVal,
            onChange: e => {
              const v = choose(e)
              if (v === '__uncat__') selectUncategorized()
              else selectChapter(v || null)
            },
          },
          h('option', { value: '' }, '全部题目（' + totalAll + '）'),
          h('option', { value: '__uncat__' }, '未归类（' + uncatStat.total + '）'),
          chapters.map(c => {
            const stat = countByChapter.get(c.id)
            return h('option', { key: c.id, value: c.id }, pathFor(folders, c.id) + (stat?.total ? ' (' + stat.total + ')' : ''))
          })),
          btn(h(Icon, { name: 'plus', size: 14 }), () => setForm({ path: true }), { className: 'nb-btn-soft nb-btn-sm', title: '新建教学目录', 'aria-label': '新建教学目录' }))
      }

      /* 仅带图形的题目才展示附图，且在题干下方换行显示；优先展示 AI 重绘纯净矢量图；不带图形的纯文字题列表不显示原图 */
      function renderQuestionFiguresRow(question, compactList = false) {
        const hasDiagrams = question.diagrams?.length > 0
        const hasFigures = Boolean(question.previewSource && question.figures?.length > 0)
        if (!hasDiagrams && !hasFigures) return null
        if (hasDiagrams) {
          return h('div', { className: compactList ? 'nb-list-figures-row' : 'nb-card-figures-row' },
            question.diagrams.slice(0, 3).map((diagram, idx) =>
              h('div', {
                key: idx,
                className: 'nb-fig-tile nb-fig-tile-svg',
                onClick: e => {
                  e.stopPropagation()
                  setLightbox({
                    title: (question.code ? question.code + ' · ' : '') + (diagram.caption || 'AI 重绘矢量图'),
                    svg: diagram.svg,
                    image: question.previewSource?.image,
                  })
                },
                title: '点击放大查看（可切回原图对照）',
              },
              h(SvgDiagram, { diagram, className: 'nb-card-svg' }),
              h('span', { className: 'nb-svg-badge' }, '矢量重绘'),
              h('span', { className: 'nb-media-zoom' }, h(Icon, { name: 'zoomIn', size: 12 })))))
        }
        const src = question.previewSource
        const rowHeight = compactList ? 68 : 88
        return h('div', { className: compactList ? 'nb-list-figures-row' : 'nb-card-figures-row' },
          question.figures.slice(0, 4).map((box, idx) =>
            h('div', {
              key: idx,
              className: 'nb-fig-tile',
              onClick: e => {
                e.stopPropagation()
                setLightbox({ title: (question.code ? question.code + ' · ' : '') + (question.title || '题目附图'), image: src.image, box, source: src })
              },
              title: '点击放大查看',
            },
            h(Figure, { box, source: src, fixedHeight: rowHeight, className: 'nb-card-fig' }),
            h('span', { className: 'nb-media-zoom' }, h(Icon, { name: 'zoomIn', size: 12 })))),
          question.figures.length > 4 && h('span', { className: 'nb-more-figs' }, '+' + (question.figures.length - 4) + ' 张附图'))
      }

      return h('div', { className: 'nb-root', 'data-compact': compact ? 'true' : 'false' },
        /* Unified Single Top Navigation Bar (Clean right actions: Refresh + Backup only!) */
        h('header', { className: 'nb-topbar' },
          h('div', { className: 'nb-brand' },
            h('span', { className: 'nb-brand-mark', 'aria-hidden': true }, h(Icon, { name: 'book', size: 15 })),
            h('h1', null, '题库登记')),

          h('nav', { className: 'nb-nav-pills', 'aria-label': '题库登记导航' },
            [
              ['录题', '智能录题'],
              ['题库', '题库'],
              ...(enableErrorNotebook ? [['错题本', '错题本']] : []),
              ['设置', '设置'],
            ].map(([id, text]) =>
              btn(text, () => { setView(id); if (id !== '题库') setSelected(null) },
                { key: id, className: 'nb-nav-pill', 'aria-current': view === id ? 'page' : undefined }))),

          h('div', { className: 'nb-top-right' },
            btn(h(Icon, { name: 'refresh', size: 15 }), refresh, { className: 'nb-icon-btn', title: '刷新题库', 'aria-label': '刷新题库' }),

            h('div', { className: 'nb-menu-wrap', ref: menuRef },
              btn(h(Fragment, null, h(Icon, { name: 'download', size: 14 }), h('span', { className: 'nb-hide-xs' }, '备份')),
                () => setMenu(!menu), { className: 'nb-btn-soft nb-btn-sm', 'aria-expanded': menu }),
              menu && h('div', { className: 'nb-menu' },
                btn(h(Fragment, null, h(Icon, { name: 'download', size: 14 }), '下载题库备份'),
                  () => { setMenu(false); download() }, { disabled: busy }),
                btn(h(Fragment, null, h(Icon, { name: 'upload', size: 14 }), '从备份恢复'),
                  () => { setMenu(false); loadRestore.current.click() }, { disabled: busy }))),

            h('input', {
              ref: loadRestore, type: 'file', accept: '.json,application/json', hidden: true,
              onChange: async event => {
                const file = event.currentTarget.files[0]
                event.currentTarget.value = ''
                if (!file) return
                if (file.size > 62 * 1024 * 1024) { setError('首版可恢复 62 MB 以内的备份。'); return }
                try {
                  const snapshot = JSON.parse(await file.text())
                  if (!['dsh-question-bank', 'dsh-error-notebook'].includes(snapshot.format) || ![1, 2].includes(snapshot.version) || !Array.isArray(snapshot.questions)) throw new Error()
                  setRestore({ name: file.name, snapshot })
                } catch { setError('请选择由题库登记导出的有效备份。') }
              },
            }))),

        error && h('div', { className: 'nb-banner nb-banner-error', role: 'alert' },
          h('span', null, h(Icon, { name: 'alert', size: 15 }), error),
          btn(h(Icon, { name: 'x', size: 14 }), () => setError(''), { className: 'nb-icon-btn-xs', 'aria-label': '关闭' })),
        feedback && h('div', { className: 'nb-banner nb-banner-ok', role: 'status' },
          h('span', null, h(Icon, { name: 'check', size: 15 }), feedback),
          btn(h(Icon, { name: 'x', size: 14 }), () => setFeedback(''), { className: 'nb-icon-btn-xs', 'aria-label': '关闭' })),

        !overview
          ? h('div', { className: 'nb-state-screen' },
            h('div', { className: 'nb-state-card' },
              h(Spinner, { size: 22 }),
              h('p', null, error ? '暂时无法打开题库' : '正在打开题库…')))
          : view === '设置'
            ? h('div', { className: 'nb-settings-shell' },
              h('div', { className: 'nb-settings-container' },
                h('header', { className: 'nb-settings-header' },
                  h('h2', null, '录题偏好与题库设置'),
                  h('p', null, '配置每次拍照录题的默认归类方式与生成选项，以及管理本机题库备份')),

                h('div', { className: 'nb-card nb-settings-card' },
                  h('div', { className: 'nb-card-head' },
                    h('div', { className: 'nb-card-title' }, h(Icon, { name: 'cpu', size: 15 }), h('h3', null, '默认识别模型')),
                    modelsInfo?.effective && visionBadge(modelsInfo.effective.supportsImage)),
                  h('div', { className: 'nb-setting-block' },
                    (() => {
                      const models = modelsInfo?.models ?? []
                      const grouped = new Map()
                      for (const m of models) {
                        if (!grouped.has(m.providerName)) grouped.set(m.providerName, [])
                        grouped.get(m.providerName).push(m)
                      }
                      const currentKey = overview.preferences.modelProvider && overview.preferences.modelId
                        ? overview.preferences.modelProvider + '::' + overview.preferences.modelId
                        : ''
                      const globalLabel = modelsInfo?.globalDefault
                        ? '跟随 DSH 全局默认（' + modelsInfo.globalDefault.model + '）'
                        : '跟随 DSH 全局默认'
                      return h('select', {
                        'aria-label': '题库登记默认模型',
                        value: currentKey,
                        disabled: busy,
                        onChange: e => {
                          const val = choose(e)
                          if (!val) { switchPluginModel('', ''); return }
                          const [provider, ...rest] = val.split('::')
                          switchPluginModel(provider, rest.join('::'))
                        },
                      },
                      h('option', { value: '' }, globalLabel),
                      [...grouped.entries()].map(([provName, list]) =>
                        h('optgroup', { key: provName, label: provName },
                          list.map(m => h('option', { key: m.provider + '::' + m.id, value: m.provider + '::' + m.id },
                            m.name + (m.supportsImage === true ? ' · 支持识图' : m.supportsImage === false ? ' · 仅文本（不支持图片）' : ''))))))
                    })(),
                    modelsInfo?.effective && h('p', { className: 'nb-muted' },
                      '当前生效：', h('strong', null, modelsInfo.effective.name),
                      '（', modelsInfo.effective.providerName, '，',
                      modelsInfo.effective.source === 'plugin' ? '题库登记专用配置，不影响 DSH 其他对话默认模型' : '跟随 DSH 全局默认',
                      '）。自定义模型可直接尝试发图，若模型不支持识图会在返回结果中提示切换。'))),

                h('div', { className: 'nb-card nb-settings-card' },
                  h('div', { className: 'nb-card-head' },
                    h('div', { className: 'nb-card-title' }, h(Icon, { name: 'sliders', size: 15 }), h('h3', null, '录题偏好'))),
                  [
                    ['autoChapter', '收录范围默认由 AI 自动判断章节', '开启后录题无需手动选章节，由模型按现有目录自动归类；无匹配章节自动存入「未归类」。录题时可随时切回手动指定'],
                    ['redrawDirtyDiagrams', '录题时自动尝试矢量重绘脏图（默认关闭）', '开启后仅在简单图形被手写涂鸦严重遮挡时由 AI 重绘 SVG；立体几何或干净原图建议保持关闭，优先使用原图精裁，需要时再在详情页手动点「AI 重绘配图」'],
                    ['tags', '自动推荐知识点', '识别题目时由模型自动标注相关知识点标签'],
                    ['answer', '自动生成参考答案', '入库时同步生成 AI 参考答案，可在详情页修改'],
                    ['analysis', '自动生成解题解析', '入库时同步生成解题思路，备课讲评按需展开'],
                  ].map(([setting, title, desc]) =>
                    h('div', { key: setting, className: 'nb-setting-row' },
                      h('div', { className: 'nb-setting-info' },
                        h('strong', null, title),
                        h('span', null, desc)),
                      h(Switch, {
                        checked: setting === 'autoChapter'
                          ? overview.preferences[setting] !== false
                          : Boolean(overview.preferences[setting]),
                        disabled: busy,
                        onChange: val => mutate('preferences', { [setting]: val }, '偏好已保存。'),
                      })))),

                h('div', { className: 'nb-card nb-settings-card' },
                  h('div', { className: 'nb-card-head' },
                    h('div', { className: 'nb-card-title' }, h(Icon, { name: 'users', size: 15 }), h('h3', null, '功能扩展'))),
                  h('div', { className: 'nb-setting-row' },
                    h('div', { className: 'nb-setting-info' },
                      h('strong', null, '启用「学生错题本」扩展模块'),
                      h('span', null, '开启后显示「错题本」导航、录题双轨学生关联、题库高频错题角标与按试卷批量点名登记；关闭仅隐藏入口，不删除已有错题数据')),
                    h(Switch, {
                      checked: overview.preferences.enableErrorNotebook !== false,
                      disabled: busy,
                      onChange: val => mutate('preferences', { enableErrorNotebook: val }, val ? '已启用学生错题本扩展。' : '已隐藏学生错题本扩展（保留原有数据）。'),
                    }))),

                h('div', { className: 'nb-card nb-settings-card' },
                  h('div', { className: 'nb-card-head' },
                    h('div', { className: 'nb-card-title' }, h(Icon, { name: 'shield', size: 15 }), h('h3', null, '本机数据与备份'))),
                  h('div', { className: 'nb-setting-block' },
                    h('p', { className: 'nb-muted' }, '题库与来源照片保存在本机 DSH 数据目录的 SQLite 中，支持完整导出与跨设备恢复（单文件 62 MB 以内）。所有题库登记工具均对其他对话开放，可随时在任意会话中让 AI 协助建目录、查重或整理试题。'),
                    h('div', { className: 'nb-actions nb-settings-data-acts' },
                      btn(h(Fragment, null, h(Icon, { name: 'download', size: 14 }), '导出 JSON 备份'), download, { className: 'nb-btn-soft', disabled: busy }),
                      btn(h(Fragment, null, h(Icon, { name: 'upload', size: 14 }), '从备份文件恢复'), () => loadRestore.current.click(), { className: 'nb-btn-soft', disabled: busy }),
                      btn(h(Fragment, null, h(Icon, { name: 'trash', size: 13 }), '清空题库'), () => setConfirmClearAll(true), { className: 'nb-quiet-danger nb-ml-auto', disabled: busy }))))))

            : view === '录题'
              ? h(Intake, {
                overview,
                defaults: overview.preferences,
                modelsInfo,
                onSwitchModel: switchPluginModel,
                initialChapter: scope.chapter || overview.preferences.chapter,
                initialStudentId: intakeStudentId,
                enableErrorNotebook,
                mistakesExt,
                create: () => setForm({ path: true }),
                browse: id => { setSelected(id); setView('题库') },
                onSaved: refresh,
              })

              : view === '错题本' && enableErrorNotebook && mistakesExt?.ErrorNotebookView
                ? h(mistakesExt.ErrorNotebookView, {
                  cartIds: mistakeCartIds,
                  onToggleCart: (qId, mId) => toggleCart('mistake', qId, mId),
                  onBatchAddCart: (entries, msg) => batchAddCart('mistake', entries, msg),
                  openQuestion: id => { setSelected(id); setView('题库') },
                  openLightbox: setLightbox,
                  goIntakeForStudent: sid => { setIntakeStudentId(sid); setView('录题') },
                  onOpenAiGen: q => setAiGenCtx({ kind: 'variant', parentQuestion: q, cartBucket: 'mistake' }),
                  onFeedback: setFeedback,
                  version,
                })

                /* Question Bank View */
              : h('div', { className: 'nb-bank-shell', 'data-detail': Boolean(selected) },
                h('aside', { className: 'nb-sidebar', 'aria-label': '教学目录' },
                  h('div', { className: 'nb-sidebar-wide' }, renderDirectory()),
                  h('div', { className: 'nb-sidebar-compact' }, renderCompactScopeBar())),

                h('main', { className: 'nb-canvas' },
                  selected
                    ? item?.id === selected
                      ? h(Detail, {
                        key: selected, item, folders, modelsInfo, onSwitchModel: switchPluginModel, busy, mutate,
                        inCart: bankCartIds.has(item.id),
                        onToggleCart: qId => toggleCart('bank', qId),
                        enableErrorNotebook,
                        mistakesExt,
                        onOpenAiGen: q => setAiGenCtx({ kind: 'variant', parentQuestion: q, cartBucket: 'bank' }),
                        onOpenQuestion: id => { setSelected(id); setDetailVersion(n => n + 1) },
                        onFeedback: setFeedback,
                        openLightbox: setLightbox,
                        onDeleted: () => { setSelected(null); refresh() },
                        close: () => setSelected(null), refresh: () => setDetailVersion(n => n + 1),
                      })
                      : h('div', { className: 'nb-empty-panel' }, h(Spinner, { size: 20 }), h('p', null, '正在打开题目…'))
                    : h('section', { className: 'nb-bank-main', 'aria-label': '题目列表' },
                      h('header', { className: 'nb-bank-header' },
                        h('div', { className: 'nb-bank-title-group' },
                          h('h2', null, scopeHeading),
                          h('span', { className: 'nb-count-pill' }, '共 ' + scopeTotal + ' 题'),
                          scopeBreadcrumb && h('span', { className: 'nb-bank-crumb' }, scopeBreadcrumb)),
                        h('div', { className: 'nb-bank-header-actions' },
                          btn(h(Fragment, null, h(Icon, { name: 'copy', size: 13 }), '重复题检测'),
                            () => setDupOpen(true), { className: 'nb-btn-soft nb-btn-sm nb-pill-btn' }),
                          btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 13 }), 'AI 出题'),
                            () => setAiGenCtx({ kind: 'create', parentQuestion: null, cartBucket: 'bank' }),
                            { className: 'nb-ai-gen-btn nb-btn-sm nb-pill-btn' }),
                          btn(h(Fragment, null, h(Icon, { name: 'plus', size: 14 }), '新增试题'),
                            () => setView('录题'), { className: 'nb-primary nb-btn-sm nb-pill-btn' }))),

                      h('div', { className: 'nb-card nb-filter-card' },
                        h('div', { className: 'nb-search-row' },
                          h('div', { className: 'nb-search-box' },
                            h(Icon, { name: 'search', size: 15, className: 'nb-search-ico' }),
                            h('input', {
                              type: 'search',
                              value: filter,
                              placeholder: '搜索编号（如 #001）、题干、知识点或章节…',
                              'aria-label': '搜索题目',
                              maxLength: 160,
                              onChange: event => { setFilter(choose(event)); setPage(0) },
                            }),
                            filter && btn(h(Icon, { name: 'x', size: 13 }), () => { setFilter(''); setPage(0) },
                              { className: 'nb-search-clear', 'aria-label': '清空搜索' })),
                          btn('搜索', refresh, { className: 'nb-primary nb-btn-sm nb-search-btn' }),
                          btn(h(Fragment, null,
                            h(Icon, { name: 'filter', size: 14 }),
                            '筛选',
                            activeFilterChips.length > 0 && h('span', { className: 'nb-filter-badge' }, activeFilterChips.length),
                            h(Icon, { name: filtersOpen ? 'chevronUp' : 'chevronDown', size: 14 })),
                          () => setFiltersOpen(!filtersOpen),
                          { className: 'nb-filter-toggle' + (filtersOpen ? ' is-open' : ''), 'aria-expanded': filtersOpen })),

                        activeFilterChips.length > 0 && h('div', { className: 'nb-active-chips' },
                          h('span', { className: 'nb-chips-label' }, '已筛选'),
                          activeFilterChips.map(chip => h('span', { key: chip.key, className: 'nb-chip' },
                            chip.label,
                            btn(h(Icon, { name: 'x', size: 11 }), () => { chip.clear(); setPage(0) }, { className: 'nb-chip-x', 'aria-label': '移除' + chip.label }))),
                          btn('清空', clearAllFilters, { className: 'nb-link-btn' })),

                        filtersOpen && h('div', { className: 'nb-filter-panel' },
                          h('div', { className: 'nb-filter-grid' },
                            h('div', { className: 'nb-filter-item' },
                              h('span', { className: 'nb-filter-label' }, '题型'),
                              h('select', { value: qType, 'aria-label': '题型筛选', onChange: e => { setQType(choose(e)); setPage(0) } },
                                h('option', { value: '' }, '全部题型'),
                                (listing?.types ?? []).map(t => h('option', { key: t, value: t }, t)))),

                            h('div', { className: 'nb-filter-item' },
                              h('span', { className: 'nb-filter-label' }, '知识点'),
                              h('select', { value: tag, 'aria-label': '知识点筛选', onChange: e => { setTag(choose(e)); setPage(0) } },
                                h('option', { value: '' }, '全部知识点'),
                                (listing?.tags ?? []).map(point => h('option', { key: point, value: point }, point)))),

                            h('div', { className: 'nb-filter-item' },
                              h('span', { className: 'nb-filter-label' }, '核对状态'),
                              h('div', { className: 'nb-seg-group' },
                                [['all', '全部'], ['pending', '待核对' + (scopePending ? ' ' + scopePending : '')], ['done', '已核对']].map(([v, l]) =>
                                  btn(l, () => { setReviewState(v); setPage(0) }, { key: v, 'aria-pressed': reviewState === v })))),

                            h('div', { className: 'nb-filter-item' },
                              h('span', { className: 'nb-filter-label' }, '答案'),
                              h('div', { className: 'nb-seg-group' },
                                [['all', '全部'], ['yes', '有答案'], ['no', '无答案']].map(([v, l]) =>
                                  btn(l, () => { setHasAnswer(v); setPage(0) }, { key: v, 'aria-pressed': hasAnswer === v })))),

                            h('div', { className: 'nb-filter-item' },
                              h('span', { className: 'nb-filter-label' }, '解析'),
                              h('div', { className: 'nb-seg-group' },
                                [['all', '全部'], ['yes', '有解析'], ['no', '无解析']].map(([v, l]) =>
                                  btn(l, () => { setHasAnalysis(v); setPage(0) }, { key: v, 'aria-pressed': hasAnalysis === v })))),

                            h('div', { className: 'nb-filter-item' },
                              h('span', { className: 'nb-filter-label' }, '题目来源'),
                              h('div', { className: 'nb-seg-group' },
                                [['all', '全部'], ['intake', '录入原题'], ['ai_generated', 'AI 生成']].map(([v, l]) =>
                                  btn(l, () => { setOriginFilter(v); setPage(0) }, { key: v, 'aria-pressed': originFilter === v })))),

                            h('div', { className: 'nb-filter-item' },
                              h('span', { className: 'nb-filter-label' }, '标签状态'),
                              h('div', { className: 'nb-seg-group' },
                                [['all', '全部'], ['yes', '有知识点'], ['no', '无知识点']].map(([v, l]) =>
                                  btn(l, () => { setHasTags(v); setPage(0) }, { key: v, 'aria-pressed': hasTags === v }))))))),

                      h('div', { className: 'nb-list-toolbar' },
                        h('div', { className: 'nb-toolbar-left' },
                          h('div', { className: 'nb-quick-tabs' },
                            btn('全部', () => { setReviewState('all'); setOriginFilter('all'); setSortMode('recent'); setPage(0) },
                              { 'aria-pressed': reviewState === 'all' && originFilter === 'all' && sortMode === 'recent' }),
                            btn(h(Fragment, null, '待核对', scopePending > 0 && h('span', { className: 'nb-tab-count' }, scopePending)),
                              () => { setReviewState('pending'); setOriginFilter('all'); setSortMode('recent'); setPage(0) },
                              { 'aria-pressed': reviewState === 'pending' && sortMode === 'recent' }),
                            btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 12 }), 'AI 生成'),
                              () => { setReviewState('all'); setOriginFilter('ai_generated'); setSortMode('recent'); setPage(0) },
                              { 'aria-pressed': originFilter === 'ai_generated' }),
                            enableErrorNotebook && btn('高频错题', () => { setReviewState('all'); setOriginFilter('all'); setSortMode('mistakes'); setPage(0) },
                              { 'aria-pressed': sortMode === 'mistakes' })),
                          listing?.questions?.length > 0 && btn(h(Fragment, null, h(Icon, { name: 'cart', size: 12 }), '本页进题篮'),
                            () => batchAddCart('bank', listing.questions.slice(0, 40).map(q => q.id), '已将当前页题目加入试题篮。'),
                            { className: 'nb-btn-soft nb-btn-sm' })),
                        h('div', { className: 'nb-view-switcher', role: 'group', 'aria-label': '视图模式' },
                          btn(h(Fragment, null, h(Icon, { name: 'grid', size: 13 }), '卡片模式'),
                            () => setViewMode('card'), { 'aria-pressed': viewMode === 'card' }),
                          btn(h(Fragment, null, h(Icon, { name: 'list', size: 13 }), '列表模式'),
                            () => setViewMode('list'), { 'aria-pressed': viewMode === 'list' }))),

                      !listing
                        ? h('div', { className: 'nb-empty-panel' }, h(Spinner, { size: 20 }), h('p', null, '正在读取题目…'))
                        : listing.questions.length
                          ? viewMode === 'card'
                            ? h('ol', { className: 'nb-q-cards' }, listing.questions.slice(0, 40).map(question => {
                              const chName = question.chapter ? (folders.find(f => f.id === question.chapter)?.name || '') : '未归类'
                              return h('li', { key: question.id },
                                h('article', {
                                  className: 'nb-card nb-q-card' + (question.origin === 'ai_generated' ? ' is-ai-gen' : ''),
                                  tabIndex: 0,
                                  role: 'button',
                                  'aria-label': (question.code ? question.code + ' ' : '') + (question.title || question.stem.slice(0, 40)),
                                  onClick: () => setSelected(question.id),
                                  onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(question.id) } },
                                },
                                h('div', { className: 'nb-q-card-head' },
                                  h('div', { className: 'nb-q-card-badges' },
                                    question.code && h('span', { className: 'nb-code-pill' }, question.code),
                                    question.origin === 'ai_generated' && h('span', { className: 'nb-ai-gen-pill' },
                                      h(Icon, { name: 'sparkles', size: 11 }),
                                      'AI 出题' + ({ easy: ' · 基础', same: ' · 变式', hard: ' · 拔高' }[question.difficulty] || '')),
                                    question.type && h('span', { className: 'nb-type-pill nb-type-accent' }, question.type),
                                    (!scope.chapter || !question.chapter) && h('span', {
                                      className: 'nb-ch-pill' + (!question.chapter ? ' is-uncat' : ''),
                                    }, chName),
                                    question.review && h('span', { className: 'nb-badge nb-badge-amber', title: question.review },
                                      h(Icon, { name: 'alert', size: 11 }), '待核对'),
                                    enableErrorNotebook && question.mistakeCount > 0 && h('span', { className: 'nb-badge nb-badge-amber', title: '已有 ' + question.mistakeCount + ' 位学生做错本题' },
                                      '错 ' + question.mistakeCount + ' 人')),
                                  h('div', { className: 'nb-card-head-acts' },
                                    btn(h(Fragment, null, h(Icon, { name: bankCartIds.has(question.id) ? 'check' : 'cart', size: 12 }), bankCartIds.has(question.id) ? '已在题篮' : '+ 题篮'),
                                      e => { e.stopPropagation(); toggleCart('bank', question.id) },
                                      { className: 'nb-cart-pill-btn' + (bankCartIds.has(question.id) ? ' is-in' : '') }),
                                    h('span', { className: 'nb-q-card-go' },
                                      question.review ? '去核对' : '查看详情', h(Icon, { name: 'chevronRight', size: 14 })))),
                                h('div', { className: 'nb-q-card-body' },
                                  question.title && h('h3', { className: 'nb-q-card-title' }, question.title),
                                  h(MathText, { value: question.stem, className: 'nb-q-card-stem' }),
                                  renderQuestionFiguresRow(question, false)),
                                h('div', { className: 'nb-q-card-foot' },
                                  h('div', { className: 'nb-q-card-tags' },
                                    question.tags.slice(0, 4).map(t => h('span', { key: t, className: 'nb-tag-chip' }, t))),
                                  h('div', { className: 'nb-q-card-indicators' },
                                    question.figureCount > 0 && h('span', { className: 'nb-ind' }, '附图 ' + question.figureCount),
                                    question.hasAnswer && h('span', { className: 'nb-ind is-ok' }, '有答案'),
                                    question.hasAnalysis && h('span', { className: 'nb-ind is-ok' }, '有解析'),
                                    question.created && h('span', { className: 'nb-ind-time' }, formatDate(question.created))))))
                            }))
                            : h('div', { className: 'nb-card nb-q-table-card' },
                              h('ol', { className: 'nb-q-list' }, listing.questions.slice(0, 40).map(question => {
                                const chName = question.chapter ? (folders.find(f => f.id === question.chapter)?.name || '') : '未归类'
                                return h('li', { key: question.id },
                                  h('div', {
                                    className: 'nb-q-row' + (question.origin === 'ai_generated' ? ' is-ai-gen' : ''),
                                    tabIndex: 0,
                                    role: 'button',
                                    onClick: () => setSelected(question.id),
                                    onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(question.id) } },
                                  },
                                  h('div', { className: 'nb-q-row-top' },
                                    question.code && h('span', { className: 'nb-code-pill' }, question.code),
                                    question.origin === 'ai_generated' && h('span', { className: 'nb-ai-gen-pill' }, h(Icon, { name: 'sparkles', size: 10 }), 'AI'),
                                    h('span', { className: 'nb-list-main' },
                                      h('strong', null, question.title || h(MathText, { value: question.stem.replace(/\s*\r?\n\s*/g, '  '), className: 'nb-list-math-inline' })),
                                      question.title && h(MathText, { value: question.stem.replace(/\s*\r?\n\s*/g, '  '), className: 'nb-list-sub nb-list-math-inline' })),
                                    h('span', { className: 'nb-list-meta' },
                                      question.type && h('span', { className: 'nb-type-pill nb-type-accent' }, question.type),
                                      !scope.chapter && h('span', { className: 'nb-ch-pill' + (!question.chapter ? ' is-uncat' : '') }, chName),
                                      question.tags.slice(0, 2).map(t => h('span', { key: t, className: 'nb-tag-chip' }, t))),
                                    enableErrorNotebook && question.mistakeCount > 0 && h('span', { className: 'nb-badge nb-badge-amber' }, '错 ' + question.mistakeCount + ' 人'),
                                    question.review && h('span', { className: 'nb-badge nb-badge-amber', title: question.review }, '待核对'),
                                    btn(h(Icon, { name: bankCartIds.has(question.id) ? 'check' : 'cart', size: 13 }),
                                      e => { e.stopPropagation(); toggleCart('bank', question.id) },
                                      {
                                        className: 'nb-icon-btn-xs nb-list-cart-btn' + (bankCartIds.has(question.id) ? ' is-in' : ''),
                                        title: bankCartIds.has(question.id) ? '移出试题篮' : '加入试题篮',
                                        'aria-label': bankCartIds.has(question.id) ? '移出试题篮' : '加入试题篮',
                                      }),
                                    h(Icon, { name: 'chevronRight', size: 15, className: 'nb-row-arrow' })),
                                  renderQuestionFiguresRow(question, true)))
                              })))
                          : h('div', { className: 'nb-empty-panel' },
                            h('div', { className: 'nb-empty-ico' }, h(Icon, { name: 'fileText', size: 28 })),
                            h('h3', null, filter || activeFilterChips.length ? '没有符合条件的题目' : '还没有收录题目'),
                            h('p', null, filter || activeFilterChips.length
                              ? '可以调整搜索关键词或清空筛选条件重试'
                              : '点击下方按钮上传或粘贴作业照片，即可自动识别入库'),
                            filter || activeFilterChips.length
                              ? btn('清空筛选', clearAllFilters, { className: 'nb-btn-soft' })
                              : btn(h(Fragment, null, h(Icon, { name: 'scan', size: 14 }), '去智能录题'),
                                () => setView('录题'), { className: 'nb-primary' })),

                      (page > 0 || listing?.questions.length > 40) && h('div', { className: 'nb-pagination' },
                        btn('上一页', () => setPage(c => c - 1), { className: 'nb-btn-soft nb-btn-sm', disabled: page === 0 }),
                        h('span', null, '第 ' + (page + 1) + ' 页'),
                        btn('下一页', () => setPage(c => c + 1), { className: 'nb-btn-soft nb-btn-sm', disabled: listing?.questions.length <= 40 }))))),

        /* Floating Paper Cart Button (Separated by Feature: Bank vs Mistake) */
        (view === '题库' || view === '错题本') && papersExt?.FloatingCartButton && h(papersExt.FloatingCartButton, {
          bucket: view === '错题本' ? 'mistake' : 'bank',
          count: view === '错题本' ? (mistakeCart?.totalCount ?? 0) : (bankCart?.totalCount ?? 0),
          onClick: () => setCartModalBucket(view === '错题本' ? 'mistake' : 'bank'),
        }),

        /* Paper Cart & Builder Modal */
        cartModalBucket && papersExt?.PaperBuilderSheet && h(papersExt.PaperBuilderSheet, {
          bucket: cartModalBucket,
          cart: cartModalBucket === 'mistake' ? mistakeCart : bankCart,
          onCartChanged: cartModalBucket === 'mistake' ? setMistakeCart : setBankCart,
          close: () => setCartModalBucket(null),
          openQuestion: id => { setSelected(id); setView('题库') },
          enableErrorNotebook,
          onOpenMatrix: pid => { setCartModalBucket(null); setMatrixPaperId(pid) },
          onFeedback: setFeedback,
        }),

        /* Paper Roll-Call Mistake Matrix Modal */
        matrixPaperId && enableErrorNotebook && mistakesExt?.PaperMatrixSheet && h(mistakesExt.PaperMatrixSheet, {
          paperId: matrixPaperId,
          close: () => setMatrixPaperId(null),
          onSaved: msg => { setFeedback(msg); refresh() },
        }),

        /* Dedicated AI Variant Sheet vs Free AI Create Sheet */
        aiGenCtx?.kind === 'variant' && aiGenCtx.parentQuestion && h(AiVariantSheet, {
          parentQuestion: aiGenCtx.parentQuestion,
          cartBucket: aiGenCtx.cartBucket || 'bank',
          availableTags: listing?.tags ?? [],
          close: () => setAiGenCtx(null),
          openQuestion: id => { setSelected(id); setView('题库'); setDetailVersion(n => n + 1) },
          openCart: () => setCartModalBucket(aiGenCtx.cartBucket || 'bank'),
          onDone: (cnt, addedToCart) => {
            setFeedback('AI 已生成 ' + cnt + ' 道变式题' + (addedToCart ? '并加入' + (aiGenCtx.cartBucket === 'mistake' ? '错题卷篮' : '试题篮') : '') + '。')
            refresh()
          },
        }),
        aiGenCtx?.kind === 'create' && h(AiCreateSheet, {
          folders,
          initialChapter: scope.chapter || overview?.preferences?.chapter || '',
          availableTags: listing?.tags ?? [],
          close: () => setAiGenCtx(null),
          openQuestion: id => { setSelected(id); setView('题库'); setDetailVersion(n => n + 1) },
          openCart: () => setCartModalBucket('bank'),
          onDone: (cnt, addedToCart) => {
            setFeedback('AI 已原创生成 ' + cnt + ' 道新题' + (addedToCart ? '并加入试题篮' : '') + '。')
            refresh()
          },
        }),

        /* Lightbox Modal */
        lightbox && h(LightboxDialog, { lightbox, close: () => setLightbox(null) }),

        /* Duplicate Detection Modal */
        dupOpen && h(DuplicateSheet, {
          scope,
          close: () => setDupOpen(false),
          openQuestion: id => { setSelected(id); setView('题库') },
          onChanged: refresh,
        }),

        /* Folder, Clear & Restore Dialogs */
        form && h(FolderEditor, {
          form, busy, close: () => setForm(null), mutate, selectChapter, setForm,
          onAiDone: msg => { setFeedback(msg); refresh() },
          onDeletedFolder: msg => { setFeedback(msg); selectAll(); refresh() },
        }),
        confirmClearAll && h(ConfirmSheet, {
          title: '清空题库',
          message: '确定清空所有学科目录、题目和图片吗？清空前会在本机 backups 目录自动保存一份快照备份。',
          confirmLabel: '确认清空',
          busy,
          close: () => setConfirmClearAll(false),
          onConfirm: async () => {
            if (await mutate('clearAll', { confirm: true }, '题库已清空（已在 backups 目录保留清空前备份）。')) {
              setConfirmClearAll(false); setSelected(null); selectAll(); clearAllFilters()
            }
          },
        }),
        restore && h(Sheet, { title: '恢复题库', close: () => setRestore(null) },
          h('p', { className: 'nb-sheet-lead' }, restore.name + ' · ' + restore.snapshot.questions.length + ' 道题'),
          h('p', { className: 'nb-muted' }, '恢复会替换当前题库，并先在本机 backups 目录保留一份恢复前的快照。'),
          h('div', { className: 'nb-actions' },
            btn('确认恢复', async () => {
              if (await mutate('restore', { confirm: true, snapshot: restore.snapshot }, '题库已恢复。')) {
                setRestore(null); setSelected(null); selectAll(); clearAllFilters()
              }
            }, { className: 'nb-primary', disabled: busy }),
            btn('取消', () => setRestore(null), { className: 'nb-ghost-btn' }))))
    }

    function LightboxDialog({ lightbox, close }) {
      const hasSvg = Boolean(lightbox.svg)
      const hasBox = Boolean(lightbox.box && lightbox.source)
      const hasImage = Boolean(lightbox.image)
      const [mode, setMode] = useState(hasSvg ? 'svg' : hasBox ? 'box' : 'full')
      return h(Sheet, { title: lightbox.title || '查看图片', close, className: 'nb-lightbox' },
        ((hasSvg && hasImage) || (hasBox && hasImage)) && h('div', { className: 'nb-lightbox-bar' },
          h('div', { className: 'nb-seg-group' },
            hasSvg && btn('AI 矢量重绘图', () => setMode('svg'), { 'aria-pressed': mode === 'svg' }),
            hasBox && btn('裁切附图', () => setMode('box'), { 'aria-pressed': mode === 'box' }),
            hasImage && btn('来源原图', () => setMode('full'), { 'aria-pressed': mode === 'full' }))),
        h('div', { className: 'nb-lightbox-body' },
          mode === 'svg' && hasSvg
            ? h('img', { src: svgDataUrl(lightbox.svg), alt: lightbox.title || 'AI 重绘矢量图', className: 'nb-lightbox-svg' })
            : mode === 'box' && hasBox
              ? h(Figure, { box: lightbox.box, source: lightbox.source, className: 'nb-lightbox-fig' })
              : h('img', { src: imageUrl(lightbox.image), alt: lightbox.title || '题目图片' })))
    }

    /* ---------------- Folder Editor with Conversational AI Builder & Subtle Delete ---------------- */
    function FolderEditor({ form, busy, close, mutate, selectChapter, setForm, onAiDone, onDeletedFolder }) {
      const canAi = Boolean(form.path)
      const [mode, setMode] = useState(canAi ? 'ai' : 'manual')
      const [instruction, setInstruction] = useState('')
      const [aiJob, setAiJob] = useState(null)
      const [values, setValues] = useState(() => ({ label: form.name ?? '', subject: '', book: '', chapter: '' }))
      const [saving, setSaving] = useState(false)
      const [confirmingDelete, setConfirmingDelete] = useState(false)
      const [issue, setIssue] = useState('')

      useEffect(() => {
        if (!aiJob) return
        let active = true
        let timer
        async function poll() {
          try {
            const res = await api('aiFoldersStatus', { sessionId: aiJob })
            if (!active) return
            if (res.ended) {
              setAiJob(null)
              setSaving(false)
              onAiDone('AI 已完成教学目录创建。')
              close()
              return
            }
          } catch (e) {
            if (!active) return
            setIssue(e.message)
            setAiJob(null)
            setSaving(false)
            return
          }
          timer = setTimeout(poll, 1400)
        }
        poll()
        return () => { active = false; clearTimeout(timer) }
      }, [aiJob])

      async function saveAi(event) {
        event.preventDefault()
        if (!instruction.trim()) return
        setIssue('')
        setSaving(true)
        try {
          const res = await api('aiFolders', { instruction: instruction.trim() })
          setAiJob(res.sessionId)
        } catch (reason) {
          setIssue(reason.message)
          setSaving(false)
        }
      }

      async function saveManual(event) {
        event.preventDefault()
        setIssue('')
        if (form.path) {
          setSaving(true)
          try {
            const chapter = await api('createPath', values)
            selectChapter(chapter.id)
            close()
            window.dispatchEvent(new Event('dsh-qbank-saved'))
          } catch (reason) { setIssue(reason.message) }
          finally { setSaving(false) }
          return
        }
        if (form.id) {
          if (await mutate('renameFolder', { id: form.id, name: values.label }, '目录已更新。')) close()
          return
        }
        setSaving(true)
        try {
          const node = await api('createFolder', { parent: form.parent, name: values.label })
          if (node.depth === 2) {
            selectChapter(node.id)
            close()
          } else {
            setValues(current => ({ ...current, label: '' }))
            setForm({ parent: node.id, depth: node.depth + 1 })
          }
          window.dispatchEvent(new Event('dsh-qbank-saved'))
        } catch (reason) { setIssue(reason.message) }
        finally { setSaving(false) }
      }

      async function doDeleteFolder() {
        setIssue('')
        setSaving(true)
        try {
          const res = await api('deleteFolder', { id: form.id })
          const extra = res.movedQuestions > 0 ? '，原有 ' + res.movedQuestions + ' 道题已自动移入「未归类」' : ''
          onDeletedFolder('已删除' + levels[form.depth] + '「' + form.name + '」' + extra + '。')
          close()
        } catch (reason) {
          setIssue(reason.message)
          setSaving(false)
        }
      }

      const fields = form.path ? [['subject', '学科'], ['book', '教材'], ['chapter', '章节']] : [['label', levels[form.depth]]]
      const title = form.path ? '新建教学目录' : (form.id ? '管理' : '新建') + levels[form.depth]
      const placeholders = { subject: '例如 初中数学', book: '例如 浙教版 · 七年级上册', chapter: '例如 第1章 有理数', label: '输入名称' }
      const examples = [
        '帮我建浙教版七年级上册数学目录，包括有理数、有理数的运算、实数、代数式、一元一次方程',
        '创建人教版八年级上册数学的完整章节目录',
        '建一个高一物理必修一目录，包含运动的描述、匀变速直线运动、相互作用、牛顿运动定律',
      ]

      return h(Sheet, { title, close, className: canAi ? 'nb-folder-sheet' : '' },
        canAi && h('div', { className: 'nb-folder-mode-bar' },
          h('div', { className: 'nb-seg-group' },
            btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 12 }), 'AI 口语化建目录'),
              () => setMode('ai'), { 'aria-pressed': mode === 'ai', disabled: saving }),
            btn('手动填写', () => setMode('manual'), { 'aria-pressed': mode === 'manual', disabled: saving }))),

        mode === 'ai'
          ? h('form', { className: 'nb-form', onSubmit: saveAi },
            h('p', { className: 'nb-muted' }, '直接用日常口语告诉 AI 你教的学科、教材版本和章节，AI 会自动帮你建好整套三级目录。'),
            fieldLabel('口语描述', h('textarea', {
              autoFocus: true,
              required: true,
              rows: 4,
              maxLength: 1200,
              disabled: saving,
              placeholder: '例如：帮我建浙教版七年级上册数学目录，包含有理数、实数、代数式、一元一次方程…',
              value: instruction,
              onChange: e => setInstruction(choose(e)),
            }), true),
            !saving && h('div', { className: 'nb-example-chips' },
              h('span', { className: 'nb-muted' }, '快捷示例：'),
              examples.map((ex, idx) => btn(ex.slice(0, 18) + '…', () => setInstruction(ex), { key: idx, className: 'nb-example-chip' }))),
            saving && h('div', { className: 'nb-ai-building', role: 'status' },
              h(Spinner, { size: 16 }),
              h('span', null, 'AI 正在生成并写入教学目录，请稍候…')),
            issue && h('p', { role: 'alert', className: 'nb-form-error' }, issue),
            h('div', { className: 'nb-actions' },
              h('button', { className: 'nb-primary', disabled: saving || !instruction.trim() },
                saving ? '正在创建目录…' : h(Fragment, null, h(Icon, { name: 'sparkles', size: 14 }), '让 AI 自动创建')),
              btn('取消', close, { className: 'nb-ghost-btn', disabled: saving })))
          : h('form', { className: 'nb-form', onSubmit: saveManual },
            fields.map(([field, name]) => h(Fragment, { key: field }, fieldLabel(name,
              h('input', {
                autoFocus: field === fields[0][0], required: true, maxLength: 120, placeholder: placeholders[field],
                value: values[field], onChange: event => setValues({ ...values, [field]: choose(event) }),
              }), true))),
            issue && h('p', { role: 'alert', className: 'nb-form-error' }, issue),
            confirmingDelete
              ? h('div', { className: 'nb-inline-confirm' },
                h('p', null, '确定删除' + levels[form.depth] + '「' + form.name + '」吗？其下子目录将一并移除，已有题目会自动移入「未归类」不会丢失。'),
                h('div', { className: 'nb-actions' },
                  btn('确认删除', doDeleteFolder, { className: 'nb-danger-btn nb-btn-sm', disabled: saving || busy }),
                  btn('取消', () => setConfirmingDelete(false), { className: 'nb-ghost-btn nb-btn-sm', disabled: saving })))
              : h('div', { className: 'nb-actions nb-folder-acts' },
                h('button', { className: 'nb-primary', disabled: saving || busy }, form.path ? '保存并选中章节' : '保存'),
                btn('取消', close, { className: 'nb-ghost-btn' }),
                form.id && btn(h(Fragment, null, h(Icon, { name: 'trash', size: 13 }), '删除此' + levels[form.depth]),
                  () => setConfirmingDelete(true), { className: 'nb-quiet-danger nb-ml-auto', disabled: saving || busy }))))
    }

    /* ---------------- Chat Tool Result Card ---------------- */
    function ResultCard({ owner, ctx }) {
      const { block, phase } = owner
      const rows = phase === 'result' && !block.isError ? block.meta?.questions : undefined
      useEffect(() => {
        if (Array.isArray(rows) && rows.length) window.dispatchEvent(new Event('dsh-qbank-saved'))
      }, [rows])
      if (!Array.isArray(rows) || !rows.length || rows.some(row => typeof row?.id !== 'string')) {
        const message = phase === 'result' ? block.content?.find(part => part.type === 'text')?.text : undefined
        return h('div', { className: 'nb-result', role: block.isError ? 'alert' : undefined },
          message || (phase === 'result' ? '请查看收录结果。' : '正在收录题目…'))
      }
      const pendingCount = rows.filter(row => row.review).length
      const dupCount = rows.filter(row => row.duplicate).length
      return h('div', { className: 'nb-result' },
        h('div', { className: 'nb-result-heading' },
          h('span', { className: 'nb-brand-mark nb-brand-mark-sm', 'aria-hidden': true }, h(Icon, { name: 'book', size: 13 })),
          h('strong', null, '已处理 ' + rows.length + ' 道题'),
          dupCount ? h('span', { className: 'nb-type-pill' }, dupCount + ' 道重复已合并') : null,
          pendingCount ? h('span', { className: 'nb-badge nb-badge-amber' }, pendingCount + ' 道待核对') : null),
        h('div', { className: 'nb-result-list' },
          rows.map(row => btn(h(Fragment, null,
            h('span', { className: 'nb-res-left' },
              row.code && h('span', { className: 'nb-code-pill' }, row.code),
              h('strong', null, row.title || '已收录题目'),
              row.chapterName && h('small', null, '· ' + row.chapterName)),
            h('span', { className: 'nb-res-go' }, row.review ? '去核对' : '查看', h(Icon, { name: 'chevronRight', size: 13 }))),
          () => ctx.sidebarRight.openTab(key, { params: { id: row.id } }),
          { key: row.id, className: 'nb-result-item', title: row.review || undefined }))))
    }

    function apply(ctx) {
      const css = document.createElement('link')
      css.rel = 'stylesheet'
      css.href = base + '/notebook.css'
      document.head.append(css)
      const math = document.createElement('script')
      math.src = base + '/katex.js'
      formulaReady = new Promise(resolve => {
        math.addEventListener('load', resolve, { once: true })
        math.addEventListener('error', resolve, { once: true })
      })
      document.head.append(math)
      const extScripts = ['/ext-papers.js', '/ext-mistakes.js'].map(path => {
        const s = document.createElement('script')
        s.src = base + path
        s.addEventListener('load', () => window.dispatchEvent(new Event('dsh-qbank-ext-ready')), { once: true })
        document.head.append(s)
        return s
      })
      ctx.on('dispose', () => { css.remove(); math.remove(); extScripts.forEach(s => s.remove()) })
      const slots = ctx.slots
      const slot = (name, config, view) => slots.inject(name, () => slots.register({ name, ...config }, view))
      ctx.effect(() => ctx.sidebarRightTabs.register({ id: key, kind: key, title: kind.title, guide: [{ ...kind, id: key }] }), '题库登记侧栏类型')
      slot('sidebar.right.pane.tab', { key }, function NotebookTab({ useTabInfo }) {
        const { tab } = useTabInfo()
        return h(Notebook, { compact: true, target: { id: tab.navigation?.params?.id, revision: tab.navigation?.revision } })
      })
      slot('sidebar.panellist', { id: key, order: 24, label: kind.title },
        () => h(Icon, { name: 'book', size: 16 }))
      slot('main', { key }, () => h(Notebook))
      slot('conversation.header.leading', { id: key, order: 35 }, () =>
        btn('题库登记', () => ctx.sidebarRight.openTab(key), { className: 'nb-chat-open', title: '打开题库登记侧栏' }))
      slot('tool.call.toolview', { key: 'qbank_save' }, owner => h(ResultCard, { owner, ctx }))
    }
    return { apply, inject: ['slots', 'sidebarRightTabs', 'sidebarRight'] }
  },
})
