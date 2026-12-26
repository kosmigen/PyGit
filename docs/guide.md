---
title: 试用 PyGit
permalink: /guide/
---

在 PyGit 源码目录打开终端。下面用 Python 3.12 和 macOS 或 Linux 的命令，Python 部分只用标准库。练习会新建一个临时目录，源码目录里的 `.pygit/` 保持原样。

## 先看命令行接受哪些参数

```bash
python3 main.py --help
python3 main.py add --help
python3 main.py commit --help
```

看 `add` 的帮助时，注意 `paths [paths ...]`。它表示至少要给一个路径，也可以一次传入多个文件或目录。`commit` 则用 `-m` 指定提交说明，用 `--author` 指定作者。

## 在空目录初始化

```bash
PYGIT="$PWD/main.py"
demo=$(mktemp -d)
python3 "$PYGIT" init "$demo"
cd "$demo"
cat .pygit/HEAD
cat .pygit/index
```

`HEAD` 里有一行 `ref: refs/heads/kosmigen`，索引里只有 `{}`。这时还没有提交，所以 `.pygit/refs/heads/kosmigen` 这个文件也不存在。后面提到的“索引”就是暂存区在磁盘上的记录。

`PYGIT` 存的是脚本的绝对路径。换到练习目录后，`python3 "$PYGIT"` 仍能找到源码。后面的命令都在同一个终端里执行。

若已经在一个空目录里，可以省略 `init` 后的路径。指定路径时，目录要事先建好。重复初始化会提示仓库已存在，原索引不会被覆盖。

## 暂存两份相同的内容

```bash
mkdir notes
printf 'v1\n' > hello.txt
cp hello.txt "notes/day 1.txt"
python3 "$PYGIT" add hello.txt notes
python3 -m json.tool .pygit/index
```

`add` 接受多个路径。它直接读 `hello.txt`，再进入 `notes/` 找文件。这里特意让文件名带一个空格，后面读目录树时还会用到。

```json
{
    "hello.txt": "626799f0f85326a8c1fc522db584e86cdfccd51f",
    "notes/day 1.txt": "626799f0f85326a8c1fc522db584e86cdfccd51f"
}
```

两行的值相同。运行 `find .pygit/objects -type f`，这个新仓库里只有一个对象文件。

## 从对象库读回 v1
{: #read-blob}

把磁盘上的 `hello.txt` 改成 `v2`，暂时别再执行 `add`。

```bash
printf 'v2\n' > hello.txt
python3 - <<'PY'
from pathlib import Path
import json
import zlib

repo = Path(".pygit")
index = json.loads((repo / "index").read_text())
oid = index["hello.txt"]
path = repo / "objects" / oid[:2] / oid[2:]
print("工作区", Path("hello.txt").read_bytes())
print("已暂存", zlib.decompress(path.read_bytes()))
PY
```

```text
工作区 b'v2\n'
已暂存 b'blob 3\x00v1\n'
```

`blob 3` 表示文件内容占三个字节，末尾的换行也算一个。`\x00` 把对象头和内容分开。现在索引里仍是 `v1` 的地址，磁盘上才是 `v2`。

## 再暂存一次

```bash
python3 "$PYGIT" add hello.txt
python3 -m json.tool .pygit/index
find .pygit/objects -type f
```

现在 `hello.txt` 的哈希以 `8c1384d` 开头，`notes/day 1.txt` 仍指向 `626799f`。对象库里有两份内容。只要另一个路径还需要 `v1`，就不能删掉旧对象。

如果想回到项目目录，执行 `cd "$(dirname "$PYGIT")"`。`echo "$demo"` 能找到这次练习的目录。

## 命令速查
{: #commands}

下表列出各章用到的命令，省略了开头的 `python3 "$PYGIT"`。方括号内是可选项，`…` 表示还能继续传路径。

| 命令 | 作用 |
| --- | --- |
| [`init [path]`]({{ '/internals/' | relative_url }}#init) | 在已有目录创建 `.pygit/` |
| [`add path …`]({{ '/add/' | relative_url }}) | 暂存文件、目录或多个路径 |
| [`commit -m "说明" [--author "姓名 <邮箱>"]`]({{ '/commit/' | relative_url }}) | 用索引生成快照，记录作者和提交说明，更新当前分支。`-m` 也可写成 `--message` |
| [`checkout [-b] name`]({{ '/checkout/' | relative_url }}) | 切换分支。`-b` 或 `--create-branch` 先建分支再切换 |
| [`branch [name]`]({{ '/branch/' | relative_url }}) | 不带名称列出分支，带名称创建分支 |
| [`branch -d name`]({{ '/branch/' | relative_url }}#delete) | 删除指定分支，`-d` 也可写成 `--delete` |
| [`log [-n N]`]({{ '/log/' | relative_url }}) | 默认显示最近 10 条，`--max-count` 与 `-n` 等价 |
| [`status`]({{ '/status/' | relative_url }}) | 查看当前分支，以及已暂存、未暂存、未跟踪和已删除的文件 |
{: .commands }

如果 `add` 提示找不到仓库，先用 `pwd` 和 `ls -a` 检查所在目录。PyGit 只在当前目录找 `.pygit/`，不会向上查找。

## 在副本里练习
{: #copy}

在同一个终端里把 `main.py` 和 `object.py` 复制到临时目录。这样可以改动练习代码，同时保留原文件。若要长期保存，记得把副本移到自己的项目目录。

```bash
cd "$(dirname "$PYGIT")"
work=$(mktemp -d)
cp main.py object.py "$work/"
cd "$work"
PYGIT="$PWD/main.py"
echo "$work"
```

现在 `PYGIT` 指向副本里的 `main.py`。在编辑器里打开 `work` 对应的目录，终端保持在这里。后面写到 `commit` 时，会另外建一个目录存测试数据。

`object.py` 里的 `Blob`、[`Tree`]({{ '/tree/' | relative_url }}#tree-class) 和 `Commit` 都是独立的类。仓库方法写在 `GitRepository` 内，和 `init()` 对齐。可以对照[命令与方法的对应表]({{ '/practice/' | relative_url }}#checklist)查找各段代码。

读取索引的方法统一叫 `_index_load()`。如果副本里用的是 `_json_load()`，把方法定义和 `add_file()`、`add_directory()` 里的调用一起改名。
