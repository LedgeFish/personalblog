# notes

这里放随笔的独立静态 HTML 文章，首页 `index.html#blog` 的便签会链接到这里。

## 当前文章

- `papercut-site-intro.html` — 一张纸的网页：剪纸工坊是怎么搭出来的
- `animal-cards.html` — 「猜猜我是谁」：把一只动物翻过来给你看
- `xiaoyu-schedule-intro.html` — 小鱼日程：把一天排成便签
- `wingspan-mod-intro.html` — 让大模型坐上鸟桌：展翅翱翔 AI 模组导览
- `tongyan-project-intro.html` — 同砚：一个坐在旁边的同学

## 排序与新增

- 便签按文件真实修改时间排序：主页每张便签的 `data-mtime` 是 Unix 毫秒时间戳。
- 前 3 篇（mtime 最新）默认显示，其余收进第四格「早期便签」堆；展开按钮可以打开全部早期文章。
- 新增或修改文章后，在站点根目录运行：`node images/notes/sync-mtimes.cjs`。
- 脚本会读取每张便签 `href="images/notes/....html"` 对应文件的 mtime，并写回 `data-mtime`。

## 统一结构

- 主页上每张便签都是一整行：`a.post-item > .post-icon + h3.post-title + .post-tags > .post-tag + .post-preview`。
- 所有标签统一用 `<span class="post-tag">标签文字</span>`，文章页也用 `.post-tags > .post-tag`。
- 新增便签时复制一张现有的 `<a class="post-item">` 结构，再运行 `node images/notes/sync-mtimes.cjs`。
