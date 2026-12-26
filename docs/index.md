---
title: Git 是如何工作的？
permalink: /
---

Git 是一个分布式版本控制系统。用 Git 一起开发项目时，每个人都可以在自己的电脑上保留完整的项目历史。每次提交都会记录一份项目快照。即使不联网，也能比较两次提交之间的差异，找回某个文件以前的内容。

那 Git 是什么时候保存文件内容的？

比如，我新建一个 `hello.txt`，写入 `v1`，执行 `git add hello.txt`。接着把内容改成 `v2`，保存后直接运行 `git commit -m "第一版"`。这时打开文件，看到的是 `v2`，可这次提交里保存的却是 `v1`。

- 文件已经改了，Git 从哪里读出了 `v1`？
- 执行 `git add` 时，暂存区里究竟记了什么？
- 两个文件的内容完全一样，Git 会存两份吗？
- 一次提交怎么记住整个项目的目录结构？
- 切换分支时，Git 怎么知道该恢复哪些文件？

为了弄清这些问题，我决定用 Python 把平时常用的几条 Git 命令自己实现一遍。这个项目叫 PyGit，参考了 Rivaan Ranawat 的[手写 Git 教程]({{ site.tutorial.url }})。每实现一条命令，我都可以打开 `.pygit/`，对照着代码看它往仓库里写了什么。

<figure class="architecture" id="architecture">
  <img src="{{ '/assets/images/pygit-architecture.svg' | relative_url }}" width="996" height="1116"
       alt="main.py 解析命令行参数，调用 object.py 中的 GitRepository 读写工作区和 .pygit/。索引记录文件路径与 Blob ID。HEAD 指向当前分支，分支指向 Commit，Commit 通过 Tree 找到保存文件内容的 Blob。">
  <figcaption>PyGit 整体架构</figcaption>
</figure>

<h2 class="contents-heading" id="chapters">Table of Contents</h2>

{% include chapter-list.html %}
