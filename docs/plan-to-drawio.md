# 将绘图方案导出为可编辑的 draw.io

打开图库的「绘图方案」，在布局里填写模块，点击「下载可编辑 draw.io」。默认文件只有布局。勾选「包含出处」后会增加一页来源。更换参考、重置方案或打开另一份草稿后，请重新选择是否包含出处。两种文件都省略理由和变更笔记。\n\n命令行也可以从 v1 草稿 JSON 生成同类文件。需要 Python 3.9+ 标准库，无需联网。

```sh
python3 -B scripts/plan_to_drawio.py docs/examples/plan.json plan.drawio
```

- 输出是未压缩的原生 `.drawio` XML。每个形状及其标签都可独立编辑，箭头通过节点 ID 绑定两端，不是背景图或固定像素线。顺序流程自上向下；并行汇合首尾为输入和输出，中间按原顺序排成分支。拖动节点应由编辑器按端点重新绘制连接；本项目只验证 XML 端点关系，未运行第三方编辑器。
- 默认只生成「布局」页。加 `--include-sources` 后，有引用时增加「来源」页，按草稿顺序列出图库部件名、引文及相对出处（普通文本而非超链接）。不会复制理由、变更、原图、裁片、图库说明或链接目标。脚本始终从它随附的首页图库索引解析出处，不从当前目录或输入 `href` 打开文件。
- 输出父目录必须已存在，文件名须以 `.drawio` 结尾。已有文件（包括符号链接）不覆盖；校验未通过不会创建文件。若发生写入错误，新文件可能不完整，勿将其作为成功结果使用。退出码 `0` 表示运行成功，`1` 表示校验或 I/O 失败，`2` 表示命令用法错误。

可单独检查草稿，不生成文件：

```sh
python3 -B scripts/plan_to_drawio.py docs/examples/plan.json --check
```

`--check` 会区分可导出和合法但未完成的草稿，两者都返回 `0`；少于 4 个模块的并行草稿或空白标签不能生成图。

## v1 草稿约定

参考 [`examples/plan.json`](examples/plan.json)。在图库选择「绘图方案」中的「保存草稿 JSON」即可得到此格式。命令行工具会额外检查布局是否完整。

- UTF-8 JSON，可含一个 UTF-8 BOM，最多 1 MiB。顶层只允许 `format`、`version`、`layout`、`modules`、`references`。`format` 固定为 `"oh-my-figs/plan"`，`version` 必须是整数 `1`，`layout` 为 `"pipeline"` 或 `"parallel"`。不接受重复字段。
- `modules` 按页面当前顺序排列，含 1–8 个单行字符串，各至多 120 个 UTF-16 码元。导出时去掉首尾空白，制表符转为空格，并按节点宽度加换行；同一行可混用中英文和 emoji。换行会尽量保留常见组合字符与 emoji 序列，不做完整的字体测量或 Unicode 字素分段。
- `references` 按页面当前顺序排列，含 0–48 个对象，只含 `href`、`reason`、`change`。`href` 须精确匹配现有图库的部件链接且不重复（包括大小写、文件名和锚点）；不接受外部 URL 或分组锚点。`reason`、`change` 各可为空或多行，最多 2000 个 UTF-16 码元，与网页控件的 `maxLength` 一致，例如 `🧪` 计两个码元。不要在草稿填入个人信息；模块标签为用户可见的普通文本，脚本只转义，不识别其语义。

## 离线验证

运行下面的测试，检查 XML 节点和连线、来源页、单词换行、中文和 emoji、输入上限及同名文件保护。最后一项对比同一份草稿在 JavaScript 和 Python 中生成的节点坐标、标签、端点与来源。

```sh
python3 -B -m unittest discover -s scripts -p test_plan_to_drawio.py -v
node --test scripts/check_plan.cjs scripts/check_draft.cjs
python3 -B scripts/verify_drawio.py
```

安装了 Playwright 和 Chrome 的环境可离线运行 `python3 -B scripts/verify_drawio_browser.py --channel chrome`。它在三种宽度下操作页面，解析下载的图稿，检查出处、笔记和重置后的勾选状态。若已安装 Chromium，可改用 `--executable-path` 指定浏览器程序。

这些测试检查文件内容，未在第三方编辑器内操作。实际字体、折行和拖动后的连线路径仍取决于编辑器。
