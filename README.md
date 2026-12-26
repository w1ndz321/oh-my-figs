# oh-my-figs

[![打开在线图库](assets/badges/gallery.svg)](https://w1ndz321.github.io/paper-figure-components/)

把论文插图拆成独立的视觉部件，记录每个部件为什么这样画、在整张图中起什么作用。

[![绘图 Skill](assets/badges/skill.svg)](paper-method-figures/SKILL.md)
[![AI 维护规则](assets/badges/agents.svg)](AGENTS.md)
[![MIT 许可证](assets/badges/license.svg)](LICENSE)

## 素材总表

点论文名浏览分组，点部件看画法和作用，再选「在原图中定位」。解读待人工复核。

[**DSGym 图 2**](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/)　32 组解读 · 42 张局部图

<details>
<summary>图 2(a)　任务标准化 · 8 组</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [来源标记](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#source) | 一组文档与来源示例 | 在列出文件格式前交代材料来自哪里 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [文件格式角标](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#formats) | 同一类文件的不同格式 | 交代标准化之前的输入差异 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [标准化漏斗](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#funnel) | 将不同输入统一表示 | 连接多种来源和统一任务对象 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [任务对象四格](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#task) | 一个任务的四个侧面 | 把问题、数据、评价和类型收进同一对象 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [问号气泡](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#prompt) | 任务指令与背景 P | 指出智能体要回答的问题 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [任务文件夹](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#files) | 任务需要的数据文件 D | 把任务定义连到执行端可读取的数据 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [指标折线](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#metric) | 评价指标及配置 M | 说明提交结果将按什么标准评估 |
| [DSGym 图 2(a)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tasks) | [类型清单](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#task-type) | 元数据 Z 中的任务类别 | 区分同一任务结构下的不同类别 |

</details>

<details>
<summary>图 2(b)　智能体交互 · 6 组</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DSGym 图 2(b)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#interaction) | [边框上的机器人](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#agent) | 交互的主体 | 区分发出代码的智能体与执行代码的 Worker |
| [DSGym 图 2(b)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#interaction) | [成对的推理标签](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#reasoning) | 计划或回顾 | 标出多轮交互中反复出现的分析环节 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#interaction) | [可执行代码块](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#code) | 要执行的 Python 代码 | 划清发往执行环境的内容范围 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#interaction) | [执行回显](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#information) | 环境返回的观察结果 | 让读者看到下一轮分析依据什么 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#interaction) | [省略的轮次](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#turns) | 中间若干轮交互 | 压缩时间跨度并保留先后顺序 |
| [DSGym 图 2(b)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#interaction) | [最终回答](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#answer) | 示例提交值 1.1907 | 标明交互何时结束、什么进入评价 |

</details>

<details>
<summary>图 2(c)　分布式执行 · 18 组</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [跨区代码箭头](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#handoff) | 代码从对话区进入执行区 | 用相同首行认出箭头传递的对象 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [执行端的代码卡](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#request) | 代码与分配信息 | 把要运行的片段和接收方关联起来 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [相向的两根箭头](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#exchange) | 代码卡与管理器之间的双向联系 | 区分上下往返与向右派发 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [管理者群像](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#manager) | 中央管理器 | 标出代码请求与多种执行环境的交会点 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [调度动作清单](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#actions) | 分配、转交和检查状态 | 明确管理器负责哪些动作 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [空心与实心分支](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#dispatch) | 可选去向与本次派发 | 从多条连接中指出被选中的执行环境 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [跨区编号](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#worker-id) | 同一执行实例的编号 | 串联卡片、派发说明和目标 Worker |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [持扳手的工人](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#worker) | 执行实例的重复标识 | 让不同环境共享同一个角色 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [标题旁的回转箭头](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#restart) | 环境可重启的一种可能提示 | 区分环境生命周期和单次代码执行 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [两类环境的能力清单](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#workers) | 共有配置与领域扩展 | 通过多出的一行解释为何区分两类环境 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [独立内核](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#kernel) | 每个 Worker 有独立的 Jupyter 内核 | 说明状态在何处保留、在哪里隔离 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [交叉的工具](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#tools) | 可从代码调用的工具 | 把智能体的代码和环境能力联系起来 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [通用程序库](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#libraries) | 两类环境中的常规依赖 | 为辨认领域专用库提供对照 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [生物专用库](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#bio-library) | Bio 环境特有的领域依赖 | 把代码中导入的包和右侧环境选择对应起来 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [挂载卷虚线框](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#mounts) | 同一环境挂载的两类资源 | 限定分组范围，保留不同访问权限 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [代码工作区](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#workspace) | 可写的工作区 | 区分运行时工作空间与只读数据集 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [数据文件夹上的锁](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#lock) | 数据集只读 | 标出两种执行环境共有的权限限制 |
| [DSGym 图 2(c)](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#execution) | [工人旁的省略号](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#more) | 还有其他执行实例 | 用有限版面表示可扩展的执行池 |

</details>

[**DAComp 图 1**](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/)　16 组解读 · 16 张局部图

<details>
<summary>图 1　① 架构设计 · 4 组</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#architecture) | [手持图纸的机器人](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#design) | 规划数据工程的结构 | 用图纸对应左下方待交付的设计规格 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#architecture) | [划线的业务需求](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#request) | 识别停滞的销售机会 | 从自然语言定位下方需要定义的业务对象 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#architecture) | [带来源的表规格](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#spec) | 目标表的名称、用途和上游表 | 连接业务要求与数据依赖 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#architecture) | [带优先级的评分规则](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#rules) | 把业务定义写成可执行的条件 | 让“停滞”对应到时间阈值和评分 |

</details>

<details>
<summary>图 1　② 代码实现 · 4 组</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#implementation) | [键盘前的机器人](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#implement) | 从设计转到编写代码 | 区分构建流水线和更新已有仓库 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#implementation) | [并列的数据来源](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#raw) | 多种原始数据来源 | 让读者辨认数据工程依赖图的输入端 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#implementation) | [有向依赖图](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#dag) | 数据处理中的依赖关系 | 连接原始来源与可供分析的语义层数据 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#implementation) | [语义层数据框](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#semantic) | 供分析使用的语义层数据 | 标出数据工程的产出与分析任务的输入 |

</details>

<details>
<summary>图 1　③ 仓库演化 · 4 组</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#evolution) | [手持扳手的机器人](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#robot) | 修改已有系统 | 用道具区分代码实现与维护 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#evolution) | [业务提问气泡](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#bubble) | 业务方提出新问题 | 提示仓库更新可能回应的需求 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#evolution) | [并排的目录树](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#tree) | 已有仓库和更新结果 | 区分创建新系统与修改已有代码 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#evolution) | [目录旁的改动数量](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#counts) | 修复或新增的数量 | 把每项改动对应到具体目录层级 |

</details>

<details>
<summary>图 1　④ 开放式分析 · 4 组</summary>

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#analysis) | [查看图表的机器人](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#analyse) | 分析数据并形成判断 | 把语义层数据与报告、洞察和图表联系起来 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#analysis) | [带数字的报告](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#report) | 用限定完整的数字描述现象 | 展示开放式分析报告应给出哪些依据 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#analysis) | [独立的洞察卡](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#insight) | 对业务现象的解释 | 分开呈现观察结果与业务判断 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#analysis) | [并排的图表缩略图](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#visuals) | 多种可视化产物 | 把图形交付物和两类文字产物并列展示 |

</details>

论文全文　[DSGym · PDF 第 3 页](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/DSGym-2601.16344v1.pdf#page=3)　[DAComp · PDF 第 2 页](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/DAComp-ICLR-2026.pdf#page=2)

## 使用

- **画图**　把 [paper-method-figures](paper-method-figures/) 整个目录交给支持 Skill 的助手，或让它先读目录中的 `SKILL.md`。脚本和示例按需使用。
- **更新**　可以直接告诉助手「先读根目录 AGENTS.md，只新增这篇论文图 3 中的回箭头，同步总表，列出待核项」。

## 许可与论文出处

本项目的原创代码、Skill、文档、部件解读和教学示意图采用 [MIT 许可证](LICENSE)。复制或分发全部或实质性部分时，请保留版权和许可声明。

论文和插图依原许可署名，均不纳入 MIT。PDF 保持原样，原图与部件从论文插图或 PDF 图层提取，定位框仅在查看时叠加。第三方图标、商标和字体的权利归各自权利人。

- Fan Nie 等，[DSGym，arXiv v1](https://arxiv.org/abs/2601.16344v1)，第 3 页图 2，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- Fangyu Lei 等，[DAComp，ICLR 2026](https://proceedings.iclr.cc/paper_files/paper/2026/hash/aad9770292214981177c694368fae6e2-Abstract-Conference.html)，第 2 页图 1，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)（[会议授权记录](https://openreview.net/forum?id=EtzJy9yI5J)）。图 1 与 [arXiv v1](https://arxiv.org/abs/2512.04324v1) 相同，仓库收录会议版 PDF。

**Contributor**　Codex
