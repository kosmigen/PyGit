---
title: commit 与分支引用
permalink: /commit/
---

根树 `0853794` 能回答“这次保存了哪些文件”。要知道谁改了它、为什么改、上一版在哪里，还需要一个 Commit 对象。

执行 `commit -m "第一版"` 时，`main.py` 把提交说明和可选的 `--author` 传给 `repo.commit()`。这个方法从索引生成根树，把根树 ID 和提交信息写进 Commit 对象，最后更新当前分支。整个过程都不需要重新读取工作区里的 `hello.txt`。

## 第一次提交和第二次提交
{: #history}

先假设两次都在 `kosmigen` 上提交。把两个文件都是 `v1` 的提交记作 `C1`。只修改 `hello.txt`，再暂存、提交，记作 `C2`。这两个名字只用来画图，磁盘上的引用文件保存完整的提交 ID。

```text
HEAD                  ref: refs/heads/kosmigen
refs/heads/kosmigen   C2

C2   tree 8656b43   parent C1
     hello.txt         v2
     notes/day 1.txt   v1

C1   tree 0853794   无父提交
     hello.txt         v1
     notes/day 1.txt   v1
```

第一次提交时，分支文件还不存在，`parent_hashes` 是空列表。第二次提交先读出 `C1` 作为父提交，存好 `C2`，再把分支文件改写为 `C2`。两次提交都在 `kosmigen`，所以 `HEAD` 的文字始终相同。

## 提交后应该怎样处理索引
{: #index-policy}

`commit()` 用索引中的全部路径建树。假如第一次提交后[用 `save_index({})` 清空索引]({{ site.tutorial.code }}#L343-L379)，第二次只执行 `add hello.txt`，原来的笔记还会出现在新快照里吗？

| 第二次建树时 | 上次提交后清空索引 | 上次提交后保留索引 |
| --- | --- | --- |
| `hello.txt` | `v2` | `v2` |
| `notes/day 1.txt` | 没有条目 | `v1` |
| 新根树 | `30a6708` | `8656b43` |

清空索引后，`notes/day 1.txt` 虽然还在磁盘上，却没有对应的索引条目。新树里找不到它，`status` 就会把它列为未跟踪文件。

这里保留完整索引。提交后，索引与新快照一致，[`status`]({{ '/status/' | relative_url }}) 比较两者时找不到待提交的改动。再次暂存 `hello.txt` 只会更新这一条，笔记也会随下一次提交一起保存。[切换分支]({{ '/checkout/' | relative_url }})时，索引要跟着换成目标快照里的内容。

## 写入和读取 Commit
{: #format}

[提交正文]({{ site.tutorial.code }}#L82-L141)第一行指向根树，每个父提交单独占一行。`author` 记录原作者，`committer` 记录实际提交的人。练习中两者相同，时间用 Unix 秒数，时区写作 `+0000`。空行后是提交说明，允许多行。

```text
tree <根树 ID>
parent <父提交 ID>
author Lin Chen <lin@example.com> 1700000000 +0000
committer Lin Chen <lin@example.com> 1700000000 +0000

更新问候语
保留第一天的笔记
```

在练习副本的 `object.py` 里导入 `time`，将下面的类放在 `Tree` 和 `GitRepository` 之间。第一次提交直接省略 `parent` 行。作者名里可能有空格，从右边拆两次才能留下完整的姓名和邮箱。

```python
import time
```

```python
class Commit(GitObject):
    def __init__(self, tree_hash, parent_hashes, author,
                 committer, message, timestamp=None):
        self.tree_hash = tree_hash
        self.parent_hashes = list(parent_hashes)
        self.author = author
        self.committer = committer
        self.message = message
        self.timestamp = int(time.time()) if timestamp is None else timestamp
        super().__init__("commit", self._serialize_commit())

    def _serialize_commit(self):
        lines = [f"tree {self.tree_hash}"]
        lines.extend(f"parent {p}" for p in self.parent_hashes)
        stamp = f"{self.timestamp} +0000"
        lines.append(f"author {self.author} {stamp}")
        lines.append(f"committer {self.committer} {stamp}")
        return ("\n".join(lines) + "\n\n" + self.message).encode()

    @classmethod
    def from_content(cls, content):
        header, message = content.decode().split("\n\n", 1)
        fields, parents = {}, []
        for line in header.splitlines():
            key, value = line.split(" ", 1)
            if key == "parent":
                parents.append(value)
            else:
                fields[key] = value
        author, seconds, _ = fields["author"].rsplit(" ", 2)
        committer = fields["committer"].rsplit(" ", 2)[0]
        return cls(fields["tree"], parents, author, committer,
                   message, int(seconds))
```

这里读写的是练习程序自己产生的格式。`split("\n\n", 1)` 只在第一个空行处分开，提交说明中的空行会保留。父提交用列表保存。首次提交的列表为空，普通提交有一个父提交，合并提交可以有多个。`log` 沿第一个父提交回溯。

## 找到当前分支
{: #refs}

沿着[从 `HEAD` 到提交的路径]({{ '/internals/' | relative_url }}#object-map)，`GitRepository.get_current_branch()` 先去掉 `ref: refs/heads/` 前缀，得到分支名 `kosmigen`。`get_branch_commit()` 再去 `heads_dir` 读取同名文件里的提交 ID。分支文件尚未创建时返回 `None`。已有 ID 对应的对象如果丢失，就要报错，否则程序会把断掉的历史当成第一次提交。

```python
def _branch_file(self, name):
    if not name or not all(c.isalnum() or c in "-_" for c in name):
        raise ValueError("练习分支名只能用字母、数字、下划线和短横线")
    path = self.heads_dir / name
    if path.is_symlink():
        raise ValueError("分支引用不能是符号链接")
    return path

def get_current_branch(self):
    ref = self.head_file.read_text().strip()
    prefix = "ref: refs/heads/"
    if not ref.startswith(prefix):
        raise ValueError("HEAD 没有指向本地分支")
    return ref.removeprefix(prefix)

def get_branch_commit(self, name):
    path = self._branch_file(name)
    if not path.exists():
        return None
    oid = path.read_text().strip()
    if not oid:
        raise ValueError(f"分支引用为空 {name}")
    return oid

def set_branch_commit(self, name, oid):
    self._branch_file(name).write_text(oid + "\n")

def _read_commit(self, oid):
    obj = self._load_object(oid, "commit")
    return Commit.from_content(obj.content)
```

如果 `HEAD` 里直接写着提交 ID，就处于[分离头指针状态]({{ site.tutorial.code }}#L321-L341)。这时可以沿 ID 读取历史，却找不到要更新的分支文件。`get_current_branch()` 遇到这种格式会报错，避免把提交 ID 当成分支名。

## 什么时候移动分支
{: #write}

`GitRepository.commit()` 先读取当前分支指向的提交 ID，把它记作 `parent`。如果索引非空，就[从索引建树]({{ '/tree/' | relative_url }}#build)。有父提交时，再[读回父提交对象]({{ '/add/' | relative_url }}#load)，取出它记录的根树 ID。两棵树相同，说明这次没有要提交的改动。

```python
def commit(self, message, author=None):
    branch = self.get_current_branch()
    parent = self.get_branch_commit(branch)
    if not self._index_load():
        print("没有已暂存的文件")
        return None
    tree = self._create_tree_from_index()
    if parent and self._read_commit(parent).tree_hash == tree:
        print("没有待提交的改动")
        return None

    author = author or "PyGit user <user@kosmigen.com>"
    if "\n" in author or "\r" in author:
        raise ValueError("作者信息只能占一行")
    record = Commit(tree, [parent] if parent else [],
                    author, author, message)
    oid = self._store_object(record)
    self.set_branch_commit(branch, oid)
    print(f"{branch} {oid}")
    return oid
```

省略 `--author` 时，`main.py` 传入 `None`，方法会使用默认作者。对象必须先写成功，再更新引用。若先改分支文件，写对象时又失败，下一次 `log` 就会沿着这个 ID 找到一个不存在的文件。

## 先做出 C1
{: #first-commit}

在[练习副本]({{ '/guide/' | relative_url }}#copy)的源码目录运行。`work` 里是代码，`demo` 里是数据。后面几篇继续在这个终端里操作。

```bash
work="$PWD"
PYGIT="$work/main.py"
demo=$(mktemp -d)
cd "$demo"
python3 "$PYGIT" init
mkdir notes
printf 'v1\n' > hello.txt
cp hello.txt "notes/day 1.txt"
python3 "$PYGIT" add hello.txt notes
python3 "$PYGIT" commit -m "第一版"
cat .pygit/refs/heads/kosmigen
python3 "$PYGIT" commit -m "换个说明"
```

分支文件里的 ID 应和第一次提交打印的 ID 相同。最后一条命令只换了说明，根树没变，应提示“没有待提交的改动”。先让 `kosmigen` 留在 `C1`，下篇从这里创建 `draft`，把 `C2` 提交到新分支。
