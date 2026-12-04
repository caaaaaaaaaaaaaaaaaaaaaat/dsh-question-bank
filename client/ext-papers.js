(function () {
  window.__DSH_QBANK_EXT__ = window.__DSH_QBANK_EXT__ || {}

  window.__DSH_QBANK_EXT__.papers = function createPapersExtension(deps) {
    const {
      h, Fragment, useEffect, useMemo, useRef, useState,
      api, base, btn, choose, fieldLabel, formatDate,
      Icon, Spinner, Switch, Sheet, MathText,
    } = deps

    const MODE_LABELS = {
      blank: '空白作答卷',
      review: '错题回顾卷',
      teacher: '教师讲评卷',
    }

    const MODE_HINTS = {
      blank: '给学生考试/重做：仅印干净题干与配图，解答题自动留出作答空白区，适合线下打印测试。',
      review: '给学生复盘错题：在每道错题下方自动打印当时记录的错因与诊断，可选附学生原错解笔迹。',
      teacher: '给老师备课讲评：题头标注全班「错 N 人」高频提示，便于课堂集中讲评。',
    }

    const DIFF_LABELS = { easy: '基础', same: '同难', hard: '拔高' }

    async function downloadPdfFile(paper, setPdfBusy, setErr) {
      setErr('')
      setPdfBusy(true)
      try {
        const res = await fetch(base + '/paper-pdf?id=' + encodeURIComponent(paper.id))
        if (!res.ok) {
          let msg = 'PDF 生成失败，请尝试导出离线 HTML。'
          try { const body = await res.json(); if (body?.error) msg = body.error } catch {}
          throw new Error(msg)
        }
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = (paper.title || 'paper') + '.pdf'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 2000)
      } catch (e) {
        setErr(e.message)
      } finally {
        setPdfBusy(false)
      }
    }

    function PaperPreviewSheet({ paper, close }) {
      const [ready, setReady] = useState(false)
      const [pdfBusy, setPdfBusy] = useState(false)
      const [err, setErr] = useState('')

      useEffect(() => {
        function onMsg(event) {
          if (event?.data?.type === 'dsh-qbank-paper-ready') setReady(true)
        }
        window.addEventListener('message', onMsg)
        return () => window.removeEventListener('message', onMsg)
      }, [])

      function downloadHtml() {
        const link = document.createElement('a')
        link.href = base + '/paper-export?id=' + encodeURIComponent(paper.id)
        link.download = (paper.title || 'paper') + '.html'
        link.click()
      }

      return h(Sheet, { title: '试卷预览 · ' + paper.title, close, className: 'nb-paper-preview-sheet' },
        h('div', { className: 'nb-paper-preview-bar' },
          h('div', { className: 'nb-paper-preview-meta' },
            h('span', { className: 'nb-type-pill nb-type-accent' }, MODE_LABELS[paper.mode] || '练习卷'),
            h('span', { className: 'nb-muted' }, '共 ' + paper.totalCount + ' 题' + (paper.totalScore > 0 ? ' · 满分 ' + paper.totalScore + ' 分' : ''))),
          h('div', { className: 'nb-paper-preview-acts' },
            btn(h(Fragment, null, h(Icon, { name: 'download', size: 14 }), '导出 HTML'),
              downloadHtml, { className: 'nb-btn-soft nb-btn-sm', disabled: pdfBusy }),
            btn(pdfBusy
              ? h(Fragment, null, h(Spinner, { size: 13, className: 'nb-spinner-inv' }), '正在生成 PDF…')
              : h(Fragment, null, h(Icon, { name: 'printer', size: 14 }), '导出 PDF'),
            () => downloadPdfFile(paper, setPdfBusy, setErr),
            { className: 'nb-primary nb-btn-sm', disabled: pdfBusy }))),
        err && h('p', { role: 'alert', className: 'nb-form-error', style: { marginBottom: '8px' } }, err),
        h('div', { className: 'nb-paper-preview-frame-wrap' },
          !ready && h('div', { className: 'nb-paper-preview-loading' }, h(Spinner, { size: 18 }), h('span', null, '正在渲染公式与精裁配图…')),
          h('iframe', {
            title: paper.title,
            className: 'nb-paper-preview-frame',
            src: base + '/paper-print?id=' + encodeURIComponent(paper.id),
            onLoad: () => setReady(true),
          })))
    }

    function FloatingCartButton({ bucket = 'bank', count, onClick }) {
      const isMistake = bucket === 'mistake'
      const [bump, setBump] = useState(false)
      const prevCount = useRef(count)
      useEffect(() => {
        if (count > prevCount.current) {
          setBump(true)
          const t = setTimeout(() => setBump(false), 320)
          prevCount.current = count
          return () => clearTimeout(t)
        }
        prevCount.current = count
      }, [count])

      const label = isMistake ? '错题卷篮' : '试题篮'
      return h('button', {
        type: 'button',
        className: 'nb-cart-fab' + (isMistake ? ' is-mistake' : '') + (count > 0 ? ' has-items' : '') + (bump ? ' is-bump' : ''),
        onClick,
        title: count > 0 ? '打开' + label + '（已选 ' + count + ' 题）' : '打开' + label + '与历史记录',
        'aria-label': label + '，当前 ' + count + ' 题',
      },
      h(Icon, { name: 'cart', size: 17 }),
      h('span', { className: 'nb-cart-fab-label' }, label),
      count > 0 && h('span', { className: 'nb-cart-fab-badge' }, count))
    }

    function PaperBuilderSheet({
      bucket = 'bank',
      cart,
      onCartChanged,
      close,
      openQuestion,
      enableErrorNotebook,
      onOpenMatrix,
      onFeedback,
    }) {
      const isMistake = bucket === 'mistake'
      const [tab, setTab] = useState(() => (cart?.totalCount > 0 ? 'cart' : 'history'))
      const [papers, setPapers] = useState(null)
      const [busy, setBusy] = useState(false)
      const [pdfBusyId, setPdfBusyId] = useState('')
      const [err, setErr] = useState('')
      const [previewPaper, setPreviewPaper] = useState(null)
      const [confirmDeleteId, setConfirmDeleteId] = useState('')
      const [confirmClear, setConfirmClear] = useState(false)
      const [enableScoring, setEnableScoring] = useState(() => Boolean((cart?.totalScore || 0) > 0))
      const [dragIndex, setDragIndex] = useState(null)
      const [dropTarget, setDropTarget] = useState(null)

      const inferredStudent = useMemo(() => {
        const names = new Set((cart?.items ?? []).map(i => i.mistake?.studentName).filter(Boolean))
        return names.size === 1 ? [...names][0] : ''
      }, [cart])

      const [title, setTitle] = useState('')
      const [subtitle, setSubtitle] = useState('')
      const [mode, setMode] = useState(() => (isMistake ? 'review' : 'blank'))
      const [answerPosition, setAnswerPosition] = useState('none') // default: do not append answers/analysis
      const [blankSpace, setBlankSpace] = useState('medium')
      const [showStudentHeader, setShowStudentHeader] = useState(true)
      const [showCode, setShowCode] = useState(false)
      const [showTags, setShowTags] = useState(false)
      const [includeStudentWork, setIncludeStudentWork] = useState(false)
      const [clearAfterCreate, setClearAfterCreate] = useState(false)

      function switchMode(nextMode) {
        setMode(nextMode)
        if (nextMode === 'teacher') {
          setShowStudentHeader(false)
        } else {
          setShowStudentHeader(true)
        }
      }

      const defaultTitle = useMemo(() => {
        const dateStr = new Date().toISOString().slice(0, 10)
        if (isMistake) {
          return (inferredStudent ? inferredStudent + ' · ' : '') + '错题巩固卷（' + dateStr + '）'
        }
        return '专项练习卷 · ' + dateStr
      }, [isMistake, inferredStudent])

      async function loadPapers() {
        try {
          const list = await api('paper.list', { bucket })
          setPapers(list)
          if ((!cart || cart.totalCount === 0) && list.length === 0) setTab('cart')
        } catch (e) { setErr(e.message) }
      }

      useEffect(() => { loadPapers() }, [bucket])

      async function runCart(action, payload, msg) {
        setErr('')
        setBusy(true)
        try {
          const updated = await api(action, { bucket, ...payload })
          onCartChanged(updated)
          if (msg && onFeedback) onFeedback(msg)
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      async function moveItem(fromIndex, toIndex) {
        const list = cart?.items ?? []
        if (fromIndex === toIndex || toIndex < 0 || toIndex >= list.length) return
        const ids = list.map(i => i.questionId)
        const [moved] = ids.splice(fromIndex, 1)
        ids.splice(toIndex, 0, moved)
        await runCart('cart.reorder', { questionIds: ids })
      }

      async function toggleScoring(checked) {
        setEnableScoring(checked)
        if (!checked && (cart?.totalScore || 0) > 0) {
          const items = (cart?.items ?? []).map(i => ({ questionId: i.questionId, score: 0 }))
          if (items.length) await runCart('cart.update', { items })
        }
      }

      async function applyScoreByType(secType, rawVal) {
        const val = Number(rawVal)
        if (!Number.isFinite(val) || val < 0 || val > 1000) return
        const matched = (cart?.items ?? []).filter(i => (i.sectionName || i.question.type || '综合题') === secType)
        if (!matched.length) return
        await runCart('cart.update', {
          items: matched.map(i => ({ questionId: i.questionId, score: val })),
        }, '已将所有「' + secType + '」设为每题 ' + val + ' 分。')
      }

      async function buildPaper(afterAction) {
        if (!cart?.items?.length) return
        setErr('')
        setBusy(true)
        try {
          const finalTitle = title.trim() || defaultTitle
          const paper = await api('paper.create', {
            bucket,
            title: finalTitle,
            subtitle: subtitle.trim(),
            mode,
            fromCart: true,
            clearCart: clearAfterCreate,
            config: {
              answerPosition,
              blankSpace,
              showStudentHeader,
              showScore: enableScoring,
              showCode,
              showTags,
              includeStudentWork: mode === 'review' ? includeStudentWork : false,
            },
          })
          if (clearAfterCreate) {
            const emptyCart = await api('cart.get', { bucket })
            onCartChanged(emptyCart)
          }
          await loadPapers()
          if (onFeedback) onFeedback((isMistake ? '错题巩固卷' : '试卷') + '「' + paper.title + '」已生成。')
          if (afterAction === 'pdf') {
            await downloadPdfFile(paper, v => setPdfBusyId(v ? paper.id : ''), setErr)
          } else if (afterAction === 'preview') {
            setPreviewPaper(paper)
          } else {
            setTab('history')
          }
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      async function openHistoryPreview(paperId) {
        setErr('')
        setBusy(true)
        try {
          const full = await api('paper.get', { id: paperId })
          setPreviewPaper(full)
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      async function loadPaperToCart(paperId) {
        setErr('')
        setBusy(true)
        try {
          const res = await api('paper.loadToCart', { id: paperId, bucket, replace: true })
          onCartChanged(res.cart)
          setTitle(res.paper.title)
          setSubtitle(res.paper.subtitle || '')
          setMode(res.paper.mode || (isMistake ? 'review' : 'blank'))
          setEnableScoring(Boolean(res.cart.totalScore > 0))
          setTab('cart')
          if (onFeedback) onFeedback('已将「' + res.paper.title + '」载入' + (isMistake ? '错题卷篮' : '试题篮') + '。')
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      async function deletePaper(paperId) {
        setErr('')
        setBusy(true)
        try {
          await api('paper.delete', { id: paperId })
          setConfirmDeleteId('')
          await loadPapers()
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      const items = cart?.items ?? []

      const typeScoreSummary = useMemo(() => {
        const map = new Map()
        for (const it of items) {
          const key = it.sectionName || it.question.type || '综合题'
          if (!map.has(key)) map.set(key, { type: key, count: 0, sampleScore: it.score || 0 })
          map.get(key).count++
        }
        return [...map.values()]
      }, [items])

      function handleDrop(targetIdx) {
        if (dragIndex === null || !dropTarget) {
          setDragIndex(null)
          setDropTarget(null)
          return
        }
        let dest = dropTarget.pos === 'after' ? targetIdx + 1 : targetIdx
        if (dragIndex < dest) dest--
        setDragIndex(null)
        setDropTarget(null)
        if (dest !== dragIndex) moveItem(dragIndex, dest)
      }

      const sheetTitle = isMistake ? '错题巩固卷篮（与题库试题篮独立）' : '题库试题篮与组卷'
      const curTabLabel = (isMistake ? '当前错题篮' : '当前试题篮') + (items.length ? ' (' + items.length + ')' : '')
      const histTabLabel = (isMistake ? '历史巩固卷' : '历史试卷') + (papers?.length ? ' (' + papers.length + ')' : '')

      return h(Fragment, null,
        h(Sheet, { title: sheetTitle, close, className: 'nb-cart-sheet' },
          h('div', { className: 'nb-cart-tabs-bar' },
            h('div', { className: 'nb-seg-group', role: 'tablist' },
              btn(curTabLabel, () => setTab('cart'), { 'aria-pressed': tab === 'cart' }),
              btn(histTabLabel, () => { setTab('history'); loadPapers() }, { 'aria-pressed': tab === 'history' })),
            tab === 'cart' && items.length > 0 && h('div', { className: 'nb-cart-summary-pills' },
              h('span', { className: 'nb-count-pill' }, '共 ' + cart.totalCount + ' 题'),
              enableScoring && cart.totalScore > 0 && h('span', { className: 'nb-badge nb-badge-ok' }, '总分 ' + cart.totalScore + ' 分'),
              (cart.byType ?? []).map(t => h('span', { key: t.type, className: 'nb-type-pill' }, t.type + ' ' + t.count)))),

          err && h('p', { role: 'alert', className: 'nb-form-error' }, err),

          tab === 'cart'
            ? items.length === 0
              ? h('div', { className: 'nb-cart-empty' },
                h('div', { className: 'nb-empty-ico' }, h(Icon, { name: 'cart', size: 28 })),
                h('h3', null, isMistake ? '错题卷篮还是空的' : '题库试题篮还是空的'),
                h('p', { className: 'nb-muted' }, isMistake
                  ? '在学生「错题本」中点击「+ 错题篮」或「当前错题全进卷篮」，即可独立编排并导出学生的专属错题巩固卷。'
                  : '在「题库」页点击题目卡片上的「+ 题篮」，即可在此编排并导出常规练习卷或测验卷。'),
                papers?.length > 0 && btn('查看' + (isMistake ? '历史巩固卷' : '历史试卷') + '（' + papers.length + '）', () => setTab('history'), { className: 'nb-btn-soft' }))
              : h('div', { className: 'nb-cart-layout' },
                h('div', { className: 'nb-cart-left' },
                  h('div', { className: 'nb-cart-toolbar' },
                    btn(h(Fragment, null, h(Icon, { name: 'layers', size: 13 }), '按题型归组'),
                      () => runCart('cart.reorder', { groupByType: true }, '已按题型归组排序。'),
                      { className: 'nb-btn-soft nb-btn-sm', disabled: busy }),
                    h(Switch, {
                      label: '启用分值',
                      checked: enableScoring,
                      disabled: busy,
                      onChange: toggleScoring,
                    }),
                    h('span', { className: 'nb-cart-drag-hint' }, '可拖拽左侧手柄调序'),
                    confirmClear
                      ? h('div', { className: 'nb-cart-clear-confirm' },
                        btn('确认清空', () => { setConfirmClear(false); runCart('cart.clear', {}, '已清空篮子。') }, { className: 'nb-danger-btn nb-btn-sm', disabled: busy }),
                        btn('取消', () => setConfirmClear(false), { className: 'nb-ghost-btn nb-btn-sm' }))
                      : btn(h(Fragment, null, h(Icon, { name: 'trash', size: 13 }), '清空'),
                        () => setConfirmClear(true), { className: 'nb-quiet-danger nb-ml-auto', disabled: busy })),

                  enableScoring && typeScoreSummary.length > 0 && h('div', { className: 'nb-cart-type-scores' },
                    h('span', { className: 'nb-cart-type-scores-label' }, '按题型快设每题分值：'),
                    typeScoreSummary.map(ts => h('label', { key: ts.type + ':' + ts.sampleScore, className: 'nb-type-score-chip' },
                      h('span', null, ts.type),
                      h('input', {
                        type: 'number', min: 0, max: 1000, step: 0.5,
                        defaultValue: ts.sampleScore || '',
                        placeholder: '0',
                        onBlur: e => {
                          if (e.currentTarget.value !== '') applyScoreByType(ts.type, e.currentTarget.value)
                        },
                        onKeyDown: e => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            if (e.currentTarget.value !== '') applyScoreByType(ts.type, e.currentTarget.value)
                          }
                        },
                      }),
                      h('em', null, '分')))),

                  h('ol', { className: 'nb-cart-list' },
                    items.map((it, idx) => {
                      const isDragging = dragIndex === idx
                      const isDropBefore = dropTarget?.index === idx && dropTarget.pos === 'before'
                      const isDropAfter = dropTarget?.index === idx && dropTarget.pos === 'after'
                      const isAiGen = it.question.origin === 'ai_generated'
                      return h('li', {
                        key: it.questionId,
                        draggable: !busy,
                        className: 'nb-cart-item' + (isAiGen ? ' is-ai-gen' : '') + (isDragging ? ' is-dragging' : '') + (isDropBefore ? ' is-drop-before' : '') + (isDropAfter ? ' is-drop-after' : ''),
                        onDragStart: e => {
                          setDragIndex(idx)
                          e.dataTransfer.effectAllowed = 'move'
                          try { e.dataTransfer.setData('text/plain', it.questionId) } catch {}
                        },
                        onDragOver: e => {
                          if (dragIndex === null || dragIndex === idx) return
                          e.preventDefault()
                          const rect = e.currentTarget.getBoundingClientRect()
                          const pos = (e.clientY - rect.top) < rect.height / 2 ? 'before' : 'after'
                          if (dropTarget?.index !== idx || dropTarget.pos !== pos) {
                            setDropTarget({ index: idx, pos })
                          }
                        },
                        onDrop: e => {
                          e.preventDefault()
                          handleDrop(idx)
                        },
                        onDragEnd: () => {
                          setDragIndex(null)
                          setDropTarget(null)
                        },
                      },
                      h('div', { className: 'nb-cart-item-lead' },
                        h('span', { className: 'nb-cart-grip', title: '按住上下拖拽调整题目顺序' },
                          h(Icon, { name: 'grip', size: 16 })),
                        h('span', { className: 'nb-cart-item-num' }, idx + 1)),

                      h('div', { className: 'nb-cart-item-body' },
                        h('div', { className: 'nb-cart-item-meta' },
                          it.question.code && h('span', { className: 'nb-code-pill' }, it.question.code),
                          isAiGen && h('span', { className: 'nb-ai-gen-pill' },
                            h(Icon, { name: 'sparkles', size: 11 }),
                            'AI 出题' + (DIFF_LABELS[it.question.difficulty] ? ' · ' + DIFF_LABELS[it.question.difficulty] : '')),
                          h('span', { className: 'nb-type-pill nb-type-accent' }, it.sectionName || it.question.type || '未分类'),
                          it.mistake && h('span', { className: 'nb-badge nb-badge-amber' },
                            [it.mistake.studentName, it.mistake.errorType].filter(Boolean).join(' · ') || '错题'),
                          (it.question.figures?.length > 0 || it.question.diagrams?.length > 0) && h('span', { className: 'nb-ind' }, '含配图')),
                        h(MathText, { value: it.question.stem.slice(0, 140), className: 'nb-cart-item-stem' })),

                      h('div', { className: 'nb-cart-item-tail' },
                        enableScoring && h('label', { className: 'nb-cart-score-box', title: '单题分值' },
                          h('input', {
                            type: 'number', min: 0, max: 1000, step: 0.5,
                            defaultValue: it.score || '',
                            key: it.questionId + ':' + it.score,
                            placeholder: '0',
                            onBlur: e => {
                              const next = Number(e.currentTarget.value || 0)
                              if (next !== it.score) runCart('cart.update', { questionId: it.questionId, score: next })
                            },
                          }),
                          h('span', null, '分')),
                        btn('详情', () => { close(); openQuestion(it.questionId) }, { className: 'nb-link-btn nb-cart-view-link' }),
                        btn(h(Icon, { name: 'x', size: 14 }), () => runCart('cart.remove', { questionId: it.questionId }), {
                          className: 'nb-icon-btn-xs nb-danger-ico', disabled: busy, title: '移出', 'aria-label': '移出',
                        })))
                    }))),

                h('div', { className: 'nb-cart-right' },
                  h('div', { className: 'nb-cart-config-card' },
                    h('h3', { className: 'nb-cart-config-title' }, isMistake ? '巩固卷排版配置' : '试卷排版配置'),
                    fieldLabel('试卷标题', h('input', {
                      value: title, maxLength: 180, placeholder: defaultTitle,
                      onChange: e => setTitle(choose(e)),
                    })),
                    fieldLabel('副标题（可选）', h('input', {
                      value: subtitle, maxLength: 200, placeholder: '如 七年级上册 · 易错专项巩固',
                      onChange: e => setSubtitle(choose(e)),
                    })),
                    h('div', { className: 'nb-label' },
                      h('span', { className: 'nb-label-text' }, '组卷模式（决定打印版式）'),
                      h('div', { className: 'nb-seg-group nb-seg-full' },
                        [['blank', '空白作答'], ['review', '错题回顾'], ['teacher', '教师讲评']].map(([v, l]) =>
                          btn(l, () => switchMode(v), { key: v, 'aria-pressed': mode === v }))),
                      h('p', { className: 'nb-mode-hint' }, MODE_HINTS[mode])),
                    h('div', { className: 'nb-label' },
                      h('span', { className: 'nb-label-text' }, '答案与解析（默认不附）'),
                      h('div', { className: 'nb-seg-group nb-seg-full' },
                        [['none', '不附'], ['end', '附文末'], ['inline', '逐题紧跟']].map(([v, l]) =>
                          btn(l, () => setAnswerPosition(v), { key: v, 'aria-pressed': answerPosition === v })))),
                    mode === 'blank' && answerPosition !== 'inline' && h('div', { className: 'nb-label' },
                      h('span', { className: 'nb-label-text' }, '解答题作答留白'),
                      h('div', { className: 'nb-seg-group nb-seg-full' },
                        [['compact', '紧凑'], ['medium', '适中'], ['large', '充裕']].map(([v, l]) =>
                          btn(l, () => setBlankSpace(v), { key: v, 'aria-pressed': blankSpace === v })))),
                    h('div', { className: 'nb-cart-switches' },
                      h(Switch, { label: '显示姓名 / 班级抬头栏', checked: showStudentHeader, onChange: setShowStudentHeader }),
                      h(Switch, { label: '显示题库编号 (#001)', checked: showCode, onChange: setShowCode }),
                      h(Switch, { label: '显示知识点标签', checked: showTags, onChange: setShowTags }),
                      mode === 'review' && h(Switch, { label: '附带学生原错解截图', checked: includeStudentWork, onChange: setIncludeStudentWork }),
                      h(Switch, { label: '生成后清空当前篮子', checked: clearAfterCreate, onChange: setClearAfterCreate })),
                    h('div', { className: 'nb-cart-submit-col' },
                      btn(pdfBusyId
                        ? h(Fragment, null, h(Spinner, { size: 14, className: 'nb-spinner-inv' }), '正在生成 PDF…')
                        : h(Fragment, null, h(Icon, { name: 'printer', size: 14 }), '生成并导出 PDF'),
                      () => buildPaper('pdf'), { className: 'nb-primary', disabled: busy || Boolean(pdfBusyId) }),
                      h('div', { className: 'nb-cart-submit-row' },
                        btn('在线预览', () => buildPaper('preview'), { className: 'nb-btn-soft nb-btn-sm', disabled: busy || Boolean(pdfBusyId) }),
                        btn('仅保存档案', () => buildPaper('save'), { className: 'nb-ghost-btn nb-btn-sm', disabled: busy || Boolean(pdfBusyId) }))))))

            : !papers
              ? h('div', { className: 'nb-dup-loading' }, h(Spinner, { size: 18 }), h('span', null, '正在加载历史记录…'))
              : papers.length === 0
                ? h('div', { className: 'nb-cart-empty' },
                  h('div', { className: 'nb-empty-ico' }, h(Icon, { name: 'fileText', size: 28 })),
                  h('h3', null, isMistake ? '还没有保存的历史巩固卷' : '还没有保存的历史试卷'),
                  h('p', { className: 'nb-muted' }, '选好题目后点击「生成并导出 PDF」或「仅保存档案」，试卷就会保存在这里，支持随时重新导出或载回微调。'))
                : h('div', { className: 'nb-paper-history' },
                  papers.map(p => h('div', { key: p.id, className: 'nb-paper-row' },
                    h('div', { className: 'nb-paper-row-info' },
                      h('div', { className: 'nb-paper-row-head' },
                        h('strong', null, p.title),
                        h('span', { className: 'nb-type-pill nb-type-accent' }, MODE_LABELS[p.mode] || '练习卷'),
                        p.studentName && h('span', { className: 'nb-ch-pill' }, p.studentName)),
                      h('div', { className: 'nb-paper-row-meta' },
                        h('span', null, p.itemCount + ' 题'),
                        p.totalScore > 0 && h('span', null, '· 满分 ' + p.totalScore + ' 分'),
                        p.subtitle && h('span', null, '· ' + p.subtitle),
                        h('span', null, '· ' + formatDate(p.updated || p.created)))),
                    h('div', { className: 'nb-paper-row-acts' },
                      confirmDeleteId === p.id
                        ? h(Fragment, null,
                          btn('确认删除', () => deletePaper(p.id), { className: 'nb-danger-btn nb-btn-sm', disabled: busy }),
                          btn('取消', () => setConfirmDeleteId(''), { className: 'nb-ghost-btn nb-btn-sm' }))
                        : h(Fragment, null,
                          btn(pdfBusyId === p.id
                            ? h(Fragment, null, h(Spinner, { size: 12, className: 'nb-spinner-inv' }), '生成中')
                            : h(Fragment, null, h(Icon, { name: 'printer', size: 13 }), '导出 PDF'),
                          () => downloadPdfFile(p, v => setPdfBusyId(v ? p.id : ''), setErr),
                          { className: 'nb-primary nb-btn-sm', disabled: busy || Boolean(pdfBusyId) }),
                          btn('预览', () => openHistoryPreview(p.id), { className: 'nb-btn-soft nb-btn-sm', disabled: busy }),
                          btn('载回篮子', () => loadPaperToCart(p.id), { className: 'nb-btn-soft nb-btn-sm', disabled: busy }),
                          !isMistake && enableErrorNotebook && onOpenMatrix && btn(h(Fragment, null, h(Icon, { name: 'users', size: 13 }), '登记错题'),
                            () => onOpenMatrix(p.id), { className: 'nb-btn-soft nb-btn-sm', disabled: busy }),
                          btn(h(Icon, { name: 'trash', size: 13 }), () => setConfirmDeleteId(p.id), {
                            className: 'nb-icon-btn-xs nb-danger-ico', title: '删除试卷', 'aria-label': '删除试卷',
                          }))))))),

        previewPaper && h(PaperPreviewSheet, { paper: previewPaper, close: () => setPreviewPaper(null) }))
    }

    return {
      FloatingCartButton,
      PaperBuilderSheet,
      PaperPreviewSheet,
    }
  }
})()
