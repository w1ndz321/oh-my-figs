# oh-my-figs

[![打开在线图库](assets/badges/gallery.svg)](https://w1ndz321.github.io/oh-my-figs/)

把论文插图拆成独立的视觉部件，记录每个部件为什么这样画、在整张图中起什么作用。

[![绘图 Skill](assets/badges/skill.svg)](paper-method-figures/SKILL.md)
[![AI 维护规则](assets/badges/agents.svg)](AGENTS.md)
[![MIT 许可证](assets/badges/license.svg)](LICENSE)

## 素材总表

点论文名浏览分组，点部件看画法和作用，再选「在原图中定位」。解读待人工复核。

[**DSGym 图 2**](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/)　32 个部件解读 · 42 张局部图

<details>
<summary>图 2(a)　任务标准化 · 8 个部件</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [来源标记](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#source) | 一组文档与来源示例 | 在列出文件格式前交代材料来自哪里 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [文件格式角标](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#formats) | 同一类文件的不同格式 | 交代标准化之前的输入差异 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [标准化漏斗](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#funnel) | 将不同输入统一表示 | 连接多种来源和统一任务对象 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [任务对象四格](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#task) | 一个任务的四个侧面 | 把问题、数据、评价和类型收进同一对象 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [问号气泡](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#prompt) | 任务指令与背景 P | 指出智能体要回答的问题 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [任务文件夹](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#files) | 任务需要的数据文件 D | 把任务定义连到执行端可读取的数据 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [指标折线](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#metric) | 评价指标及配置 M | 说明提交结果将按什么标准评估 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tasks) | [类型清单](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#task-type) | 元数据 Z 中的任务类别 | 区分同一任务结构下的不同类别 |

</details>

<details>
<summary>图 2(b)　智能体交互 · 6 个部件</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DSGym 图 2(b)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#interaction) | [边框上的机器人](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#agent) | 交互的主体 | 区分发出代码的智能体与执行代码的 Worker |
| [DSGym 图 2(b)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#interaction) | [成对的推理标签](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#reasoning) | 计划或回顾 | 标出多轮交互中反复出现的分析环节 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#interaction) | [可执行代码块](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#code) | 要执行的 Python 代码 | 划清发往执行环境的内容范围 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#interaction) | [执行回显](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#information) | 环境返回的观察结果 | 让读者看到下一轮分析依据什么 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#interaction) | [省略的轮次](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#turns) | 中间若干轮交互 | 压缩时间跨度并保留先后顺序 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#interaction) | [最终回答](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#answer) | 示例提交值 1.1907 | 标明交互何时结束、什么进入评价 |

</details>

<details>
<summary>图 2(c)　分布式执行 · 18 个部件</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [跨区代码箭头](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#handoff) | 代码从对话区进入执行区 | 用相同首行认出箭头传递的对象 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [执行端的代码卡](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#request) | 代码与分配信息 | 把要运行的片段和接收方关联起来 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [相向的两根箭头](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#exchange) | 代码卡与管理器之间的双向联系 | 区分上下往返与向右派发 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [管理者群像](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#manager) | 中央管理器 | 标出代码请求与多种执行环境的交会点 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [调度动作清单](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#actions) | 分配、转交和检查状态 | 明确管理器负责哪些动作 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [空心与实心分支](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#dispatch) | 可选去向与本次派发 | 从多条连接中指出被选中的执行环境 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [跨区编号](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#worker-id) | 同一执行实例的编号 | 串联卡片、派发说明和目标 Worker |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [持扳手的工人](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#worker) | 执行实例的重复标识 | 让不同环境共享同一个角色 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [标题旁的回转箭头](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#restart) | 环境可重启的一种可能提示 | 区分环境生命周期和单次代码执行 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [两类环境的能力清单](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#workers) | 共有配置与领域扩展 | 通过多出的一行解释为何区分两类环境 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [独立内核](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#kernel) | 每个 Worker 有独立的 Jupyter 内核 | 说明状态在何处保留、在哪里隔离 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [交叉的工具](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#tools) | 可从代码调用的工具 | 把智能体的代码和环境能力联系起来 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [通用程序库](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#libraries) | 两类环境中的常规依赖 | 为辨认领域专用库提供对照 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [生物专用库](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#bio-library) | Bio 环境特有的领域依赖 | 把代码中导入的包和右侧环境选择对应起来 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [挂载卷虚线框](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#mounts) | 同一环境挂载的两类资源 | 限定分组范围，保留不同访问权限 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [代码工作区](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#workspace) | 可写的工作区 | 区分运行时工作空间与只读数据集 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [数据文件夹上的锁](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#lock) | 数据集只读 | 标出两种执行环境共有的权限限制 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#execution) | [工人旁的省略号](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/#more) | 还有其他执行实例 | 用有限版面表示可扩展的执行池 |

</details>

[**DAComp 图 1**](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/)　16 个部件解读 · 16 张局部图

<details>
<summary>图 1　① 架构设计 · 4 个部件</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#architecture) | [手持图纸的机器人](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#design) | 规划数据工程的结构 | 用图纸对应左下方待交付的设计规格 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#architecture) | [划线的业务需求](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#request) | 识别停滞的销售机会 | 从自然语言定位下方需要定义的业务对象 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#architecture) | [带来源的表规格](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#spec) | 目标表的名称、用途和上游表 | 连接业务要求与数据依赖 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#architecture) | [带优先级的评分规则](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#rules) | 把业务定义写成可执行的条件 | 让“停滞”对应到时间阈值和评分 |

</details>

<details>
<summary>图 1　② 代码实现 · 4 个部件</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#implementation) | [键盘前的机器人](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#implement) | 从设计转到编写代码 | 区分构建流水线和更新已有仓库 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#implementation) | [并列的数据来源](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#raw) | 多种原始数据来源 | 让读者辨认数据工程依赖图的输入端 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#implementation) | [有向依赖图](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#dag) | 数据处理中的依赖关系 | 连接原始来源与可供分析的语义层数据 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#implementation) | [语义层数据框](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#semantic) | 供分析使用的语义层数据 | 标出数据工程的产出与分析任务的输入 |

</details>

<details>
<summary>图 1　③ 仓库演化 · 4 个部件</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#evolution) | [手持扳手的机器人](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#robot) | 修改已有系统 | 用道具区分代码实现与维护 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#evolution) | [业务提问气泡](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#bubble) | 业务方提出新问题 | 提示仓库更新可能回应的需求 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#evolution) | [并排的目录树](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#tree) | 已有仓库和更新结果 | 区分创建新系统与修改已有代码 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#evolution) | [目录旁的改动数量](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#counts) | 修复或新增的数量 | 把每项改动对应到具体目录层级 |

</details>

<details>
<summary>图 1　④ 开放式分析 · 4 个部件</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#analysis) | [查看图表的机器人](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#analyse) | 分析数据并形成判断 | 把语义层数据与报告、洞察和图表联系起来 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#analysis) | [带数字的报告](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#report) | 用限定完整的数字描述现象 | 展示开放式分析报告应给出哪些依据 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#analysis) | [独立的洞察卡](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#insight) | 对业务现象的解释 | 分开呈现观察结果与业务判断 |
| [DAComp 图 1](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#analysis) | [并排的图表缩略图](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/#visuals) | 多种可视化产物 | 把图形交付物和两类文字产物并列展示 |

</details>

论文全文　[DSGym · PDF 第 3 页](https://w1ndz321.github.io/oh-my-figs/assets/DSGym/DSGym-2601.16344v1.pdf#page=3)　[DAComp · PDF 第 2 页](https://w1ndz321.github.io/oh-my-figs/assets/DAComp/DAComp-ICLR-2026.pdf#page=2)

## 使用

### 从部件到绘图方案

1. 离线打开本地 [`index.html`](index.html)。在「按部件检索」里选「选作参考」，可换查询继续选另一篇；点「绘图方案」查看同一清单。清单分别显示**结构含义**（现有图库解读，待复核）、你写的**选择理由**和**我的变更**。引用与原图框随部件保留；用「部件与原图定位」在新标签页打开图库，再选「在原图中定位」。
2. 在「我的布局」改模块文字，按需添加、删除、上移或下移（最多 8 个）。**顺序流程**按模块顺序串联，**并行汇合**把首尾作为共同输入和输出、中间作为分支（至少 4 个模块）。并行预览默认显示全图。点「放大查看」可左右滚动查看细节，点「查看全图」恢复原比例。布局只是骨架，不会从参考复制形状、图标或文字。
3. 要在 draw.io 里继续改图，先填好每个模块的文字，再点「下载可编辑 draw.io」。默认只导出布局、文字和连接各节点的箭头。需要出处时，勾选「包含出处」即可增加一页文字来源。两种画稿都不会导出选择理由、变更笔记、原图或裁片。
4. 要在其他矢量编辑器中修改，下载 SVG。每组矩形与文字按模块编号整理，箭头独立保留。需要把理由和变更交给合作者时，下载绘图指令 TXT。

### 自由画布（新画稿）

1. 在「我的布局」下点「进入自由画布」，固定模板会复制为一份独立画稿；旧版方案、参考和 `figure-plan.json` 不会被改写。画布固定为 1200 × 720，只有原创矩形、文字和连线，不会拉伸或嵌入位图。
2. 拖动模块移动位置，选中后在右侧输入框改名；「添加连线」后依次点起点和终点，点线后用「删除选中」删线。键盘可用 `Tab` 访问模块和连线，`Enter`/空格选择起终点，方向键每次移动模块 10 个画布单位，`F2` 编辑名称，`Delete` / `Backspace` 删除选中项；`Ctrl/Cmd-Z` 撤销，`Ctrl/Cmd-Shift-Z` 或 `Ctrl/Cmd-Y` 重做。焦点会在重绘后保留并自动滚动到屏幕外的节点；输入法组合输入不会触发画布快捷键。「回到自动布局」只重排位置，保留手动连线。鼠标、触控笔和手机指针均使用同一套指针操作。
3. 自由画布的「下载 SVG」和「下载 draw.io」使用当前模块位置、文字及绑定端点；「另存可编辑画稿 JSON」生成独立的 `free-figure.canvas.json`。导入会先校验尺寸、模块、连线和端点，再在确有未保存改动时确认替换；读取期间若当前画布、输入框或另一项导入发生变化，旧请求不会覆盖新内容。该 JSON 不包含出处、选择理由或变更笔记，不能当作旧版 `figure-plan.json` 打开。

选中模块才可改名；反向连线分开显示和导出，删去一条后另一条恢复直线。关闭画布仅在本页保留工作；可用「继续自由画布」，同模板也会直接续编。不同模板或导入画稿会在替换未保存内容前确认；回到自动布局可撤销。关闭页面或刷新前请先保存 JSON。

新名称和旧方案转入均限单行、120 个 UTF-16 单位、XML 1.0 可保留字符；空名称、空格、制表符和 DEL（U+007F）原样保存。若旧方案含不能转换的字符，会指出模块并保留原稿。已保存的旧自由画稿仍可导入和原样保存原有长标签（文件限 1 MiB），改名时才应用新输入限制。

**离线复验**　在本目录运行 `node --test --test-concurrency=1 scripts/check_canvas_pairs.cjs`（无需浏览器）。

### 在另一台电脑继续画

1. 点「保存草稿 JSON」，手动下载 `figure-plan.json`。草稿是未加密的 UTF-8 文本，包含模块、选择理由和我的变更；请只交给信任的人。它只用相对链接标识参考，不打包出处文字、图片、裁片或网页。
2. 把文件移到另一台电脑，离线打开包含所选参考的图库首页。在「绘图方案」里点「打开草稿 JSON」，选文件并确认替换。图库会按相对链接恢复出处、结构含义和原图框；模块和笔记只按纯文本使用。取消、文件不合规或等待期间改动当前方案时，不会覆盖现有内容。若要保留两份方案，请先保存现有草稿。
3. 版本 1 支持 1–8 个单行模块（可留空）、0–48 条不重复的图库参考，文件最大 1 MiB。字数沿用输入框的 UTF-16 计数：模块 120，理由、变更各 2000；常见 emoji 如 🧪 占 2 个单位。并行草稿不足 4 个模块也能保存和打开，补齐后才能预览或导出成品。浏览器若拦截下载，请检查下载列表与设置，必要时重试。

关闭方案（包括 `Esc`）不清空本页草稿。刷新会清空；没有账户、浏览器存储、同步或自动保存。无脚本时仍可打开部件深链，但不能编排、导出或打开草稿。

**草稿复验**　在本地运行 `node --test scripts/check_draft.cjs` 和 `python3 -B scripts/verify_draft_browser.py --static`，不需要浏览器、服务器或额外依赖。在允许启动浏览器、且已预装 Playwright 与 Chromium 的离线环境，可运行 `python3 -B scripts/verify_draft_browser.py --executable-path "$CHROMIUM" --scratch-dir "$SCRATCH"`。`$SCRATCH` 是已获授权的临时目录。

### 从草稿生成图稿

也可以在仓库根目录用 Python 3.9 或更新版本把 JSON 草稿转成 draw.io 图稿。将示例路径替换成自己的草稿文件。输出文件已存在时，请另取文件名。

```sh
python3 -B scripts/plan_to_drawio.py docs/examples/plan.json plan.drawio
```

[格式、引用和限制](docs/plan-to-drawio.md) · [可导入图库的示例草稿](docs/examples/plan.json)

**维护与复验**　改动图库后用 `python3 -B scripts/build_index.py` 重建。生成区包含部件出处和原图框，不要手改。用 `python3 -B scripts/check_index.py`、`node --test scripts/check_plan.cjs scripts/check_free_canvas.cjs` 和 `python3 -B scripts/check_plan.py` 复验。允许启动浏览器的隔离环境可用预装 Playwright 和 Chromium 执行 `python3 -B scripts/verify_plan_browser.py --executable-path "$CHROMIUM" --scratch-dir "$SCRATCH"`；不需要服务器。

- **按图意查找部件**　在首页「按部件检索」中输入 `只读` 或 `DSGym lock`，点开「数据文件夹上的锁」，再选「在原图中定位」。也可以用简短描述查找。检索在浏览器本地完成，依据部件名、图中说明和部分中英文对应词排序。长句和陌生术语可能漏检，试试只留一个关键概念。
- **回到浏览**　按回车保留带 `?q=` 的链接。清除输入可恢复原顺序，浏览器返回和前进可重看已确认的查询。关闭脚本仍可浏览部件。分享链接前留意其中的搜索词。
- **重建与回归**　在仓库根目录运行 `python3 scripts/build_index.py` 从现有解读重建首页索引。用 `python3 scripts/build_index.py --check` 和 `python3 scripts/check_index.py` 核对首页、48 个部件、7 个分组、深链、图片与定位框。运行 `node scripts/check_gallery.cjs` 验证实际排序脚本。有 Python Playwright 和 Chrome 时，可用 `python3 scripts/verify_browser.py --channel chrome` 在本地文件模式验证手机宽度、输入法、浏览历史和无脚本回退。
- **画图**　把 [paper-method-figures](paper-method-figures/) 整个目录交给支持 Skill 的助手，或让它先读目录中的 `SKILL.md`。脚本和示例按需使用。
- **更新**　可以直接告诉助手「先读根目录 AGENTS.md，只新增这篇论文图 3 中的回箭头，同步总表，列出待核项」。

## 许可与论文出处

本项目的原创代码、Skill、文档、部件解读和教学示意图采用 [MIT 许可证](LICENSE)。复制或分发全部或实质性部分时，请保留版权和许可声明。

论文和插图依原许可署名，均不纳入 MIT。PDF 保持原样，原图与部件从论文插图或 PDF 图层提取，定位框仅在查看时叠加。第三方图标、商标和字体的权利归各自权利人。

- Fan Nie 等，[DSGym，arXiv v1](https://arxiv.org/abs/2601.16344v1)，第 3 页图 2，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- Fangyu Lei 等，[DAComp，ICLR 2026](https://proceedings.iclr.cc/paper_files/paper/2026/hash/aad9770292214981177c694368fae6e2-Abstract-Conference.html)，第 2 页图 1，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)（[会议授权记录](https://openreview.net/forum?id=EtzJy9yI5J)）。图 1 与 [arXiv v1](https://arxiv.org/abs/2512.04324v1) 相同，仓库收录会议版 PDF。

**Contributor**　Codex
