# Paper Figure Components · 论文插图部件库

[![打开在线图库](assets/badges/gallery.svg)](https://w1ndz321.github.io/paper-figure-components/)

把论文插图拆成独立的视觉部件，记录每个部件为什么这样画、在整张图中起什么作用。

[![绘图 Skill](assets/badges/skill.svg)](paper-method-figures/SKILL.md)
[![AI 维护规则](assets/badges/agents.svg)](AGENTS.md)
[![MIT 许可证](assets/badges/license.svg)](LICENSE)

## 素材总表

点论文名看全图，点部件名看对应解读。点击裁片可在原图中定位。解读待人工复核。

| 论文与图号 | 素材 | 表达含义 | 全图作用 |
|---|---|---|---|
| [DSGym 图 2](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/) | [标准化漏斗](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#funnel) | 将不同格式的输入统一表示 | 连接多种来源和统一任务对象 |
| [DSGym 图 2](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/) | [文件夹上的锁](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/#lock) | 数据集只读 | 标出两种执行环境共有的权限限制 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/) | [并排的目录树](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#tree) | 既有仓库和更新结果 | 区分创建与修改已有代码 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/) | [行内数量](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#counts) | 修复或新增的数量 | 把每项改动对应到具体目录层级 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/) | [提问气泡](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#bubble) | 业务问题 | 提示仓库演化可能回应的需求 |
| [DAComp 图 1](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/) | [手持扳手的机器人](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/#robot) | 维护动作 | 用道具区分相邻的实现与维护任务 |

论文全文　[DSGym · PDF 第 3 页](https://w1ndz321.github.io/paper-figure-components/assets/DSGym/DSGym-2601.16344v1.pdf#page=3)　[DAComp · PDF 第 2 页](https://w1ndz321.github.io/paper-figure-components/assets/DAComp/DAComp-ICLR-2026.pdf#page=2)

## 使用

- **画图**　把 [paper-method-figures](paper-method-figures/) 整个目录交给支持 Skill 的助手，或让它先读目录中的 `SKILL.md`。脚本和示例按需使用。
- **更新**　可以直接告诉助手「先读根目录 AGENTS.md，只新增这篇论文图 3 中的回箭头，同步总表，列出待核项」。

## 许可与论文出处

本项目的原创代码、Skill、文档、部件解读和教学示意图采用 [MIT 许可证](LICENSE)。复制或分发全部或实质性部分时，请保留版权和许可声明。

论文和插图依原许可署名，均不纳入 MIT。PDF 保持原样，原图与部件由论文插图截取，定位框仅在查看时叠加。第三方图标、商标和字体的权利归各自权利人。

- Fan Nie 等，[DSGym，arXiv v1](https://arxiv.org/abs/2601.16344v1)，第 3 页图 2，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- Fangyu Lei 等，[DAComp，ICLR 2026](https://proceedings.iclr.cc/paper_files/paper/2026/hash/aad9770292214981177c694368fae6e2-Abstract-Conference.html)，第 2 页图 1，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)（[会议授权记录](https://openreview.net/forum?id=EtzJy9yI5J)）。图 1 与 [arXiv v1](https://arxiv.org/abs/2512.04324v1) 相同，仓库收录会议版 PDF。

**Contributor**　Codex
