import { randomUUID } from 'node:crypto'
import { NotebookError, STANDARD_ERROR_TYPES } from '../store.js'

export function buildDualTrackIntakePrompt({ student, examLabel = '', onlyWrong = true }) {
  const scopeHint = onlyWrong
    ? '仅收录照片中明显做错（带红叉、红圈、扣分或作答有误）的题目；若全卷无批改痕迹，则收录全部题目。'
    : '收录照片中的目标题目，并同步登记到该学生的错题本中。'
  return [
    `【双轨错题本模式已开启 · 目标学生：${student.name}（studentId="${student.id}"）${examLabel ? ` · 作业/考试：「${examLabel}」` : ''}】`,
    scopeHint,
    '双轨提取规范：',
    '1）母题轨（qbank_save）：依然忽略学生手写痕迹，忠实还原纯净原始印刷题干、公式与原题配图（命中已有母题会自动合并去重并返回原题 id）；',
    `2）错题轨（qbank_record_mistakes）：在 qbank_save 返回每道题的 id 后，立即调用一次 qbank_record_mistakes，将对应题目登记到 studentId="${student.id}" 名下：`,
    `   - errorType 从以下 5 类选最贴切的一类：${STANDARD_ERROR_TYPES.join(' / ')}；`,
    '   - diagnosis 用 1–2 句精炼指出学生手写作答具体错在哪一步（若未作答/空白则写“未作答，疑似思路卡壳”）；',
    '   - workRegion 框选学生在原图上的手写作答区域 [左x1, 上y1, 右x2, 下y2]（0–1000 坐标，有手写时填写）；',
    ...(examLabel ? [`   - examLabel 填写 "${examLabel}"。`] : []),
  ].join('\n')
}

export function registerMistakeTools({ register, store, ctx, directMessages, toNormalizedBox, str, int, boolean, array, object, rect }) {
  register('qbank_manage_students',
    '管理学生错题本中的班级与学生档案。支持查询现有班级/学生名单、口语批量创建班级与学生（同名自动复用）或重命名/归档。',
    object({
      action: str('操作类型：list（查看现有班级与学生）、ensure（批量创建或复用班级/学生）、deleteStudent（删除学生）'),
      students: array(object({
        name: str('学生姓名'),
        className: str('可选：所属班级名称，如 初一(3)班（不存在会自动创建）'),
        grade: str('可选：年级，如 七年级'),
        code: str('可选：学号或简称'),
        note: str('可选：备注'),
      }, ['name']), 'ensure 时批量传入的学生列表'),
      studentId: str('deleteStudent 时的学生 id'),
    }, ['action']),
    { type: 'string' },
    args => {
      switch (args.action) {
        case 'list':
          return JSON.stringify(store.studentOverview())
        case 'ensure': {
          if (!Array.isArray(args.students) || !args.students.length) throw new NotebookError('请提供至少一位学生信息。')
          const results = args.students.slice(0, 80).map(s => store.ensureStudent(s))
          return JSON.stringify({ results, overview: store.studentOverview() })
        }
        case 'deleteStudent':
          store.deleteStudent(args.studentId)
          return JSON.stringify({ deleted: args.studentId, overview: store.studentOverview() })
        default:
          throw new NotebookError('action 须为 list、ensure 或 deleteStudent。')
      }
    })

  register('qbank_record_mistakes',
    '将题库中的题目批量登记到学生错题本中（支持“一生多题”或“一题多生”批量点名）。同一学生同一题会自动累加错次并重置复习状态。可传入错因分类、具体错因诊断及原图手写错解区域。',
    object({
      studentId: str('默认目标学生 id（若在单条 items 中分别指定 studentId 或 studentName，此处可省略）'),
      studentName: str('默认目标学生姓名（自动匹配已有学生，不存在则自动建档）'),
      className: str('配合 studentName 使用的可选班级名'),
      paperId: str('可选：关联的历史试卷 id'),
      examLabel: str('可选：作业或考试名称，例如 第5周周测'),
      message: int('可选：绑定当前会话用户图片的消息序号（用于保存学生手写错解图）；省略且传入 workRegion 时默认使用最近图片消息'),
      image: int('可选：图片序号，从 1 开始，单图默认 1'),
      items: array(object({
        questionId: str('题库中的题目 id（由 qbank_save 或 qbank_search 返回）'),
        studentId: str('可选：覆盖顶层 studentId'),
        studentName: str('可选：覆盖顶层 studentName'),
        className: str('可选：配合 studentName 使用的班级名'),
        errorType: str(`错因分类，推荐：${STANDARD_ERROR_TYPES.join(' / ')}`),
        diagnosis: str('具体错因诊断，指出学生错在哪一步或漏了什么条件'),
        workRegion: rect,
      }, ['questionId']), '待登记的错题列表（1–100 条）'),
    }, ['items']),
    { type: 'string' },
    async (args, exec) => {
      if (!Array.isArray(args.items) || !args.items.length) throw new NotebookError('请提供至少一条错题记录。')
      let sharedPhoto = null
      const needsPhoto = args.message !== undefined || args.image !== undefined || args.items.some(it => Array.isArray(it.workRegion))
      if (needsPhoto && exec?.agent?.session) {
        const messages = directMessages(exec.agent.session)
        const targetMsg = args.message !== undefined
          ? messages.find(m => m.seq === args.message)
          : messages.find(m => m.images.length)
        const idx = args.image ?? 1
        const ref = targetMsg?.images?.[idx - 1]
        if (ref) {
          const read = await ctx.attachments.readImage(ref, exec.signal)
          sharedPhoto = { ...read.ref, data: read.data }
        }
      }

      const resolveStudentId = (sid, sName, cName) => {
        if (sid) return sid
        if (sName) return store.ensureStudent({ name: sName, className: cName || '' }).id
        throw new NotebookError('请为每条错题指定 studentId 或 studentName。')
      }

      const records = args.items.map(it => {
        const studentId = resolveStudentId(it.studentId || args.studentId, it.studentName || args.studentName, it.className || args.className)
        const workRegion = Array.isArray(it.workRegion) ? toNormalizedBox(it.workRegion, { pad: true }) : null
        return {
          studentId,
          questionId: it.questionId,
          paperId: args.paperId || null,
          examLabel: args.examLabel || '',
          errorType: it.errorType || '',
          diagnosis: it.diagnosis || '',
          photo: sharedPhoto,
          studentWorkRegion: workRegion,
        }
      })

      const saved = store.recordMistakes({ records })
      return JSON.stringify({ recorded: saved.length, items: saved })
    })

  register('qbank_student_mistakes',
    '查询学生的错题记录与个人学情诊断（含累计错题数、掌握率、薄弱知识点 Top 6、错因占比与待复习清单）。常用于生成学情周报、家长反馈或出同考点变式题。',
    object({
      studentId: str('学生 id（与 studentName 二选一）'),
      studentName: str('学生姓名（未传 studentId 时按姓名查找）'),
      mastery: str('掌握状态筛选：all（全部）、unmastered（未掌握）、new（新错）、reviewing（巩固中）、mastered（已消灭）'),
      dueOnly: boolean('是否仅看今日待复习的错题'),
      errorType: str('按错因分类筛选'),
      tag: str('按知识点筛选'),
      limit: int('返回错题条数上限，默认 30'),
    }),
    { type: 'string' },
    args => {
      let sid = args.studentId || null
      if (!sid && args.studentName) {
        const match = store.studentOverview().students.find(s => s.name === args.studentName.trim())
        if (!match) throw new NotebookError(`找不到名为「${args.studentName}」的学生。`)
        sid = match.id
      }
      const summary = sid ? store.studentSummary(sid) : null
      const mistakes = store.listMistakes({
        studentId: sid,
        mastery: args.mastery || 'all',
        dueOnly: Boolean(args.dueOnly),
        errorType: args.errorType || '',
        tag: args.tag || '',
        limit: args.limit || 30,
      })
      return JSON.stringify({ summary, mistakes })
    })

  register('qbank_review_mistake',
    '记录学生某道错题的重做复习打卡（通过/再次做错，自动推算下次复习日期），或补充/修改错因诊断。',
    object({
      mistakeId: str('错题记录 id'),
      outcome: str('可选：重做结果 pass（重做通过）或 wrong（再次做错）'),
      note: str('可选：本次复习备注'),
      errorType: str('可选：修改错因分类'),
      diagnosis: str('可选：修改错因诊断'),
    }, ['mistakeId']),
    { type: 'string' },
    args => {
      let updated = null
      if (args.errorType !== undefined || args.diagnosis !== undefined) {
        updated = store.updateMistake(args.mistakeId, {
          errorType: args.errorType,
          diagnosis: args.diagnosis,
        })
      }
      let review = null
      if (args.outcome) {
        review = store.reviewMistake(args.mistakeId, {
          outcome: args.outcome,
          note: args.note || '',
        })
      }
      return JSON.stringify({ updated, review })
    })

  register('qbank_save_student_report',
    '将生成的学生学情诊断与提分方向评价持久化写入该学生的错题本档案中。',
    object({
      studentId: str('学生 id'),
      report: str('完整的学情诊断与下阶段提分方向文本（分点清晰，250–500 字左右）'),
    }, ['studentId', 'report']),
    { type: 'string' },
    args => JSON.stringify(store.saveStudentReport(args.studentId, args.report)))
}

export async function handleMistakeAction(action, input, { store, ctx, ensureWorkspace, applySessionModel, submitted, isSessionEnded, inspectSessionOutcome }) {
  switch (action) {
    case 'student.overview': return { handled: true, result: store.studentOverview(input) }
    case 'student.createClass': return { handled: true, result: store.createClass(input) }
    case 'student.updateClass': return { handled: true, result: store.updateClass(input.id, input) }
    case 'student.deleteClass': store.deleteClass(input.id); return { handled: true, result: null }
    case 'student.create': return { handled: true, result: store.createStudent(input) }
    case 'student.update': return { handled: true, result: store.updateStudent(input.id, input) }
    case 'student.delete': store.deleteStudent(input.id); return { handled: true, result: null }
    case 'student.aiRoster': {
      const instruction = String(input.instruction ?? '').trim()
      if (!instruction || instruction.length > 1200) throw new NotebookError('请用简短的话描述要创建的班级或学生名单。')
      const controller = ctx.get('sessionController')
      const workspace = await ensureWorkspace()
      const { sessionId } = await controller.create({ workspaceId: workspace.id, agentPreset: 'question-bank-intake' })
      const { agent } = await controller.resolveAgent(sessionId)
      await applySessionModel(agent, store.overview().preferences)
      agent.ctx.tools.restrict({ allow: ['qbank_manage_students'] })
      submitted.add(sessionId)
      const title = 'AI 建学生名单 · ' + instruction.slice(0, 16)
      await controller.rename({ sessionId, title })
      const prompt = [
        '请根据老师的描述，调用 qbank_manage_students（action="ensure"）批量创建对应的班级与学生档案。',
        '老师描述：' + instruction,
      ].join('\n')
      await controller.prompt({ sessionId, mode: 'queue', requestId: randomUUID(), content: [{ type: 'text', text: prompt }] }, new AbortController().signal)
      return { handled: true, result: { sessionId, title } }
    }
    case 'student.aiRosterStatus': {
      return { handled: true, result: { ended: isSessionEnded(input.sessionId), overview: store.studentOverview() } }
    }
    case 'student.aiEvaluate': {
      const summary = store.studentSummary(input.studentId)
      const mistakes = store.listMistakes({ studentId: input.studentId, mastery: 'all', limit: 40 })
      if (!mistakes.length) throw new NotebookError('该学生还没有错题记录，录入错题后再生成学情评价。')
      const controller = ctx.get('sessionController')
      const workspace = await ensureWorkspace()
      const { sessionId } = await controller.create({ workspaceId: workspace.id, agentPreset: 'question-bank-intake' })
      const { agent } = await controller.resolveAgent(sessionId)
      await applySessionModel(agent, store.overview().preferences)
      agent.ctx.tools.restrict({ allow: ['qbank_save_student_report'] })
      submitted.add(sessionId)
      const title = 'AI 学情评价 · ' + summary.student.name
      await controller.rename({ sessionId, title })
      const mistakeDigest = mistakes.slice(0, 25).map((m, i) => [
        `${i + 1}. [${m.mastery === 'mastered' ? '已掌握' : '待巩固'}] ${m.question.chapterLabel || '未归类'} · ${m.question.type || '题目'}`,
        m.question.tags?.length ? `知识点：${m.question.tags.join('、')}` : '',
        m.errorType ? `错因：${m.errorType}` : '',
        m.diagnosis ? `诊断：${m.diagnosis}` : '',
        `题干：${m.question.stem.slice(0, 90)}`,
      ].filter(Boolean).join(' | ')).join('\n')
      const prompt = [
        `请你作为经验丰富的任课教师，根据以下学生错题本数据，为「${summary.student.name}」（studentId="${summary.student.id}"）撰写一份简明、有洞察、可直接用于线下辅导或发给家长沟通的学情评价与下阶段提分方向。`,
        `【基础统计】累计错题 ${summary.counts.total} 道，待巩固 ${summary.counts.new + summary.counts.reviewing} 道，已掌握 ${summary.counts.mastered} 道（掌握率 ${summary.masteryRate}%）。`,
        summary.topWeakTags.length ? `【高频薄弱知识点】${summary.topWeakTags.map(t => `${t.tag}(${t.count}题)`).join('、')}` : '',
        summary.errorTypes.length ? `【主要错因分布】${summary.errorTypes.map(e => `${e.type} ${e.percent}%`).join('、')}` : '',
        summary.student.note ? `【学生备注】${summary.student.note}` : '',
        `【错题明细样本】\n${mistakeDigest}`,
        '【内容要求】（字数控制在 260–450 字内，贴合上述错题所属学科，分三小段清晰排版）：',
        '1. 整体学情：客观肯定当前掌握进展，点出整体表现；',
        '2. 关键短板：直指最突出的 2–3 个薄弱知识点与常见失分习惯；',
        '3. 提分方向：给出具体可落地的下一步训练优先级与线下辅导建议（先练什么、怎么抓）。',
        `【必须执行的保存步骤】撰写完成后，立即调用 qbank_save_student_report 工具，传入 studentId="${summary.student.id}" 与完整评价文本 report，保存到错题本档案中。`,
      ].filter(Boolean).join('\n')
      await controller.prompt({ sessionId, mode: 'queue', requestId: randomUUID(), content: [{ type: 'text', text: prompt }] }, new AbortController().signal)
      return { handled: true, result: { sessionId, title, previousReportAt: summary.student.aiReportAt || '' } }
    }
    case 'student.aiEvaluateStatus': {
      const outcome = inspectSessionOutcome(input.sessionId, { maxText: 4000 })
      const summary = input.studentId ? store.studentSummary(input.studentId) : null
      const curAt = summary?.student?.aiReportAt || ''
      const reportUpdated = Boolean(summary?.student?.aiReport && curAt && curAt !== (input.previousReportAt || ''))
      let saved = reportUpdated ? { aiReport: summary.student.aiReport, aiReportAt: curAt } : null
      if (!saved && outcome.ended && outcome.assistantText && !outcome.sessionError && input.studentId) {
        saved = store.saveStudentReport(input.studentId, outcome.assistantText)
      }
      return { handled: true, result: { ...outcome, saved, summary: input.studentId ? store.studentSummary(input.studentId) : null } }
    }
    case 'student.saveReport': {
      return { handled: true, result: store.saveStudentReport(input.studentId, input.report ?? '') }
    }
    case 'mistake.list': return { handled: true, result: store.listMistakes(input) }
    case 'mistake.summary': return { handled: true, result: store.studentSummary(input.studentId) }
    case 'mistake.questionMistakes': return { handled: true, result: store.questionMistakes(input.questionId) }
    case 'mistake.record': {
      const records = Array.isArray(input.records) ? input.records : [input]
      return { handled: true, result: store.recordMistakes({ records }) }
    }
    case 'mistake.update': return { handled: true, result: store.updateMistake(input.id, input) }
    case 'mistake.review': {
      let photo = null
      if (input.photo) {
        const ref = await ctx.attachments.saveImage({
          mediaType: input.photo.mediaType,
          data: Buffer.from(input.photo.data, 'base64'),
          name: input.photo.name,
        })
        const stored = await ctx.attachments.readImage(ref)
        photo = { ...stored.ref, data: stored.data }
      }
      return { handled: true, result: store.reviewMistake(input.id, { outcome: input.outcome, note: input.note || '', photo }) }
    }
    case 'mistake.delete': store.deleteMistake(input.id); return { handled: true, result: null }
    case 'mistake.paperMatrix': return { handled: true, result: store.paperMistakeMatrix(input.paperId, { classId: input.classId || null }) }
    default: return { handled: false }
  }
}

export function registerMistakeStaticRoutes({ route, extMistakesJs }) {
  route('/ext-mistakes.js', (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' })
    res.end(extMistakesJs)
  })
}
