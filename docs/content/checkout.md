---
title: checkout 切换分支
permalink: /checkout/
---

从 `kosmigen` 的首次提交 `C1` 创建 `draft`。假设在 `draft` 上改了 `hello.txt`，还多提交了一份 `notes/todo.txt`。另有一份 `scratch.txt` 从未暂存。切回 `kosmigen` 时，哪些文件应该动？

| 路径 | 当前 draft | 目标 kosmigen | 操作 |
| --- | --- | --- | --- |
| `hello.txt` | `v2` | `v1` | 写回 `v1` |
| `notes/day 1.txt` | `v1` | `v1` | 保留原文件 |
| `notes/todo.txt` | 已跟踪 | 没有 | 从工作区移走 |
| `scratch.txt` | 未跟踪 | 没有 | 原样保留 |

`notes/todo.txt` 的内容仍在 `draft` 的快照里。切回 `draft` 时，可以顺着那棵树重新找到它。

## 分支名怎样变回文件

执行 `checkout kosmigen` 时，先从 `HEAD` 找出当前分支 `draft`，再分别读取两个分支的提交 ID。每个提交都指向一棵根树。[递归遍历目录树]({{ site.tutorial.code }}#L381-L484)后，`_snapshot()` 得到两张表。`before` 记录切换前的路径和 Blob ID，`after` 记录目标分支的路径和 Blob ID。

以 `hello.txt` 为例，两张表里都有这个路径，但 ID 不同。`restore_working_directory()` 按 `after` 里的 ID 取出 `v1`，把原始字节写回文件。`notes/day 1.txt` 在两张表里的 ID 相同，可以原样保留。

写入前要确认本地改动不会丢失。文件恢复完毕后，程序用 `after` 更新索引，最后改写 `HEAD`。这几步分别写入磁盘，断电或磁盘写满可能让仓库停在切换中途。请在临时目录里练习。

## 先把目录树展开
{: #flatten}

建树时用 `notes/day 1.txt` 拆出两层，恢复时就把 `notes/` 作为前缀传给下一层。`GitRepository.build_index_from_tree()` 返回完整的“相对路径和 Blob ID”字典，取它的键就能得到旧分支跟踪的文件集合。`status` 也会用到这份字典。

```python
def build_index_from_tree(self, tree_hash, prefix=""):
    content = self._load_object(tree_hash, "tree").content
    files = {}
    for mode, name, oid in Tree.from_content(content).entries:
        path = prefix + name
        if mode == "40000":
            files.update(self.build_index_from_tree(oid, path + "/"))
        else:
            files[path] = oid
    return files

def _snapshot(self, commit_id):
    if commit_id is None:
        return {}
    root = self._read_commit(commit_id).tree_hash
    return self.build_index_from_tree(root)
```

`_snapshot(None)` 用来表示第一次提交之前的状态。已有提交如果找不到树对象，`_load_object()` 会抛出异常。此时不能按空目录处理，否则程序会误以为所有旧文件都该移走。

## 写文件前检查什么
{: #restore}

先检查索引是否和当前提交一致，再逐个检查已跟踪文件的内容。两个检查分别保护已经暂存的版本和磁盘上刚改过的版本。若目标分支要写入一个当前分支没有的路径，还要确认那里没有用户自己的文件。

`GitRepository._checkout_path()` 配合 [`Tree` 的条目检查]({{ '/tree/' | relative_url }}#entry)，只处理普通文件和目录。遇到符号链接或文件与目录互换位置时，先停下来。

```python
def _checkout_path(self, rel):
    path = self.path
    for part in Path(rel).parts:
        if path.exists() and not path.is_dir():
            raise ValueError(f"路径被文件占用 {path}")
        path = path / part
        if path.is_symlink():
            raise ValueError(f"跳过符号链接 {path}")
    if path.exists() and not path.is_file():
        raise ValueError(f"目标不是普通文件 {rel}")
    return path

def restore_working_directory(self, before, after):
    if self._index_load() != before:
        raise ValueError("暂存区有改动，请先提交")
    for rel, oid in before.items():
        path = self._checkout_path(rel)
        if not path.is_file() or Blob(path.read_bytes()).hash() != oid:
            raise ValueError(f"工作区有改动 {rel}")

    writes = {}
    for rel, oid in after.items():
        path = self._checkout_path(rel)
        if rel not in before and path.exists():
            raise ValueError(f"未跟踪的文件占用了目标路径 {rel}")
        if before.get(rel) != oid:
            writes[rel] = self._load_object(oid, "blob").content

    for rel in before.keys() - after.keys():
        self._checkout_path(rel).unlink()
    for rel, data in writes.items():
        path = self._checkout_path(rel)
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("wb" if rel in before else "xb") as f:
            f.write(data)
    self._save_index(after)
```

`before.keys() - after.keys()` 只包含旧分支独有的跟踪路径。空目录允许留下。`writes` 在移走任何文件之前就读完所有要写的 Blob。代价是需要把这些字节暂存在内存里，适合本例的小仓库。

## checkout 和 checkout -b
{: #switch}

普通 `checkout draft` 需要 `draft` 已经存在。`checkout -b draft` 或 `checkout --create-branch draft` 从当前提交创建分支并切过去。如果名称已被占用，`-b` 会报错，原有的分支引用保持不变。

```python
def checkout(self, branch, create_branch=False):
    current = self.get_current_branch()
    old = self.get_branch_commit(current)
    target = self.get_branch_commit(branch)
    if create_branch:
        if target is not None:
            raise ValueError(f"分支已存在 {branch}")
        if old is None:
            raise ValueError("第一次提交后才能创建分支")
        target = old
    elif target is None:
        raise ValueError(f"分支不存在 {branch}，可用 checkout -b 创建")
    elif branch == current:
        print(f"已在分支 {current}")
        return

    before = self._snapshot(old)
    after = self._snapshot(target)
    self.restore_working_directory(before, after)
    if create_branch:
        self.set_branch_commit(branch, target)
    self.head_file.write_text(f"ref: refs/heads/{branch}\n")
    print(f"已切换到 {branch}")
```

[命令行解析器]({{ '/internals/' | relative_url }}#cli)把 `-b` 转成 `create_branch=True`。回到[刚提交 C1 的终端]({{ '/commit/' | relative_url }}#first-commit)，先只创建并切换分支。

```bash
python3 "$PYGIT" checkout -b draft
cat .pygit/HEAD
cmp .pygit/refs/heads/draft .pygit/refs/heads/kosmigen
```

现在 `HEAD` 的末尾是 `draft`，两个分支文件里仍是同一个 ID。等到在 `draft` 上再次提交，它们才会分开。
