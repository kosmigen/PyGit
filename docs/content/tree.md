---
title: 从索引生成 Tree
permalink: /tree/
---

索引把 `notes/day 1.txt` 记成一条路径，Tree 每次只记录一层目录。要把这条路径写进快照，根树里得有个叫 `notes` 的条目。顺着它找到下一棵树，才能读到 `day 1.txt` 这个文件名。

`GitRepository._create_tree_from_index()` 先把路径拆成一层层目录，再从最深的目录往上写。每一层都由 `Tree._serialize_entries()` 把条目转成字节。最后返回的根树 ID 代表整份快照。

## 两个路径要写几棵树

取[第一次暂存]({{ '/guide/' | relative_url }}#read-blob)后的索引。两个文件都含有 `v1\n`。为了方便看清层级，图里只写哈希的前七位，实际存储使用完整 ID。

```text
索引
hello.txt         626799f
notes/day 1.txt   626799f

根树 0853794
├── 100644  hello.txt   Blob 626799f
└── 40000   notes       Tree 80c3980
    └── 100644  day 1.txt   Blob 626799f
```

这里有一个 Blob 和两棵 Tree。普通文件用 `100644`，子目录用 `40000`。往根树写 `notes` 时需要它的 ID，所以要先保存 `notes/` 那棵树。再多嵌套一层，顺序也是从最深的子目录往上写。

把 `hello.txt` 改成 `v2` 再暂存，它的 ID 就变成了 `8c1384d`。下次建树时，根树的 ID 也会变成 `8656b43`。`notes/` 里的文件没变，根树仍然引用原来的子树 `80c3980`。

## 一条目录记录占多少字节
{: #entry}

`notes/` 里只有一条记录。它的正文按下面的顺序拼接。

| 字段 | 这个例子中的字节数 |
| --- | --- |
| `100644` 加一个空格 | 7 |
| `day 1.txt` | 9 |
| `\0` | 1 |
| `bytes.fromhex(blob_id)` | 20 |

合计 37 字节。最外层由 `GitObject` 加上 `tree 37\0`，再计算哈希、压缩。这里的 40 个十六进制字符每两个表示一个字节。读取一条记录时只在第一个空格处分开模式与文件名，再从空字节后取满 20 字节。哈希本身也可能含有零，不能把整棵树按 `\0` 切开。

## 让 Tree 能写也能读
{: #tree-class}

`object.py` 中的 `Tree` 继承自 `GitObject`。不传条目时，`Tree()` 表示空目录。写入前，`_serialize_entries()` 先[按元组排序]({{ site.tutorial.code }}#L43-L79)，再把每个条目写入字节数组。这样，即使两次 `add` 的顺序不同，同一份目录也会得到相同的 ID。

```python
class Tree(GitObject):
    def __init__(self, entries=None):
        self.entries = list(entries or [])
        super().__init__("tree", self._serialize_entries())

    def _serialize_entries(self):
        data = bytearray()
        names = set()
        for mode, name, oid in sorted(self.entries):
            if mode not in {"100644", "40000"}:
                raise ValueError(f"未知模式 {mode}")
            if (name.casefold() in {"", ".", "..", ".git", ".pygit"}
                    or "/" in name or "\\" in name or "\0" in name
                    or name in names):
                raise ValueError(f"无效或重复的条目 {name!r}")
            names.add(name)
            raw = bytes.fromhex(oid)
            if len(raw) != 20:
                raise ValueError("目录条目需要 20 字节的对象 ID")
            data.extend(f"{mode} {name}\0".encode())
            data.extend(raw)
        return bytes(data)

    def add_entry(self, mode, name, oid):
        self.entries.append((mode, name, oid))
        self.content = self._serialize_entries()

    @classmethod
    def from_content(cls, content):
        entries = []
        pos = 0
        while pos < len(content):
            end = content.index(b"\0", pos)
            mode, name = content[pos:end].decode().split(" ", 1)
            raw = content[end + 1:end + 21]
            if len(raw) != 20:
                raise ValueError("目录条目被截断")
            entries.append((mode, name, raw.hex()))
            pos = end + 21
        return cls(entries)
```

`add_entry()` 每次追加都重新生成正文，适合手动试一个条目。一次建整棵树时，先收齐条目再调用 `Tree(entries)`，只需要排一次序。`from_content()` 接收的是已经解压并去掉对象头的 `content`，不能直接传对象文件的原始字节。

## 把路径拆成嵌套字典
{: #build}

先按路径[把文件分到各自的目录]({{ site.tutorial.code }}#L273-L319)。用嵌套字典表示时，每个键只写这一层的名称。`hello.txt` 对应一个 Blob ID，`notes` 对应另一个字典，里面才有 `day 1.txt`。

```text
{
    "hello.txt": "626799f…",
    "notes": {"day 1.txt": "626799f…"}
}
```

`_create_tree_from_index()` 用 `Path(path).parts` 拆分路径。内层函数 `store_directory()` 递归处理每个子目录，拿到子树 ID 后，把它和目录名一起写进父目录。

```python
def _create_tree_from_index(self):
    root = {}
    for path, oid in self._index_load().items():
        parts = Path(path).parts
        node = root
        for name in parts[:-1]:
            node = node.setdefault(name, {})
            if not isinstance(node, dict):
                raise ValueError(f"文件和目录重名 {path}")
        if parts[-1] in node:
            raise ValueError(f"路径冲突 {path}")
        node[parts[-1]] = oid

    def store_directory(node):
        entries = []
        for name, value in node.items():
            if isinstance(value, dict):
                entries.append(("40000", name, store_directory(value)))
            else:
                entries.append(("100644", name, value))
        return self._store_object(Tree(entries))

    return store_directory(root)
```

对 `notes/day 1.txt`，`parts[:-1]` 只有 `notes`。`setdefault` 找到或创建这层字典，最后一段 `day 1.txt` 才是文件名。第二个文件若也在 `notes/` 下，就会进入同一个字典。索引为空时，`store_directory({})` 自然会写出空树。

## 单独检查读写

在练习副本的源码目录运行下面的代码。它在内存中构造两棵树，检验带空格的文件名能否读回，以及调换条目顺序是否会改变根树 ID。

```bash
python3 - <<'PY'
from object import Blob, Tree

oid = Blob(b"v1\n").hash()
notes = Tree()
notes.add_entry("100644", "day 1.txt", oid)
assert len(notes.content) == 37
assert Tree.from_content(notes.content).entries == notes.entries
root = Tree([("40000", "notes", notes.hash()),
             ("100644", "hello.txt", oid)])
assert root.hash() == Tree(reversed(root.entries)).hash()
print(notes.hash()[:7], root.hash()[:7])
PY
```

应输出 `80c3980 0853794`。如果只有根树不一致，检查条目顺序和目录模式。如果文件名只剩下 `day`，检查读取模式和文件名时有没有限制切分次数。
