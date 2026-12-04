(function () {
  window.__DSH_QBANK_EXT__ = window.__DSH_QBANK_EXT__ || {}

  window.__DSH_QBANK_EXT__.mistakes = function createMistakesExtension(deps) {
    const {
      h, Fragment, useEffect, useMemo, useState,
      api, btn, choose, fieldLabel, formatDate,
      Icon, Spinner, Switch, Sheet, ActionMenu, MathText, Figure, SvgDiagram,
    } = deps

    const ERROR_TYPES = ['概念不清', '计算失误', '审题漏条件', '思路卡壳', '步骤不规范']
    const masteryLabel = state => (state === 'mastered' ? '已掌握' : '待巩固')

    function StudentRosterSheet({ classes, editStudent, defaultClassId = '', close, onSaved }) {
      const isEdit = Boolean(editStudent)
      const [mode, setMode] = useState(isEdit ? 'manual' : 'manual')
      const [instruction, setInstruction] = useState('')
      const [aiJob, setAiJob] = useState(null)
      const [name, setName] = useState(editStudent?.name ?? '')
      const [classId, setClassId] = useState(editStudent?.classId ?? defaultClassId ?? '')
      const [newClassName, setNewClassName] = useState('')
      const [code, setCode] = useState(editStudent?.code ?? '')
      const [note, setNote] = useState(editStudent?.note ?? '')
      const [busy, setBusy] = useState(false)
      const [confirmDel, setConfirmDel] = useState(false)
      const [err, setErr] = useState('')

      useEffect(() => {
        if (!aiJob) return
        let active = true
        let timer
        async function poll() {
          try {
            const res = await api('student.aiRosterStatus', { sessionId: aiJob })
            if (!active) return
            if (res.ended) {
              setAiJob(null)
              setBusy(false)
              onSaved('AI 已完成班级与学生名单创建。')
              close()
              return
            }
          } catch (e) {
            if (!active) return
            setErr(e.message)
            setAiJob(null)
            setBusy(false)
            return
          }
          timer = setTimeout(poll, 1400)
        }
        poll()
        return () => { active = false; clearTimeout(timer) }
      }, [aiJob])

      async function submitManual(e) {
        e.preventDefault()
        if (!name.trim()) return
        setErr('')
        setBusy(true)
        try {
          let targetClassId = classId || null
          if (classId === '__new__' && newClassName.trim()) {
            const cls = await api('student.createClass', { name: newClassName.trim() })
            targetClassId = cls.id
          } else if (classId === '__new__') {
            targetClassId = null
          }
          if (isEdit) {
            await api('student.update', { id: editStudent.id, name: name.trim(), classId: targetClassId, code: code.trim(), note: note.trim() })
            onSaved('学生档案已更新。')
          } else {
            await api('student.create', { name: name.trim(), classId: targetClassId, code: code.trim(), note: note.trim() })
            onSaved('已添加学生「' + name.trim() + '」。')
          }
          close()
        } catch (error) { setErr(error.message) }
        finally { setBusy(false) }
      }

      async function submitAi(e) {
        e.preventDefault()
        if (!instruction.trim()) return
        setErr('')
        setBusy(true)
        try {
          const res = await api('student.aiRoster', { instruction: instruction.trim() })
          setAiJob(res.sessionId)
        } catch (error) {
          setErr(error.message)
          setBusy(false)
        }
      }

      async function doDelete() {
        setErr('')
        setBusy(true)
        try {
          await api('student.delete', { id: editStudent.id })
          onSaved('已删除学生「' + editStudent.name + '」及其错题记录。')
          close()
        } catch (error) { setErr(error.message); setBusy(false) }
      }

      return h(Sheet, { title: isEdit ? '编辑学生档案' : '添加学生 / 建名单', close, className: 'nb-folder-sheet' },
        !isEdit && h('div', { className: 'nb-folder-mode-bar' },
          h('div', { className: 'nb-seg-group' },
            btn('手动添加', () => setMode('manual'), { 'aria-pressed': mode === 'manual', disabled: busy }),
            btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 12 }), 'AI 口语批量建名单'),
              () => setMode('ai'), { 'aria-pressed': mode === 'ai', disabled: busy }))),

        mode === 'ai'
          ? h('form', { className: 'nb-form', onSubmit: submitAi },
            h('p', { className: 'nb-muted' }, '用口语直接告诉 AI 班级和学生名单，一次性批量建档（同名自动复用）。'),
            fieldLabel('口语描述', h('textarea', {
              rows: 4, required: true, maxLength: 1200, disabled: busy, autoFocus: true,
              placeholder: '例如：建一个初一(3)班，学生有张三、李四、王五、赵六；再建一个 1v1 辅导组，学生有陈小明',
              value: instruction, onChange: e => setInstruction(choose(e)),
            }), true),
            busy && h('div', { className: 'nb-ai-building', role: 'status' },
              h(Spinner, { size: 16 }), h('span', null, 'AI 正在批量创建学生档案，请稍候…')),
            err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
            h('div', { className: 'nb-actions' },
              h('button', { className: 'nb-primary', disabled: busy || !instruction.trim() }, busy ? '正在创建…' : '让 AI 批量创建'),
              btn('取消', close, { className: 'nb-ghost-btn', disabled: busy })))
          : h('form', { className: 'nb-form', onSubmit: submitManual },
            fieldLabel('学生姓名', h('input', {
              required: true, autoFocus: true, maxLength: 60, placeholder: '如 张三',
              value: name, onChange: e => setName(choose(e)),
            }), true),
            h('div', { className: 'nb-fields' },
              fieldLabel('所属班级 / 分组（可选）', h('select', { value: classId, onChange: e => setClassId(choose(e)) },
                h('option', { value: '' }, '不分组（独立学生）'),
                classes.map(c => h('option', { key: c.id, value: c.id }, c.name)),
                h('option', { value: '__new__' }, '+ 新建班级/分组…'))),
              fieldLabel('学号 / 简称（可选）', h('input', {
                maxLength: 40, placeholder: '如 03 或 小明',
                value: code, onChange: e => setCode(choose(e)),
              }))),
            classId === '__new__' && fieldLabel('新班级 / 分组名称', h('input', {
              maxLength: 80, placeholder: '如 初一(3)班 或 周末提高班',
              value: newClassName, onChange: e => setNewClassName(choose(e)),
            })),
            fieldLabel('备注（可选）', h('input', {
              maxLength: 500, placeholder: '如 计算容易粗心、几何辅助线偏弱…',
              value: note, onChange: e => setNote(choose(e)),
            })),
            err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
            confirmDel
              ? h('div', { className: 'nb-inline-confirm' },
                h('p', null, '确定删除学生「' + editStudent.name + '」吗？其名下错题记录将一并移除（母题库中的原题保留不受影响）。'),
                h('div', { className: 'nb-actions' },
                  btn('确认删除', doDelete, { className: 'nb-danger-btn nb-btn-sm', disabled: busy }),
                  btn('取消', () => setConfirmDel(false), { className: 'nb-ghost-btn nb-btn-sm' })))
              : h('div', { className: 'nb-actions nb-folder-acts' },
                h('button', { className: 'nb-primary', disabled: busy || !name.trim() }, isEdit ? '保存修改' : '保存学生'),
                btn('取消', close, { className: 'nb-ghost-btn' }),
                isEdit && btn(h(Fragment, null, h(Icon, { name: 'trash', size: 13 }), '删除学生'),
                  () => setConfirmDel(true), { className: 'nb-quiet-danger nb-ml-auto', disabled: busy }))))
    }

    function EditMistakeSheet({ record, close, onSaved }) {
      const [errorType, setErrorType] = useState(record.errorType || '')
      const [diagnosis, setDiagnosis] = useState(record.diagnosis || '')
      const [examLabel, setExamLabel] = useState(record.examLabel || '')
      const [mastery, setMastery] = useState(record.mastery || 'new')
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      async function save(e) {
        e.preventDefault()
        setErr('')
        setBusy(true)
        try {
          await api('mistake.update', {
            id: record.id,
            errorType,
            diagnosis: diagnosis.trim(),
            examLabel: examLabel.trim(),
            mastery,
          })
          onSaved('错题诊断已更新。')
          close()
        } catch (error) { setErr(error.message) }
        finally { setBusy(false) }
      }

      return h(Sheet, { title: '编辑错因与掌握状态', close },
        h('form', { className: 'nb-form', onSubmit: save },
          h('div', { className: 'nb-label' },
            h('span', { className: 'nb-label-text' }, '错因分类'),
            h('div', { className: 'nb-err-type-chips' },
              ERROR_TYPES.map(t => btn(t, () => setErrorType(errorType === t ? '' : t), {
                key: t, className: 'nb-sub-pill' + (errorType === t ? ' is-active' : ''),
              })))),
          fieldLabel('具体错因诊断', h('textarea', {
            rows: 3, maxLength: 2000, placeholder: '记录错在哪一步、漏了什么条件…',
            value: diagnosis, onChange: e => setDiagnosis(choose(e)),
          })),
          fieldLabel('来源作业 / 考试', h('input', {
            maxLength: 120, placeholder: '如 第5周周测卷',
            value: examLabel, onChange: e => setExamLabel(choose(e)),
          })),
          h('div', { className: 'nb-label' },
            h('span', { className: 'nb-label-text' }, '掌握状态'),
            h('div', { className: 'nb-seg-group' },
              [['new', '待巩固'], ['mastered', '已掌握']].map(([v, l]) =>
                btn(l, () => setMastery(v), { key: v, 'aria-pressed': (v === 'mastered' ? mastery === 'mastered' : mastery !== 'mastered') })))),
          err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
          h('div', { className: 'nb-actions' },
            h('button', { className: 'nb-primary', disabled: busy }, '保存'),
            btn('取消', close, { className: 'nb-ghost-btn' }))))
    }

    function QuickMistakeSheet({ question, close, onSaved }) {
      const [ov, setOv] = useState(null)
      const [selectedIds, setSelectedIds] = useState([])
      const [classFilter, setClassFilter] = useState('')
      const [errorType, setErrorType] = useState('')
      const [examLabel, setExamLabel] = useState('')
      const [diagnosis, setDiagnosis] = useState('')
      const [quickName, setQuickName] = useState('')
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      async function load() {
        try { setOv(await api('student.overview', {})) }
        catch (e) { setErr(e.message) }
      }
      useEffect(() => { load() }, [])

      const students = useMemo(() => {
        const list = ov?.students ?? []
        return classFilter ? list.filter(s => s.classId === classFilter) : list
      }, [ov, classFilter])

      function toggle(id) {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
      }

      async function quickAddStudent() {
        if (!quickName.trim()) return
        setErr('')
        setBusy(true)
        try {
          const created = await api('student.create', { name: quickName.trim(), classId: classFilter || null })
          setQuickName('')
          await load()
          setSelectedIds(prev => [...prev, created.id])
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      async function submit(e) {
        e.preventDefault()
        if (!selectedIds.length) return
        setErr('')
        setBusy(true)
        try {
          const records = selectedIds.map(studentId => ({
            studentId,
            questionId: question.id,
            examLabel: examLabel.trim(),
            errorType,
            diagnosis: diagnosis.trim(),
          }))
          await api('mistake.record', { records })
          onSaved('已为 ' + selectedIds.length + ' 位学生登记错题。')
          close()
        } catch (error) { setErr(error.message) }
        finally { setBusy(false) }
      }

      return h(Sheet, { title: '记为学生错题 · ' + (question.code || question.title || '题目'), close, className: 'nb-folder-sheet' },
        !ov
          ? h('div', { className: 'nb-dup-loading' }, h(Spinner, { size: 18 }), h('span', null, '正在读取学生名单…'))
          : h('form', { className: 'nb-form', onSubmit: submit },
            ov.classes.length > 0 && h('div', { className: 'nb-subject-strip' },
              btn('全部学生', () => setClassFilter(''), { className: 'nb-sub-pill' + (!classFilter ? ' is-active' : '') }),
              ov.classes.map(c => btn(c.name, () => setClassFilter(c.id), {
                key: c.id, className: 'nb-sub-pill' + (classFilter === c.id ? ' is-active' : ''),
              }))),

            h('div', { className: 'nb-label' },
              h('span', { className: 'nb-label-text' }, '选择做错本题的学生（可多选，已选 ' + selectedIds.length + ' 人）', h('em', { className: 'nb-req' }, '*')),
              students.length > 0
                ? h('div', { className: 'nb-student-pick-grid' },
                  students.map(s => btn(h(Fragment, null,
                    selectedIds.includes(s.id) && h(Icon, { name: 'check', size: 12 }),
                    s.name,
                    s.className && h('small', null, s.className)),
                  () => toggle(s.id),
                  { key: s.id, className: 'nb-pick-pill' + (selectedIds.includes(s.id) ? ' is-selected' : '') })))
                : h('p', { className: 'nb-muted' }, '还没有学生档案，可在下方输入姓名快捷添加：'),
              h('div', { className: 'nb-quick-add-row' },
                h('input', {
                  placeholder: '快捷添加新学生姓名…', value: quickName, maxLength: 60,
                  onChange: e => setQuickName(choose(e)),
                }),
                btn('添加并选中', quickAddStudent, { className: 'nb-btn-soft nb-btn-sm', disabled: busy || !quickName.trim() }))),

            h('div', { className: 'nb-label' },
              h('span', { className: 'nb-label-text' }, '错因分类（可选）'),
              h('div', { className: 'nb-err-type-chips' },
                ERROR_TYPES.map(t => btn(t, () => setErrorType(errorType === t ? '' : t), {
                  key: t, className: 'nb-sub-pill' + (errorType === t ? ' is-active' : ''),
                })))),

            fieldLabel('作业 / 考试名称（可选）', h('input', {
              maxLength: 120, placeholder: '如 12月周测卷',
              value: examLabel, onChange: e => setExamLabel(choose(e)),
            })),
            fieldLabel('错因诊断 / 备注（可选）', h('textarea', {
              rows: 2, maxLength: 2000, placeholder: '例如：移项忘变号 / 审题漏看“正整数”条件',
              value: diagnosis, onChange: e => setDiagnosis(choose(e)),
            })),
            err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
            h('div', { className: 'nb-actions' },
              h('button', { className: 'nb-primary', disabled: busy || !selectedIds.length }, '确认登记错题'),
              btn('取消', close, { className: 'nb-ghost-btn' }))))
    }

    function QuestionMistakesPanel({ question, onChanged, onOpenQuick }) {
      const [records, setRecords] = useState(null)
      const [err, setErr] = useState('')

      async function load() {
        try { setRecords(await api('mistake.questionMistakes', { questionId: question.id })) }
        catch (e) { setErr(e.message) }
      }
      useEffect(() => { load() }, [question.id, question.mistakeCount])

      async function quickReview(rec, outcome) {
        try {
          await api('mistake.review', { id: rec.id, outcome })
          await load()
          if (onChanged) onChanged()
        } catch (e) { setErr(e.message) }
      }

      const count = records ? records.length : (question.mistakeCount || 0)

      return h('details', { className: 'nb-card nb-disclosure', open: count > 0 },
        h('summary', null,
          h('span', null, '学生错题记录（' + count + ' 人）')),
        h('div', { className: 'nb-disclosure-body' },
          err && h('p', { className: 'nb-form-error', role: 'alert' }, err),
          !records
            ? h('p', { className: 'nb-muted' }, '正在读取错题记录…')
            : records.length === 0
              ? h('p', { className: 'nb-muted' }, '暂无学生做错本题的记录。')
              : records.map(rec => h('div', { key: rec.id, className: 'nb-source-row nb-qm-row' },
                h('div', { className: 'nb-source-info' },
                  h('div', { className: 'nb-source-meta' },
                    h('strong', null, rec.studentName),
                    rec.className && h('span', { className: 'nb-ch-pill' }, rec.className),
                    rec.errorType && h('span', { className: 'nb-type-pill nb-type-accent' }, rec.errorType),
                    h('span', { className: 'nb-badge ' + (rec.mastery === 'mastered' ? 'nb-badge-ok' : 'nb-badge-amber') },
                      masteryLabel(rec.mastery))),
                  rec.diagnosis && h('p', null, rec.diagnosis)),
                h('div', { className: 'nb-qm-acts' },
                  rec.mastery !== 'mastered'
                    ? btn('✓ 已掌握', () => quickReview(rec, 'master'), { className: 'nb-btn-soft nb-btn-sm' })
                    : btn('退回待巩固', () => quickReview(rec, 'unmaster'), { className: 'nb-ghost-btn nb-btn-sm' })))),
          btn(h(Fragment, null, h(Icon, { name: 'users', size: 13 }), '记为学生错题'), onOpenQuick, { className: 'nb-btn-soft nb-btn-sm' })))
    }

    function PaperMatrixSheet({ paperId, close, onSaved }) {
      const [data, setData] = useState(null)
      const [activeQ, setActiveQ] = useState(null)
      const [checkedPairs, setCheckedPairs] = useState({})
      const [errorType, setErrorType] = useState('')
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      useEffect(() => {
        api('mistake.paperMatrix', { paperId }).then(res => {
          setData(res)
          setActiveQ(res.items[0]?.questionId ?? null)
        }).catch(e => setErr(e.message))
      }, [paperId])

      const existingSet = useMemo(() => {
        const s = new Set()
        for (const e of data?.existing ?? []) s.add(e.questionId + '::' + e.studentId)
        return s
      }, [data])

      function togglePair(qId, sId) {
        const k = qId + '::' + sId
        setCheckedPairs(prev => {
          const next = { ...prev }
          if (next[k]) delete next[k]
          else next[k] = true
          return next
        })
      }

      const pendingPairs = Object.keys(checkedPairs)

      async function saveAll() {
        if (!pendingPairs.length) return
        setErr('')
        setBusy(true)
        try {
          const records = pendingPairs.map(key => {
            const [questionId, studentId] = key.split('::')
            return {
              questionId,
              studentId,
              paperId,
              examLabel: data.paper.title,
              errorType,
            }
          })
          await api('mistake.record', { records })
          onSaved('已按试卷批量登记 ' + records.length + ' 条学生错题。')
          close()
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      return h(Sheet, { title: '按试卷批量登记错题' + (data ? ' · ' + data.paper.title : ''), close, className: 'nb-cart-sheet' },
        err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
        !data
          ? h('div', { className: 'nb-dup-loading' }, h(Spinner, { size: 18 }), h('span', null, '正在读取试卷与学生名单…'))
          : data.students.length === 0
            ? h('div', { className: 'nb-cart-empty' },
              h('h3', null, '还没有学生档案'),
              h('p', { className: 'nb-muted' }, '请先前往顶部「错题本」Tab 添加班级或学生名单，再按试卷点名登记错题。'))
            : h('div', { className: 'nb-matrix-layout' },
              h('div', { className: 'nb-matrix-questions' },
                h('h4', { className: 'nb-matrix-sub' }, '1. 选择试卷题目（共 ' + data.items.length + ' 题）'),
                data.items.map(it => {
                  const pickedCount = data.students.filter(s => checkedPairs[it.questionId + '::' + s.id]).length
                  return btn(h(Fragment, null,
                    h('span', { className: 'nb-matrix-q-num' }, '第 ' + it.index + ' 题'),
                    h('span', { className: 'nb-matrix-q-title' }, it.title),
                    pickedCount > 0 && h('span', { className: 'nb-badge nb-badge-amber' }, '+' + pickedCount)),
                  () => setActiveQ(it.questionId),
                  { key: it.questionId, className: 'nb-matrix-q-btn' + (activeQ === it.questionId ? ' is-active' : '') })
                })),
              h('div', { className: 'nb-matrix-students' },
                h('h4', { className: 'nb-matrix-sub' }, '2. 点选做错本题的学生'),
                h('div', { className: 'nb-student-pick-grid' },
                  data.students.map(s => {
                    const pairKey = activeQ + '::' + s.id
                    const isPicked = Boolean(checkedPairs[pairKey])
                    const already = existingSet.has(pairKey)
                    return btn(h(Fragment, null,
                      isPicked && h(Icon, { name: 'check', size: 12 }),
                      s.name,
                      already && h('small', null, '已录')),
                    () => activeQ && togglePair(activeQ, s.id),
                    { key: s.id, className: 'nb-pick-pill' + (isPicked ? ' is-selected' : '') + (already && !isPicked ? ' is-recorded' : '') })
                  })),
                h('div', { className: 'nb-matrix-footer' },
                  h('div', { className: 'nb-err-type-chips' },
                    h('span', { className: 'nb-muted' }, '默认错因：'),
                    ERROR_TYPES.map(t => btn(t, () => setErrorType(errorType === t ? '' : t), {
                      key: t, className: 'nb-sub-pill' + (errorType === t ? ' is-active' : ''),
                    }))),
                  h('div', { className: 'nb-actions' },
                    btn('批量提交（' + pendingPairs.length + ' 条）', saveAll, { className: 'nb-primary', disabled: busy || !pendingPairs.length }),
                    btn('取消', close, { className: 'nb-ghost-btn' }))))))
    }

    function IntakeStudentPanel({ value, onChange, onQuickCreateDone }) {
      const [ov, setOv] = useState(null)
      const [adding, setAdding] = useState(false)
      const [newName, setNewName] = useState('')

      async function load() {
        try { setOv(await api('student.overview', {})) }
        catch {}
      }
      useEffect(() => { load() }, [])

      async function createQuick() {
        if (!newName.trim()) return
        try {
          const created = await api('student.create', { name: newName.trim() })
          setNewName('')
          setAdding(false)
          await load()
          onChange({ ...value, enabled: true, studentId: created.id })
          if (onQuickCreateDone) onQuickCreateDone()
        } catch {}
      }

      const students = ov?.students ?? []

      return h('div', { className: 'nb-card nb-intake-student-card' },
        h('div', { className: 'nb-card-head' },
          h('div', { className: 'nb-card-title' }, h(Icon, { name: 'users', size: 15 }), h('h3', null, '同步记入错题本')),
          h(Switch, {
            checked: Boolean(value.enabled),
            onChange: checked => onChange({
              ...value,
              enabled: checked,
              studentId: checked ? (value.studentId || students[0]?.id || '') : value.studentId,
            }),
          })),
        value.enabled
          ? h('div', { className: 'nb-intake-student-body' },
            h('div', { className: 'nb-manual-top' },
              h('span', { className: 'nb-label-text' }, '关联学生', h('em', { className: 'nb-req' }, '*')),
              btn(adding ? '取消' : '+ 新建学生', () => setAdding(!adding), { className: 'nb-link-btn' })),
            adding
              ? h('div', { className: 'nb-quick-add-row' },
                h('input', {
                  placeholder: '输入学生姓名…', value: newName, maxLength: 60,
                  onChange: e => setNewName(choose(e)),
                }),
                btn('添加', createQuick, { className: 'nb-primary nb-btn-sm', disabled: !newName.trim() }))
              : h('select', {
                'aria-label': '选择学生',
                value: value.studentId || '',
                onChange: e => onChange({ ...value, studentId: choose(e) }),
              },
              students.length
                ? students.map(s => h('option', { key: s.id, value: s.id }, s.name + (s.className ? '（' + s.className + '）' : '')))
                : h('option', { value: '' }, '暂无学生，请点右上角新建')),
            h('input', {
              type: 'text', maxLength: 120,
              placeholder: '作业 / 考试名称（可选，如 周测卷）',
              value: value.examLabel || '',
              onChange: e => onChange({ ...value, examLabel: choose(e) }),
            }),
            h(Switch, {
              label: '仅录红叉/错题并自动分析错因',
              checked: value.onlyWrong !== false,
              onChange: checked => onChange({ ...value, onlyWrong: checked }),
            }))
          : h('p', { className: 'nb-muted nb-intake-student-hint' },
            '开启后采用双轨提取：母题去手写查重入库，同时自动识别红叉与手写错因记入学生错题本。'))
    }

    function ClassEditorSheet({ cls, close, onSaved }) {
      const [name, setName] = useState(cls?.name ?? '')
      const [grade, setGrade] = useState(cls?.grade ?? '')
      const [busy, setBusy] = useState(false)
      const [confirmDel, setConfirmDel] = useState(false)
      const [err, setErr] = useState('')

      async function save(e) {
        e.preventDefault()
        if (!name.trim()) return
        setErr('')
        setBusy(true)
        try {
          if (cls?.id) {
            await api('student.updateClass', { id: cls.id, name: name.trim(), grade: grade.trim() })
            onSaved('班级名称已更新。')
          } else {
            await api('student.createClass', { name: name.trim(), grade: grade.trim() })
            onSaved('已新建班级「' + name.trim() + '」。')
          }
          close()
        } catch (error) { setErr(error.message) }
        finally { setBusy(false) }
      }

      async function doDelete() {
        setErr('')
        setBusy(true)
        try {
          await api('student.deleteClass', { id: cls.id })
          onSaved('已删除班级「' + cls.name + '」，原班级学生已移至未分组。')
          close()
        } catch (error) { setErr(error.message); setBusy(false) }
      }

      return h(Sheet, { title: cls?.id ? '管理班级 / 分组' : '新建班级 / 分组', close },
        h('form', { className: 'nb-form', onSubmit: save },
          fieldLabel('班级 / 分组名称', h('input', {
            required: true, autoFocus: true, maxLength: 80, placeholder: '如 初一(3)班 或 1v1 数学组',
            value: name, onChange: e => setName(choose(e)),
          }), true),
          fieldLabel('年级（可选）', h('input', {
            maxLength: 40, placeholder: '如 七年级',
            value: grade, onChange: e => setGrade(choose(e)),
          })),
          err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
          confirmDel
            ? h('div', { className: 'nb-inline-confirm' },
              h('p', null, '确定删除「' + cls.name + '」吗？班级下的学生与错题均会保留，自动移至「未分组」。'),
              h('div', { className: 'nb-actions' },
                btn('确认删除', doDelete, { className: 'nb-danger-btn nb-btn-sm', disabled: busy }),
                btn('取消', () => setConfirmDel(false), { className: 'nb-ghost-btn nb-btn-sm' })))
            : h('div', { className: 'nb-actions nb-folder-acts' },
              h('button', { className: 'nb-primary', disabled: busy || !name.trim() }, '保存'),
              btn('取消', close, { className: 'nb-ghost-btn' }),
              cls?.id && btn(h(Fragment, null, h(Icon, { name: 'trash', size: 13 }), '删除此分组'),
                () => setConfirmDel(true), { className: 'nb-quiet-danger nb-ml-auto', disabled: busy }))))
    }

    function MasteryRing({ percent }) {
      const p = Math.max(0, Math.min(100, Number(percent) || 0))
      const r = 23
      const circ = 2 * Math.PI * r
      const offset = circ * (1 - p / 100)
      return h('div', { className: 'nb-mastery-ring', 'aria-label': '掌握率 ' + p + '%' },
        h('svg', { width: 58, height: 58, viewBox: '0 0 58 58' },
          h('circle', { className: 'nb-ring-bg', cx: 29, cy: 29, r, fill: 'none', strokeWidth: 5 }),
          h('circle', {
            className: 'nb-ring-fg',
            cx: 29, cy: 29, r, fill: 'none', strokeWidth: 5,
            strokeDasharray: circ.toFixed(2),
            strokeDashoffset: offset.toFixed(2),
            strokeLinecap: 'round',
            transform: 'rotate(-90 29 29)',
          })),
        h('span', { className: 'nb-ring-text' }, p + '%'))
    }

    function ErrorNotebookView({
      cartIds,
      onToggleCart,
      onBatchAddCart,
      openQuestion,
      openLightbox,
      goIntakeForStudent,
      onOpenAiGen,
      onFeedback,
      version,
    }) {
      const [overview, setOverview] = useState(null)
      const [collapsedGroups, setCollapsedGroups] = useState({})
      const [studentId, setStudentId] = useState(null)
      const [summary, setSummary] = useState(null)
      const [mistakes, setMistakes] = useState(null)
      const [tab, setTab] = useState('unmastered') // unmastered | mastered | all
      const [errorType, setErrorType] = useState('')
      const [tag, setTag] = useState('')
      const [searchQ, setSearchQ] = useState('')
      const [rosterForm, setRosterForm] = useState(null) // { editStudent, defaultClassId } or {}
      const [classForm, setClassForm] = useState(null) // { cls } or {}
      const [editRecord, setEditRecord] = useState(null)
      const [confirmDeleteId, setConfirmDeleteId] = useState('')
      const [evalJob, setEvalJob] = useState(null) // { sessionId, studentId }
      const [evalRunning, setEvalRunning] = useState(false)
      const [evalExpanded, setEvalExpanded] = useState(true)
      const [localVer, setLocalVer] = useState(0)
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      const bump = () => setLocalVer(n => n + 1)

      useEffect(() => {
        api('student.overview', {}).then(res => {
          setOverview(res)
          if (!studentId && res.students.length) {
            setStudentId(res.students[0].id)
          } else if (studentId && !res.students.some(s => s.id === studentId)) {
            setStudentId(res.students[0]?.id ?? null)
          }
        }).catch(e => setErr(e.message))
      }, [version, localVer])

      useEffect(() => {
        if (!studentId) { setSummary(null); setMistakes([]); return }
        api('mistake.summary', { studentId }).then(setSummary).catch(e => setErr(e.message))
        api('mistake.list', {
          studentId,
          mastery: tab,
          dueOnly: false,
          errorType,
          tag,
          q: searchQ,
          limit: 60,
        }).then(setMistakes).catch(e => setErr(e.message))
      }, [studentId, tab, errorType, tag, searchQ, version, localVer])

      useEffect(() => {
        if (!evalJob) return
        let active = true
        let timer
        async function poll() {
          try {
            const res = await api('student.aiEvaluateStatus', evalJob)
            if (!active) return
            if (res.saved || res.ended) {
              setEvalRunning(false)
              setEvalJob(null)
              if (res.summary) setSummary(res.summary)
              if (res.sessionError && !res.saved) {
                setErr('生成学情评价失败：' + res.sessionError)
                return
              }
              if (!res.saved && !res.summary?.student?.aiReport) {
                setErr('AI 已完成回复但未能写入评价，请稍后重试或检查模型状态。')
                return
              }
              setEvalExpanded(true)
              bump()
              if (onFeedback) onFeedback('AI 学情评价与提分方向已生成并显示在看板下方。')
              return
            }
          } catch (e) {
            if (!active) return
            setErr(e.message)
            setEvalRunning(false)
            setEvalJob(null)
            return
          }
          timer = setTimeout(poll, 1400)
        }
        poll()
        return () => { active = false; clearTimeout(timer) }
      }, [evalJob])

      const treeGroups = useMemo(() => {
        const classes = overview?.classes ?? []
        const allStudents = overview?.students ?? []
        const groups = classes.map(cls => ({
          id: cls.id,
          cls,
          name: cls.name,
          isUngrouped: false,
          students: allStudents.filter(s => s.classId === cls.id),
        }))
        const ungrouped = allStudents.filter(s => !s.classId)
        if (ungrouped.length || !groups.length) {
          groups.push({
            id: '__ungrouped__',
            cls: null,
            name: groups.length ? '未分组学生' : '全部学生',
            isUngrouped: true,
            students: ungrouped,
          })
        }
        return groups
      }, [overview])

      const activeStudent = useMemo(
        () => (overview?.students ?? []).find(s => s.id === studentId) || null,
        [overview, studentId])

      async function handleReview(rec, outcome) {
        setErr('')
        setBusy(true)
        try {
          await api('mistake.review', { id: rec.id, outcome })
          bump()
          if (onFeedback) {
            onFeedback(outcome === 'master' ? '已标记为「已掌握」。' : '已退回「待巩固」列表。')
          }
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      async function handleDelete(id) {
        setErr('')
        setBusy(true)
        try {
          await api('mistake.delete', { id })
          setConfirmDeleteId('')
          bump()
          if (onFeedback) onFeedback('已移除这条错题记录。')
        } catch (e) { setErr(e.message) }
        finally { setBusy(false) }
      }

      async function startEvaluate() {
        if (!activeStudent) return
        setErr('')
        setEvalRunning(true)
        setEvalExpanded(true)
        try {
          const res = await api('student.aiEvaluate', { studentId: activeStudent.id })
          setEvalJob({ sessionId: res.sessionId, studentId: activeStudent.id, previousReportAt: res.previousReportAt || '' })
        } catch (e) {
          setErr(e.message)
          setEvalRunning(false)
        }
      }

      async function copyReport(textVal) {
        try {
          await navigator.clipboard.writeText(textVal)
          if (onFeedback) onFeedback('学情评价已复制到剪贴板，可直接发送给家长或学生。')
        } catch {
          setErr('复制失败，请手动选中复制。')
        }
      }

      async function addFilteredToCart() {
        if (!mistakes?.length) return
        const items = mistakes.map(m => ({ questionId: m.questionId, mistakeId: m.id }))
        await onBatchAddCart(items, '已将 ' + items.length + ' 道错题加入错题卷篮，点击右下角「错题卷篮」即可导出巩固卷。')
      }

      const pendingTotal = summary ? (summary.counts.new + summary.counts.reviewing) : 0
      const savedReport = summary?.student?.aiReport || ''

      return h('div', { className: 'nb-bank-shell nb-err-shell' },
        h('aside', { className: 'nb-sidebar', 'aria-label': '班级与学生树' },
          h('div', { className: 'nb-dir-inner' },
            h('div', { className: 'nb-dir-head' },
              h('span', { className: 'nb-dir-heading' }, '学生错题本'),
              h('div', { className: 'nb-err-tree-head-acts' },
                btn(h(Fragment, null, h(Icon, { name: 'folder', size: 12 }), '建班'),
                  () => setClassForm({}), { className: 'nb-link-btn', title: '新建班级或分组根节点' }),
                btn(h(Fragment, null, h(Icon, { name: 'plus', size: 13 }), '学生'),
                  () => setRosterForm({}), { className: 'nb-link-btn', title: '添加学生或 AI 批量建名单' }))),

            h('div', { className: 'nb-dir-scroll' },
              !overview
                ? h('div', { className: 'nb-dir-empty' }, h(Spinner, { size: 16 }))
                : overview.students.length === 0 && overview.classes.length === 0
                  ? h('div', { className: 'nb-dir-empty' },
                    h('p', null, '还没有班级与学生档案'),
                    btn(h(Fragment, null, h(Icon, { name: 'plus', size: 12 }), '添加学生 / AI 建名单'),
                      () => setRosterForm({}), { className: 'nb-link-btn' }))
                  : treeGroups.map(group => {
                    const isCollapsed = Boolean(collapsedGroups[group.id])
                    const groupPending = group.students.reduce((sum, s) => sum + s.newCount + s.reviewingCount, 0)
                    return h('div', { key: group.id, className: 'nb-dir-group' },
                      h('div', { className: 'nb-dir-group-head' },
                        btn(h(Icon, { name: isCollapsed ? 'chevronRight' : 'chevronDown', size: 13 }),
                          () => setCollapsedGroups(prev => ({ ...prev, [group.id]: !prev[group.id] })),
                          { className: 'nb-dir-chev', 'aria-label': isCollapsed ? '展开' : '收起' }),
                        btn(h(Fragment, null,
                          h('span', { className: 'nb-dir-group-name' }, group.name),
                          h('small', { className: 'nb-group-count' }, group.students.length + '人')),
                        () => setCollapsedGroups(prev => ({ ...prev, [group.id]: !prev[group.id] })),
                        { className: 'nb-dir-group-btn' }),
                        h('span', { className: 'nb-dir-hover-acts' },
                          btn(h(Icon, { name: 'plus', size: 12 }),
                            () => setRosterForm({ defaultClassId: group.isUngrouped ? '' : group.id }),
                            { className: 'nb-icon-btn-xs', title: '向「' + group.name + '」添加学生', 'aria-label': '添加学生' }),
                          !group.isUngrouped && btn(h(Icon, { name: 'more', size: 12 }),
                            () => setClassForm({ cls: group.cls }),
                            { className: 'nb-icon-btn-xs', title: '管理班级', 'aria-label': '管理' + group.name }))),
                      !isCollapsed && (group.students.length === 0
                        ? h('div', { className: 'nb-tree-empty-wrap' },
                          h('span', { className: 'nb-tree-empty-leaf' }, '暂无学生，点右侧 + 添加'))
                        : h('ul', { className: 'nb-chapter-list is-indented' },
                          group.students.map(s => {
                            const active = s.id === studentId
                            const unmastered = s.newCount + s.reviewingCount
                            return h('li', { key: s.id, className: 'nb-chapter-item' + (active ? ' is-active' : '') },
                              btn(h(Fragment, null,
                                h('span', { className: 'nb-chapter-name' }, s.name + (s.code ? ' · ' + s.code : '')),
                                h('span', { className: 'nb-chapter-meta' },
                                  unmastered > 0 && h('span', { className: 'nb-pending-dot', title: unmastered + ' 道待巩固' }),
                                  h('small', { className: 'nb-dir-count' }, unmastered > 0 ? unmastered : s.totalMistakes))),
                              () => { setStudentId(s.id); setTag(''); setErrorType(''); setSearchQ('') },
                              { className: 'nb-chapter-btn' }),
                              btn(h(Icon, { name: 'more', size: 12 }),
                                () => setRosterForm({ editStudent: s }),
                                { className: 'nb-icon-btn-xs nb-chapter-edit', title: '编辑学生', 'aria-label': '编辑' + s.name }))
                          }))))
                  })))),

        h('main', { className: 'nb-canvas' },
          h('section', { className: 'nb-bank-main' },
            err && h('p', { role: 'alert', className: 'nb-form-error' }, err),
            !activeStudent
              ? h('div', { className: 'nb-empty-panel' },
                h('div', { className: 'nb-empty-ico' }, h(Icon, { name: 'users', size: 28 })),
                h('h3', null, '为学生建立专属错题本'),
                h('p', null, '左侧按班级/分组管理学生；录题时关联学生即可双轨记录错题，并随时生成专属巩固卷与 AI 学情评价。'),
                btn(h(Fragment, null, h(Icon, { name: 'plus', size: 14 }), '添加学生 / AI 批量建名单'),
                  () => setRosterForm({}), { className: 'nb-primary' }))
              : h(Fragment, null,
                h('header', { className: 'nb-bank-header' },
                  h('div', { className: 'nb-bank-title-group' },
                    h('h2', null, activeStudent.name + ' 的错题本'),
                    activeStudent.className && h('span', { className: 'nb-ch-pill' }, activeStudent.className),
                    activeStudent.note && h('span', { className: 'nb-bank-crumb' }, activeStudent.note)),
                  h('div', { className: 'nb-bank-header-actions' },
                    mistakes?.length > 0 && btn(h(Fragment, null, h(Icon, { name: 'cart', size: 13 }), '全进错题篮 (' + mistakes.length + ')'),
                      addFilteredToCart, { className: 'nb-btn-soft nb-btn-sm nb-pill-btn', disabled: busy }),
                    btn(h(Fragment, null, h(Icon, { name: 'scan', size: 13 }), '拍照录错题'),
                      () => goIntakeForStudent(activeStudent.id), { className: 'nb-primary nb-btn-sm nb-pill-btn' }))),

                summary && h('div', { className: 'nb-card nb-err-dashboard' },
                  h('div', { className: 'nb-err-dash-top' },
                    h('div', { className: 'nb-err-dash-progress' },
                      h(MasteryRing, { percent: summary.masteryRate }),
                      h('div', { className: 'nb-err-dash-numbers' },
                        h('div', { className: 'nb-err-dash-headline' },
                          h('span', { className: 'nb-dash-stat is-warn' }, h('strong', null, pendingTotal), ' 待巩固'),
                          h('span', { className: 'nb-dash-sep' }, '/'),
                          h('span', { className: 'nb-dash-stat is-ok' }, h('strong', null, summary.counts.mastered), ' 已掌握'),
                          h('span', { className: 'nb-dash-sep' }, '·'),
                          h('span', { className: 'nb-dash-stat' }, '共 ', h('strong', null, summary.counts.total), ' 题')),
                        h('p', { className: 'nb-dash-sub' },
                          summary.counts.total === 0
                            ? '暂未收录错题，点击右上角「拍照录错题」开始记录。'
                            : pendingTotal === 0
                              ? '当前所有错题均已过关，可结合高频考点出变式题抽查。'
                              : '可筛选下方薄弱知识点，一键加入错题卷篮导出巩固卷。'))),

                    h('div', { className: 'nb-err-dash-cta' },
                      btn(evalRunning
                        ? h(Fragment, null, h(Spinner, { size: 13 }), '正在生成评价…')
                        : h(Fragment, null, h(Icon, { name: 'sparkles', size: 14 }), savedReport ? '重新生成学情评价' : 'AI 生成学情评价'),
                      startEvaluate,
                      { className: 'nb-ai-gen-btn nb-btn-sm nb-pill-btn', disabled: evalRunning || summary.counts.total === 0 }))),

                  (summary.topWeakTags.length > 0 || summary.errorTypes.length > 0) && h('div', { className: 'nb-err-dash-insights' },
                    summary.topWeakTags.length > 0 && h('div', { className: 'nb-err-insight-row' },
                      h('span', { className: 'nb-err-insight-label' }, '薄弱考点'),
                      h('div', { className: 'nb-err-insight-chips' },
                        summary.topWeakTags.map(t => btn(t.tag + ' · ' + (t.unmastered || t.count), () => setTag(tag === t.tag ? '' : t.tag), {
                          key: t.tag, className: 'nb-sub-pill' + (tag === t.tag ? ' is-active' : ''),
                        })))),
                    summary.errorTypes.length > 0 && h('div', { className: 'nb-err-insight-row' },
                      h('span', { className: 'nb-err-insight-label' }, '主要错因'),
                      h('div', { className: 'nb-err-insight-chips' },
                        summary.errorTypes.map(et => btn(et.type + ' ' + et.percent + '%', () => setErrorType(errorType === et.type ? '' : et.type), {
                          key: et.type, className: 'nb-sub-pill' + (errorType === et.type ? ' is-active' : ''),
                        }))))),

                  (savedReport || evalRunning) && h('div', { className: 'nb-ai-eval-box' },
                    h('div', { className: 'nb-ai-eval-head' },
                      h('div', { className: 'nb-ai-eval-title' },
                        h(Icon, { name: 'sparkles', size: 14 }),
                        h('strong', null, 'AI 学情诊断与提分方向'),
                        summary.student.aiReportAt && h('small', { className: 'nb-muted' }, '更新于 ' + formatDate(summary.student.aiReportAt))),
                      h('div', { className: 'nb-ai-eval-acts' },
                        savedReport && btn(h(Fragment, null, h(Icon, { name: 'copy', size: 12 }), '复制评价'),
                          () => copyReport(savedReport), { className: 'nb-link-btn' }),
                        savedReport && btn(evalExpanded ? '收起' : '展开', () => setEvalExpanded(!evalExpanded), { className: 'nb-link-btn' }))),
                    evalRunning
                      ? h('div', { className: 'nb-ai-eval-loading' }, h(Spinner, { size: 14 }), h('span', null, 'AI 正在综合错题与薄弱知识点分析提分方向…'))
                      : evalExpanded && h('div', { className: 'nb-ai-eval-body' }, savedReport))),

                h('div', { className: 'nb-list-toolbar nb-err-toolbar' },
                  h('div', { className: 'nb-quick-tabs' },
                    [
                      ['unmastered', '待巩固', pendingTotal],
                      ['mastered', '已掌握', summary?.counts.mastered || 0],
                      ['all', '全部', summary?.counts.total || 0],
                    ].map(([id, label, cnt]) => btn(h(Fragment, null, label, cnt > 0 && h('span', { className: 'nb-tab-count' }, cnt)),
                      () => setTab(id), { key: id, 'aria-pressed': tab === id }))),
                  h('div', { className: 'nb-err-search-wrap' },
                    h('input', {
                      type: 'search', value: searchQ, placeholder: '搜题干、错因或作业名…',
                      onChange: e => setSearchQ(choose(e)),
                    }),
                    (tag || errorType || searchQ) && btn('清空筛选', () => { setTag(''); setErrorType(''); setSearchQ('') }, { className: 'nb-link-btn' }))),

                !mistakes
                  ? h('div', { className: 'nb-empty-panel' }, h(Spinner, { size: 20 }), h('p', null, '正在加载错题…'))
                  : mistakes.length === 0
                    ? h('div', { className: 'nb-empty-panel' },
                      h('div', { className: 'nb-empty-ico' }, h(Icon, { name: 'check', size: 26 })),
                      h('h3', null, tab === 'unmastered' ? '待巩固错题已全部掌握' : '当前筛选下没有错题'),
                      h('p', null, '可切换上方状态标签，或点击「拍照录错题」录入新错题。'))
                    : h('ol', { className: 'nb-q-cards' },
                      mistakes.map(m => {
                        const inCart = cartIds.has(m.questionId)
                        const q = m.question
                        return h('li', { key: m.id },
                          h('article', { className: 'nb-card nb-q-card nb-mistake-card' },
                            h('div', { className: 'nb-q-card-head' },
                              h('div', { className: 'nb-q-card-badges' },
                                q.code && h('span', { className: 'nb-code-pill' }, q.code),
                                q.type && h('span', { className: 'nb-type-pill nb-type-accent' }, q.type),
                                h('span', { className: 'nb-ch-pill' }, q.chapterLabel || '未归类'),
                                h('span', { className: 'nb-badge ' + (m.mastery === 'mastered' ? 'nb-badge-ok' : 'nb-badge-amber') },
                                  masteryLabel(m.mastery))),
                              h('div', { className: 'nb-card-head-acts' },
                                btn(h(Fragment, null, h(Icon, { name: inCart ? 'check' : 'cart', size: 12 }), inCart ? '已在错题篮' : '+ 错题篮'),
                                  () => onToggleCart(m.questionId, m.id),
                                  { className: 'nb-cart-pill-btn nb-cart-pill-mistake' + (inCart ? ' is-in' : '') }),
                                btn('原题详情', () => openQuestion(m.questionId), { className: 'nb-link-btn' }))),

                            h('div', { className: 'nb-q-card-body' },
                              q.title && h('h3', { className: 'nb-q-card-title' }, q.title),
                              h(MathText, { value: q.stem.slice(0, 320), className: 'nb-q-card-stem' }),
                              q.diagrams?.length > 0
                                ? h('div', { className: 'nb-card-figures-row' },
                                  q.diagrams.slice(0, 2).map((d, i) => h('div', { key: i, className: 'nb-fig-tile nb-fig-tile-svg' },
                                    h(SvgDiagram, { diagram: d, className: 'nb-card-svg' }))))
                                : (q.figures?.length > 0 && q.previewSource?.image && h('div', { className: 'nb-card-figures-row' },
                                  q.figures.slice(0, 3).map((box, i) => h('div', { key: i, className: 'nb-fig-tile' },
                                    h(Figure, { box, source: q.previewSource, fixedHeight: 82, className: 'nb-card-fig' })))))),

                            (m.errorType || m.diagnosis || m.examLabel || m.workImage) && h('div', { className: 'nb-mistake-diag' },
                              h('div', { className: 'nb-mistake-diag-main' },
                                m.errorType && h('span', { className: 'nb-type-pill nb-type-accent' }, m.errorType),
                                m.examLabel && h('span', { className: 'nb-ch-pill' }, m.examLabel),
                                m.diagnosis && h('span', { className: 'nb-mistake-diag-text' }, m.diagnosis)),
                              m.workImage && btn(h(Fragment, null, h(Icon, { name: 'image', size: 12 }), '查看错解笔迹'),
                                () => openLightbox({
                                  title: activeStudent.name + ' · 原作答笔迹',
                                  image: m.workImage,
                                  box: m.workRegion,
                                  source: m.workRegion ? { image: m.workImage, width: m.workWidth, height: m.workHeight } : null,
                                }), { className: 'nb-link-btn' })),

                            h('div', { className: 'nb-q-card-foot nb-mistake-foot' },
                              h('div', { className: 'nb-mistake-checkin' },
                                m.mastery !== 'mastered'
                                  ? btn(h(Fragment, null, h(Icon, { name: 'check', size: 13 }), '标记已掌握'),
                                    () => handleReview(m, 'master'), { className: 'nb-primary nb-btn-sm', disabled: busy })
                                  : btn('退回待巩固', () => handleReview(m, 'unmaster'), { className: 'nb-btn-soft nb-btn-sm', disabled: busy }),
                                onOpenAiGen && btn(h(Fragment, null, h(Icon, { name: 'sparkles', size: 12 }), 'AI 出变式'),
                                  () => onOpenAiGen(q), { className: 'nb-ai-gen-btn nb-btn-sm', disabled: busy }),
                                btn('编辑错因', () => setEditRecord(m), { className: 'nb-ghost-btn nb-btn-sm', disabled: busy })),
                              h('div', { className: 'nb-mistake-foot-r' },
                                h('span', { className: 'nb-ind-time' }, formatDate(m.updated || m.occurredAt)),
                                confirmDeleteId === m.id
                                  ? h(Fragment, null,
                                    btn('确认移出', () => handleDelete(m.id), { className: 'nb-danger-btn nb-btn-sm', disabled: busy }),
                                    btn('取消', () => setConfirmDeleteId(''), { className: 'nb-ghost-btn nb-btn-sm' }))
                                  : btn(h(Icon, { name: 'trash', size: 13 }), () => setConfirmDeleteId(m.id), {
                                    className: 'nb-icon-btn-xs nb-danger-ico', title: '移除此错题记录', 'aria-label': '移除错题',
                                  })))))
                      }))))),

        rosterForm && h(StudentRosterSheet, {
          classes: overview?.classes ?? [],
          editStudent: rosterForm.editStudent || null,
          defaultClassId: rosterForm.defaultClassId || '',
          close: () => setRosterForm(null),
          onSaved: msg => { bump(); if (onFeedback) onFeedback(msg) },
        }),
        classForm && h(ClassEditorSheet, {
          cls: classForm.cls || null,
          close: () => setClassForm(null),
          onSaved: msg => { bump(); if (onFeedback) onFeedback(msg) },
        }),
        editRecord && h(EditMistakeSheet, {
          record: editRecord,
          close: () => setEditRecord(null),
          onSaved: msg => { bump(); if (onFeedback) onFeedback(msg) },
        }))
    }

    return {
      ErrorNotebookView,
      QuickMistakeSheet,
      QuestionMistakesPanel,
      IntakeStudentPanel,
      PaperMatrixSheet,
    }
  }
})()
