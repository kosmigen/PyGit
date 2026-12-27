---
title: 编辑与发布文档
permalink: /editing/
---

## 修改现有内容

正文写在各页的 Markdown 文件里。要改章节顺序或简介，打开 `docs/_data/chapters.yml`。

| 文件 | 网站中的内容 |
| --- | --- |
| `docs/index.md` | 文档首页、项目介绍与章节目录 |
| `docs/guide.md` | 临时仓库练习与命令速查 |
| `docs/internals.md` | 命令行、仓库目录与 `init` |
| `docs/content/` | 从 `add.md` 到 `status.md` 的实现说明，以及验收练习 `practice.md` |
| `docs/editing.md` | 编辑与发布方法 |
| `docs/_data/chapters.yml` | 章节标题、地址、简介和排列顺序 |
| `docs/_config.yml` | 网站标题、描述、系列卡片、站点和教程地址 |
| `docs/_includes/status-experiment.html`、`docs/assets/js/status-lab.js` | `status` 页的交互示例和状态判断 |
| `docs/_includes/series-card.html` | 使用 daisyUI 图片卡片的左侧系列介绍 |
| `docs/wheels.md`、`docs/_data/wheels.yml` | “More Projects”的系列目录及项目列表 |

每页开头两行 `---` 之间是页面配置。模板负责页面标题、侧边导航、上下篇和编辑入口。正文中的小节从 `##` 开始。

点击页尾的 **Edit this page** 会打开 GitHub 上的源文件。登录后，有写入权限的人可以直接提交，其他访问者可以通过 Fork 和 Pull Request 提交修改。

## 章节目录与上下篇如何生成

首页目录和文章首尾的导航都按 `docs/_data/chapters.yml` 的顺序排列。比如 `add` 这一篇的条目是这样写的。

```yaml
- title: add 与 Blob
  url: /add/
  description: 从对象库读回文件，验证两条路径为什么只占一个对象。
```

首页用 `title` 显示章节标题，用 `url` 生成链接。鼠标悬停在标题上时，可以看到 `description` 里的简介。教程和配套源码的地址放在 `_config.yml` 的 `tutorial` 下。

只有列入目录的页面才有 `Part 1 - 标题` 这样的编号。调整列表顺序时，首页和上下篇会一起更新。首篇只显示 **Next**，末篇只显示 **Previous**。系列介绍页可以不加入列表。侧栏里的 **Overview** 返回首页，**View on GitHub** 打开项目仓库，两个链接都在 `docs/_includes/navigation.html` 中。

## 常用 Markdown 写法

````markdown
## 一个小节

这里写正文，可以使用 **加粗**、*斜体* 和 `行内代码`。

- 第一项
- 第二项

```python
print("Hello, PyGit!")
```

[外部链接](https://github.com/kosmigen/PyGit)
````

图片放在 `docs/assets/images/` 下，在正文中用 `relative_url` 生成地址。

```liquid
{% raw %}![图片说明]({{ '/assets/images/example.png' | relative_url }}){% endraw %}
```

把 `example.png` 换成实际的文件名。`relative_url` 会自动加上 `/PyGit` 项目路径。

## 添加一个新章节

例如，在 `docs/content/` 下新建 `notes.md`，指定标题和访问地址。

```markdown
---
title: 开发笔记
permalink: /notes/
---

在这里记录你的开发过程。

## 第一次实现记录

这里写这一小节的正文。
```

在 `docs/_data/chapters.yml` 中选择它的阅读顺序，加上这一项。

```yaml
- title: 开发笔记
  url: /notes/
  description: 记录开发过程、遇到的问题和解决方法。
```

`url` 必须与新文件的 `permalink` 完全一致，包括结尾的 `/`。如果页面能打开，目录里却找不到它，先检查列表里有没有这条记录。

其他章节可以这样链接到它。

```liquid
{% raw %}[开发笔记]({{ '/notes/' | relative_url }}){% endraw %}
```

## 首次发布到 GitHub Pages

1. 使用真正的 Git，将这些文档文件提交并推送到 `kosmigen/PyGit` 仓库的 `main` 分支。
2. 在 GitHub 仓库中打开 **Settings → Pages**。
3. 在 **Build and deployment → Source** 选择 **Deploy from a branch**。
4. 分支选择 **main**，文件夹选择 **/docs**，点击 **Save**。
5. 等待构建完成后，从 Pages 设置页打开网站。

按当前配置，站点地址是 <https://kosmigen.github.io/PyGit/>。首次发布可能需要数分钟，构建状态可在 Pages 设置和 Actions 记录中查看。

启用后，推送到 `main` 的文档变更会触发构建。只改本地文件不会更新线上页面。

## 博客项目卡片的首页预览

推送 `docs/` 的改动后，**Refresh PyGit preview** 会调用[通用截图流程](https://github.com/kosmigen/PureLearning/blob/main/.github/workflows/project-preview.yml)。PyGit 的参数在 `.github/workflows/project-preview.yml` 中。修改首页布局时，请保留 `pygit-revision` 版本标记，并确保 `ready_selector` 仍能找到正文标题。

线上版本与本次提交一致后，Chrome 加载字体和图片，截取 1200 × 750 的首屏。图片有变化时，工作流只更新 `project-preview` 分支的 `homepage.jpg`。博客直接引用这张图，无需重新构建。

截图失败会保留上次的图片。确认 Pages 已发布后，可以在 **Actions → Refresh PyGit preview → Run workflow** 选择 `main`，重新截取当前线上首页。图片缓存可能需要几分钟才会刷新。

## 本地预览（可选）

只编辑 Markdown 不需要安装 Ruby。本地预览完整主题时，可以使用 Ruby 3.3 和 Bundler。从项目根目录运行以下命令。

```bash
cd docs
bundle config set --local path vendor/bundle
bundle install
bundle exec jekyll serve
```

在浏览器打开 <http://localhost:4000/PyGit/>。按 `Ctrl+C` 停止预览。修改 `_config.yml` 后需要重启预览服务。

Ruby 依赖只用于文档网站的本地预览，不影响 Python 程序。构建产物与本地依赖已由 `docs/.gitignore` 忽略。

## 修改网站名称与主题样式

- 在 `docs/_config.yml` 修改 `title` 和 `description`。
- 系列卡片使用 daisyUI 的 [Card](https://daisyui.com/components/card/) 和 [Button](https://daisyui.com/components/button/)。在 `_config.yml` 的 `series` 下，用 `title` 和 `description` 改标题和正文，用 `image` 和 `image_alt` 改图片及替代文字，用 `link_text` 和 `url` 改按钮。
- 当前使用 `theme: jekyll-theme-minimal`，保留该配置即可继续使用指定主题。
- `docs/assets/css/style.scss` 导入官方主题。首页沿用 Minimal 的正文宽度和字号，文章页的样式写在 `.reading-page` 下。窄屏阅读文章时，系列卡片排在正文后面。
- `docs/_layouts/default.html` 定义网站信息、系列卡片和正文区域。`docs/_includes/series-card.html` 是系列卡片模板，只有阅读入口使用链接。
- `docs/assets/vendor/daisyui-5.7.50/` 保存由官方 daisyUI 插件和 Tailwind CSS 编译的卡片、按钮样式，以及版本和构建记录。卡片使用默认 light 主题，站点样式只设置它在侧栏中的宽度和位置。
- “More Projects”指向本站 `/wheels/`。要加入新项目，在 `docs/_data/wheels.yml` 添加项目名、简介、语言和地址即可。
- `docs/_layouts/documentation.html` 负责统一组合标题、正文、上下篇和编辑入口。普通内容修改不需要编辑模板。
- 如果仓库改名、迁移到其他账号或更换分支，请同步更新 `_config.yml` 中的地址配置。

可查阅 [Minimal 主题](https://github.com/pages-themes/minimal)和 [GitHub Pages 发布源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
