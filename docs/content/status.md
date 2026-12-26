---
title: status 查看改动
permalink: /status/
---

上一次提交的 `hello.txt` 是 `v1`。把它改成 `v2`，执行 `add`，再改成 `v3`。这时 `status` 会列两次 `hello.txt`。一行告诉你 `v2` 已经准备好提交，另一行提醒你磁盘上还有更新的 `v3`。

## 同一个文件，哪一版会提交
{: #experiment}

直接执行 `commit` 会保存 `v2`。要把磁盘上的 `v3` 也保存下来，还得再执行一次 `add` 和 `commit`。可以在页面上试一遍，操作只影响这个示例。

{% include status-experiment.html %}

把版本号换成 Blob ID，就是程序要做的比较。`HEAD` 先找到当前提交，再把根树展开成路径表。索引来自 `.pygit/index`。工作区要重新读文件，用 `Blob(data).hash()` 计算 ID，查询状态时不往对象库写东西。

| 最近提交 | 索引 | 工作区 | 该路径的状态 |
| --- | --- | --- | --- |
| 无 | 无 | v1 | 未跟踪 |
| 无 | v1 | v1 | 已暂存新增 |
| v1 | v1 | v2 | 修改未暂存 |
| v1 | v2 | v2 | 已暂存修改 |
| v1 | v2 | v3 | 已暂存修改，另有修改未暂存 |
| v1 | v1 | 无 | 工作区已删除 |
| v1 | v1 | v1 | 没有改动 |

## 为什么比较两次

第一遍比较最近提交和索引。索引多出来的路径是新增，同一路径换了哈希就是已暂存的修改。第二遍比较索引和工作区。路径还在但哈希不同，说明 `add` 后又改过。索引里有、磁盘上找不到，说明工作区文件已删除。

还剩一种文件只在工作区出现，在索引和上次提交里都没有对应的路径。新建的 `scratch.txt` 就属于未跟踪文件。

这也是提交后要[保留完整索引]({{ '/commit/' | relative_url }}#index-policy)的原因。刚提交 `v1` 就把文件改成 `v2`，此时索引里仍有 `v1` 的 ID。[`status()`]({{ site.tutorial.code }}#L537-L655) 比较这个 ID 和磁盘上算出的 ID，能发现这次修改。如果提交后清空了索引，第二遍比较就会漏掉这个文件。

## 读取工作区
{: #scan}

`GitRepository.get_all_files()` 递归扫描工作区，只返回普通文件。扫描时要跳过 `.git/` 和 `.pygit/`，否则每次暂存产生的新对象也会出现在未跟踪文件里。遇到符号链接时，程序停止扫描并给出路径。

```python
def get_all_files(self):
    for path in self.path.rglob("*"):
        parts = path.relative_to(self.path).parts
        if {".git", ".pygit"} & set(parts):
            continue
        if path.is_symlink():
            raise ValueError(f"扫描遇到符号链接 {path}")
        if path.is_file():
            yield path
```

## 把每个路径分到对应的组

下面的方法用到 [`_snapshot()`]({{ '/checkout/' | relative_url }}#flatten)。第一条提交之前，它返回空字典。这里让已暂存和未暂存的检查各自执行，写成一串互斥的 `elif` 就会漏掉同一文件的第二次修改。

```python
def status(self):
    branch = self.get_current_branch()
    print(f"当前分支 {branch}")
    head = self._snapshot(self.get_branch_commit(branch))
    index = self._index_load()
    work = {
        str(p.relative_to(self.path)): Blob(p.read_bytes()).hash()
        for p in self.get_all_files()
    }
    groups = {"已暂存": [], "未暂存": [], "未跟踪": [], "已删除": []}
    for path in sorted(head.keys() | index.keys() | work.keys()):
        if path in index and index[path] != head.get(path):
            kind = "修改" if path in head else "新增"
            groups["已暂存"].append(f"{kind} {path}")

        if path in index:
            if path not in work:
                groups["已删除"].append(path)
            elif work[path] != index[path]:
                groups["未暂存"].append(path)
        elif path in work and path not in head:
            groups["未跟踪"].append(path)

    for label, paths in groups.items():
        if paths:
            print(label)
            for path in paths:
                print(f"  {path}")
    if not any(groups.values()):
        print("工作区干净")
```

“已删除”表示索引里有这个路径，工作区里却找不到文件。比如把 `notes/day 1.txt` 移到别处，索引里的旧路径仍然指向 `v1`。这时只暂存并提交 `hello.txt`，新快照里依然能找到那份笔记。

## 在临时仓库复现两行输出

上一章结束时 `draft` 有两次提交。切回 `kosmigen`，这时 `hello.txt` 应恢复为 `v1`。

```bash
python3 "$PYGIT" checkout kosmigen
printf 'v2\n' > hello.txt
python3 "$PYGIT" add hello.txt
printf 'v3\n' > hello.txt
python3 "$PYGIT" status
cd "$work"
```

`hello.txt` 应该在“已暂存”和“未暂存”里各出现一次。最后一行回到练习副本的源码目录。下一篇会新建一个临时仓库，再把[四组输出一起测一遍]({{ '/practice/' | relative_url }}#status-check)。
