---
title: add 与 Blob
permalink: /add/
---

`hello.txt` 和 `notes/day 1.txt` 里的内容都是 `v1` 加一个换行。执行 `add hello.txt notes` 后，索引多了两条记录，对象库只多了一个文件。文件名留在索引里，Blob 只保存内容。

## add 的执行过程

`main.py` 遍历 `args.paths`，用 `repo.path / path` 拼出每个路径。接下来根据[路径类型]({{ site.tutorial.code }}#L204-L263)决定是读一个文件，还是进入目录递归查找。

| 入口 | 读取哪些文件 | 何时写索引 |
| --- | --- | --- |
| `add_file()` | `read_bytes()` 读取指定文件 | 读出旧索引，更新一条后保存 |
| `add_directory()` | `rglob("*")` 递归找文件，跳过路径中含 `.git` 或 `.pygit` 的子项 | 遍历之前读一次，结束后统一保存 |

两个方法都用仓库根目录计算相对路径。即使只传 `notes`，写进索引的键仍然是 `notes/day 1.txt`。如果只记文件名，两个目录里的同名文件就会覆盖对方的记录。

目录里的计数器统计处理过的文件数。重复执行 `add notes`，即使内容没变，也可能看到 `Added 1 files`。判断内容有没有变化要比较哈希。

## 文件如何变成 Blob

`GitObject` 为每个对象拼一个头部。`Blob` 指定类型 `blob`，再把文件原始字节交给它。以 `printf 'v1\n'` 写出的内容为例，哈希和压缩使用的是同一串字节。

```text
文件内容      b'v1\n'              3 字节
对象头        b'blob 3\x00'        7 字节
计算哈希      SHA-1(b'blob 3\x00v1\n')
写入磁盘      zlib.compress(b'blob 3\x00v1\n')
```

`\x00` 是一个值为零的字节。对象头中的长度只算正文的字节数。`len("你")` 等于 1，换成 UTF-8 后，`len("你".encode())` 等于 3。所以要先读字节，再算长度。

在源码目录执行下面的命令，可以绕开命令行，单独验证对象的读写。

```bash
python3 - <<'PY'
from object import Blob, GitObject

blob = Blob(b"v1\n")
stored = blob.serialize()
restored = GitObject.deserialize(stored)
assert restored.obj_type == "blob"
assert restored.content == blob.get_content()
assert restored.hash() == blob.hash()
print(blob.hash())
PY
```

输出是 `626799f0f85326a8c1fc522db584e86cdfccd51f`。`_store_object()` 取前两个字符做目录名，剩下 38 个字符做文件名。

```text
.pygit/objects/62/6799f0f85326a8c1fc522db584e86cdfccd51f
```

`hello.txt` 和 `notes/day 1.txt` 内容相同，算出的对象路径也相同。第二次写入会覆盖同一个对象文件，所以对象库里只留下一个文件。也可以在[写入前检查文件是否存在]({{ site.tutorial.code }}#L181-L202)，省去重复写入。

## 按哈希读回对象
{: #load}

`GitObject.deserialize()` 先解压，找第一个空字节，只把前面的头部解码为文字。它会核对声明的长度，返回带有 `obj_type` 和 `content` 的通用对象。文件里本来就可能有空字节，后面的内容要原样保留。

`GitRepository._load_object()` 按照 `_store_object()` 的规则拆分 ID，找到对象文件。读出内容后再算一次哈希，核对它和文件名是否一致。调用者还可以指定类型。比如读取目录时传入 `"tree"`，读到 Blob 就会报错。

```python
def _load_object(self, oid, expected=None):
    if len(oid) != 40 or any(c not in "0123456789abcdef" for c in oid):
        raise ValueError("无效的对象 ID")
    path = self.objects_dir / oid[:2] / oid[2:]
    obj = GitObject.deserialize(path.read_bytes())
    if obj.hash() != oid:
        raise ValueError(f"对象内容与文件名不符 {oid}")
    if expected is not None and obj.obj_type != expected:
        raise ValueError(f"期待 {expected}，读到 {obj.obj_type}")
    return obj
```

## 哪些东西还留在磁盘上

把 `hello.txt` 改成 `v2` 再暂存时，`add_file()` 先调用 `_index_load()` 读出索引，只更新 `hello.txt` 对应的 ID，再用 `_save_index()` 写回。`notes/day 1.txt` 仍然指向旧 Blob。即使两个路径后来都改了，早先的提交也可能引用这份 `v1`。

## 执行 `add .` 时，哪些路径会进索引

- 递归扫描不读 `.gitignore`。在项目目录执行 `add .` 会把虚拟环境等文件一起收进去。用空目录练习更容易看清结果。
- 删除工作区文件后再执行 `add`，缺失的路径会报错。再次扫描父目录也不会移除旧的索引项。
- `_index_load()` 遇到文件缺失或无效的 JSON 时会返回空字典。如果一个已有仓库的索引突然变空，先检查原文件，继续暂存会写回这份新字典。
