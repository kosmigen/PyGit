---
title: branch 管理分支
permalink: /branch/
---

`branch draft` 和 `checkout -b draft` 都会创建 `.pygit/refs/heads/draft`。判断有没有切到新分支，只需要再读一遍 `.pygit/HEAD`。

假设当前在 `kosmigen`，最新提交是 `C1`。下面每一行都从这个状态开始，`draft` 还不存在。

| 命令 | 新分支指向 | 执行后的当前分支 |
| --- | --- | --- |
| `branch draft` | `C1` | `kosmigen` |
| `checkout -b draft` | `C1` | `draft` |

新分支只需要一行提交 ID。`C1` 已经能找到根树和所有文件，再复制一遍对象没有必要。切到 `draft` 之后提交了 `C2`，两个分支就会指向不同的位置。

```text
kosmigen    C1
draft       C2    parent C1
HEAD        ref: refs/heads/draft
```

## 列出和创建分支

[`branch()`]({{ site.tutorial.code }}#L486-L514) 根据参数选择操作。带 `-d` 时删除指定分支。只给名称时新建分支。没有名称就遍历 `refs/heads/`，过滤隐藏文件，按名称排序，并在当前分支前标一个 `*`。

创建分支时，`GitRepository.branch()` 先检查名称是否被占用，再用[分支读写方法]({{ '/commit/' | relative_url }}#refs)把当前提交 ID 写入新文件。`_branch_file()` 限定名称中不能含有路径分隔符，所以列出分支时只需读取一层目录。

```python
def branch(self, name=None, delete=False):
    current = self.get_current_branch()
    if delete:
        if not name:
            raise ValueError("请指定要删除的分支名")
        path = self._branch_file(name)
        if not path.is_file():
            raise ValueError(f"分支不存在 {name}")
        active = self._branch_file(current)
        if name == current or (active.exists() and path.samefile(active)):
            raise ValueError("不能删除当前分支")
        path.unlink()
        print(f"已删除分支 {name}")
        return

    if name is not None:
        if self._branch_file(name).exists():
            raise ValueError(f"分支已存在 {name}")
        oid = self.get_branch_commit(current)
        if oid is None:
            raise ValueError("第一次提交后才能创建分支")
        self.set_branch_commit(name, oid)
        print(f"已创建分支 {name}")
        return

    for path in sorted(self.heads_dir.iterdir()):
        if path.is_file() and not path.name.startswith("."):
            marker = "* " if path.name == current else "  "
            print(marker + path.name)
```

`init` 后立即运行 `branch` 可能一行都没有。这时 `HEAD` 指向 `kosmigen`，但还没有任何分支文件。第一次提交后再列一次，就能看到 `* kosmigen`。

## 删除的是哪一份数据
{: #delete}

`branch -d spare` 和 `branch --delete spare` 都只移除 `refs/heads/spare`。这一步不会改动当前工作区，也不会回收提交、目录树或 Blob。

删除前，`branch()` 会检查目标文件是否存在、是否指向当前分支。即使这两项检查都通过，也要先确认想保留的提交能从其他分支找到。如果只有 `draft` 指向 `C2`，删掉它就失去了直接查找 `C2` 的分支名。下面用刚创建的 `spare` 做删除练习，它和 `draft` 指向同一次提交。

## 验证创建分支没有切走

接着[上一章]({{ '/checkout/' | relative_url }}#switch)，当前分支是 `draft`。给 [`branch` 传入名称]({{ '/internals/' | relative_url }}#cli) `spare`，创建一个临时分支。

```bash
python3 "$PYGIT" branch spare
python3 "$PYGIT" branch
cat .pygit/HEAD
cmp .pygit/refs/heads/draft .pygit/refs/heads/spare
python3 "$PYGIT" branch -d spare
python3 "$PYGIT" branch
```

两次列分支时，星号都应留在 `draft` 前面。`cmp` 没有输出且退出码为 0，说明新旧分支的文件内容相同。第二次列表中应只剩 `draft` 和 `kosmigen`。
