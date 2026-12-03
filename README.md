# DSH 题库登记 (`dsh-question-bank`)

面向 **DeepSeek Harness (DSH)** 的本地化教师题库登记插件。支持在桌面端通过 **截图粘贴、拖拽或拍照上传** 智能录题，自动完成 **去手写干扰、LaTeX 公式转写、章节归类、重复题拦截、矢量配图重绘** 与 **多维检索校对**，所有题目与图片均安全保存在本机 SQLite 数据库中。

> 当前版本为 **v1.1.0**（专注「题库登记与整理」核心闭环）；学生错题人关联、错因统计与卷面组卷等能力规划在 **v2.0** 拓展。

---

## 界面预览

### 1. 智能录题（首屏默认入口）
支持点击上传、拖拽图片及全局 `Ctrl / ⌘ + V` 直接粘贴截图；默认由 AI 自动判断归属章节（匹配不到自动存入「未归类」），也可一键切换手动指定章节；底部悬浮栏支持补充说明与快捷选项开关。

![智能录题首屏](docs/screenshots/intake.png)

发送后提供实时扫描光束动效、进度提示与耗时计数；若配置的自定义模型不支持图片输入，会根据模型真实返回提示并支持一键切换其他模型：

![AI 扫描识别加载状态](docs/screenshots/intake-scanning.png)

### 2. 题库管理与矢量配图展示
左侧采用无冗余下拉框的轻量目录树（`全部题目` / `未归类` / 学科胶囊 / 可折叠教材章节树）；右侧支持多维筛选、重复题检测、`卡片模式 / 列表模式` 切换与同章节递增编号（`#001`, `#002`…）。

- **纯文字题**：列表不展示无关整页原图，详情页收纳原图并支持弹框查看；
- **带图题**：题干下方直接换行展示清晰配图；当原图含手绘辅助线、涂鸦或倾斜时，优先展示 AI 用代码重绘的纯净矢量 SVG 图。

![题库管理卡片视图](docs/screenshots/bank-cards.png)

完整适配 DeepSeek Harness 深色模式与对话右侧紧凑侧栏：

![深色模式题库视图](docs/screenshots/dark-mode.png)

### 3. 口语化 AI 建目录 & AI 代码重绘纯净配图
新建目录支持直接用日常口语描述教材与章节（如 *“帮我建浙教版七年级上册数学目录，包括有理数、实数、代数式、一元一次方程”*），由 AI 自动批量创建三级教学目录；同时所有插件工具默认对任意会话开放。

![口语化 AI 建目录](docs/screenshots/ai-folders.png)

面对拍照倾斜、红笔批注或学生手绘辅助线，除录题时自动触发矢量重绘外，详情页也可随时点击 **「AI 重绘配图」** 让模型对照原图用 SVG 代码生成纯净黑白矢量图，并可在灯箱中与来源原图一键对照：

![AI 代码重绘纯净配图](docs/screenshots/detail-redraw.png)

### 4. 模型选择与录题偏好设置
自动拉取 DSH 已配置的模型列表与识图能力标签，可为「题库登记」指定专用默认模型（不影响 DSH 其他对话的全局默认模型），同时支持 JSON 全量备份、恢复与安全清空。

![设置与模型配置](docs/screenshots/settings.png)

---

## 核心特性

- **拍照 / 截图一键智能录题**：支持点击、拖拽与 `Ctrl / ⌘ + V` 粘贴截图；每次录题在「题库登记 · 录题」工作区留存完整识别与工具调用轨迹。
- **AI 自动归类与「未归类」兜底**：默认由模型匹配现有教学目录，无对应章节自动存入「未归类」，避免强行塞进无关章节；录题时也可临时切回手动指定。
- **防重护栏与重复题检测**：数据库内置章节标签 `chapter_label`、知识点文本 `tags_text` 与去格式题干指纹 `stem_norm`；AI 入库前先按章节和知识点缩小范围查重，底层命中完全相同题干自动合并来源；题库顶部提供「重复题检测」扫描清理。
- **同章节递增编号**：同一章节（含「未归类」）内自动分配 `#001`、`#002`… 递增编号，支持按编号直接检索，跨章移动自动重排。
- **拍照倾斜 / 辅助线矢量重绘兜底**：支持 AI 用经过严格消毒过滤（剥离 `<script>` / 事件 / 外链，以 `<img>` 沙箱渲染）的 SVG 矢量代码重绘纯净原题图形，并保留原图随时对照。
- **全套工具对任意会话开放**：无需局限于插件页面，在 DSH 任意对话中均可直接让 AI 帮你建目录、查重、批量归类未归类试题或完善解析。
- **低干扰管理与二次确认**：学科、教材、章节与题目均支持删除并带二次确认；删除目录时自动将其下已有题目安全移入「未归类」，防止误删丢题。
- **零外部运行时依赖**：基于 Node.js 24 内置 `node:sqlite` 本地存储，内置离线 KaTeX MathML 公式渲染器，支持 62 MB 以内便携 JSON 备份与跨设备恢复。

---

## 安装与使用

### 环境要求
- **DeepSeek Harness (DSH)** `0.2.2-rc.5` 或兼容版本
- **Node.js** `>= 24.9.0`（开发与运行测试）

### 安装到 DSH 桌面端

#### 方式一：直接从 npm 安装（推荐，国内镜像同样可用）

```powershell
# Windows（请按本机实际 DSH 路径调整）
& 'D:/utils/dsh/resources/runtime/cli/bin/dsh.cmd' plugin --profile desktop add dsh-question-bank
```

```bash
# macOS / Linux
dsh plugin --profile desktop add dsh-question-bank
```

#### 方式二：离线通过 `.tgz` 安装包安装

从源码目录执行 `npm pack`（或下载 Release 中的 `dsh-question-bank-1.0.0.tgz`）：

```powershell
# Windows 示例
& 'D:/utils/dsh/resources/runtime/cli/bin/dsh.cmd' plugin --profile desktop add './dsh-question-bank-1.0.0.tgz'
```

```bash
# macOS / Linux 示例
dsh plugin --profile desktop add ./dsh-question-bank-1.0.0.tgz
```

重启 DeepSeek Harness 后，点击左侧栏 **「题库登记」** 即可开始使用；也可在任意对话顶部点击「题库登记」打开右侧紧凑侧栏。

---

## 开放给所有对话的 AI 工具

本插件向 DSH 注册了以下 9 个通用工具，在任意会话中均可直接口语指挥 AI 操作本地题库：

| 工具名 | 能力说明 |
| :--- | :--- |
| `qbank_context` | 获取当前教学目录、各章节题量、录题偏好及当前会话最近的图片附件 |
| `qbank_manage_folders` | 批量创建「学科 / 教材 / 章节」路径、添加/重命名/删除目录节点 |
| `qbank_check_duplicates` | 按章节、章节标签或知识点缩小范围，检测题库中完全相同或高度相似的题目 |
| `qbank_preview_crop` | 两步精准裁图预览：将 AI 初估红框放大并叠加外框 20 格 0–1000 蓝色标尺供目视自检修正 |
| `qbank_preview_svg` | SVG 重绘自检：将 AI 编写的矢量配图渲染为实际效果图供与原图逐项比对修正 |
| `qbank_save` | 结构化批量入库（内置防重合并、同章递增编号、附图框选与矢量 SVG 重绘） |
| `qbank_search` | 按章节、未归类、题型、知识点、编号或关键词检索试题 |
| `qbank_get_question` | 读取单道试题的完整正文、答案、解析、附图与来源记录 |
| `qbank_update_question` | 修改试题的归属章节、标题、题型、知识点、答案、解析、矢量图或核对状态 |

---

## 项目结构

```text
dsh-question-bank/
├── host.js                 # DSH 宿主端：注册 9 个 AI 工具、本地 HTTP API、模型列表与会话调度
├── store.js                # SQLite 数据层（schema v3 自动迁移、查重指纹、SVG 消毒、备份恢复）
├── cordis.patch.yml        # DSH 插件装配与「题库登记助手」Agent Preset 配置
├── client/
│   ├── client.js           # 前端工作台（React 无构建直出：智能录题 / 题库 / 详情核对 / 设置）
│   ├── notebook.css        # 明暗主题与容器查询响应式样式
│   └── vendor/             # 随包分发的离线 KaTeX 渲染器及其许可证
├── test/
│   ├── store.test.js       # 数据层、防重、编号、SVG 消毒与目录删除测试
│   └── host.test.js        # 工具注册与跨会话调用测试
└── docs/screenshots/       # README 展示截图
```

---

## 本地开发与测试

```bash
# 运行全部单元测试（无需安装任何外部 npm 依赖）
npm test

# 打包发布 tgz
npm pack
```

---

## 数据存储与隐私

- 数据库默认保存于 DSH 数据目录：`~/.dsh/plugins-data/question-bank/question-bank.sqlite`（可通过 `DSH_HOME` 覆盖）。
- 图片以 SHA-256 去重后的二进制形式保存在本地 SQLite 中，不上传至任何第三方题库服务。
- 执行「恢复备份」或「清空题库」前，插件会自动在 `plugins-data/question-bank/backups/` 目录留存一份恢复前快照。
- 恢复功能同时兼容旧版 `dsh-error-notebook` 导出的 JSON 备份文件。

---

## v2.0 规划方向

- [ ] 错题人 / 班级维度关联与高频错题统计
- [ ] 题篮组卷与 Word / PDF 讲评讲义导出
- [ ] 批量多图连续上传与批量 AI 归类向导

---

## 致谢与许可

交互与插件接入方式参考了以下 DSH 生态开源项目：
- [dsh-aurabot-qq](https://github.com/aureth-labs/dsh-aurabot-qq)
- [dsh-marktext](https://github.com/Roland0511/dsh-marktext)
- [DSH-better-sidebar](https://github.com/omdsh-dev/DSH-better-sidebar)

本项目基于 [MIT License](LICENSE) 开源；内置 KaTeX 许可证见 [client/vendor/LICENSE](client/vendor/LICENSE)。
