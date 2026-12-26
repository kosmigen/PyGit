---
title: log 查看历史
permalink: /log/
---

假设 `kosmigen` 还停在 `C1`，`draft` 已经有了新提交 `C2`。在 `draft` 上执行 `log`，会先看到 `C2` 再看到 `C1`。切回 `kosmigen` 后只剩一条。`C2` 记得自己的父提交是 `C1`，`C1` 里没有指回 `C2` 的记录。

## 从哪一个 ID 开始

```text
HEAD                          ref: refs/heads/draft
refs/heads/draft              C2
读取 C2 的 parent             C1
读取 C1 的 parent             空，结束
```

[`log()`]({{ site.tutorial.code }}#L516-L535) 从当前分支文件读出最新的提交 ID，按 ID 取回 Commit 对象。打印完这一条后，用 `parent_hashes[0]` 找上一条。遇到合并提交也只沿第一个父提交回溯。输出顺序由父子关系决定，无需扫描 `objects/` 或按文件时间排序。

## 限制输出条数

[命令行解析器]({{ '/internals/' | relative_url }}#cli)把 `-n` 或 `--max-count` 的值转成整数，省略时默认为 10。`GitRepository.log()` 每轮调用一次 [`_read_commit()`]({{ '/commit/' | relative_url }}#refs)。打印满指定条数，或者读到没有父提交的记录，循环就结束。

```python
def log(self, max_count=10):
    oid = self.get_branch_commit(self.get_current_branch())
    if not oid:
        print("还没有提交")
        return
    for _ in range(max_count):
        record = self._read_commit(oid)
        print(f"commit {oid}")
        print(f"Author: {record.author}")
        print(f"Date: {time.ctime(record.timestamp)}\n")
        for line in record.message.split("\n"):
            print("    " + line)
        print()
        if not record.parent_hashes:
            break
        oid = record.parent_hashes[0]
```

`time.ctime()` 按运行机器的本地时间显示日期。正文里用的是时间戳，同一条提交在不同时区显示的时刻可能不同。核对历史时，优先比较提交 ID 和说明。

## 试着只读一条

仍在 `draft` 上，把 `hello.txt` 改成 `v2` 并提交，这就是 `C2`。然后分别限制 `log` 显示一条和两条记录。

```bash
printf 'v2\n' > hello.txt
python3 "$PYGIT" add hello.txt
python3 "$PYGIT" commit -m "更新问候语"
python3 "$PYGIT" log -n 1
python3 "$PYGIT" log --max-count 2
```

第一次 `log` 只显示“更新问候语”。第二次应该多出“第一版”。若两次都只看到最新一条，先看第二次提交的正文里有没有 `parent` 行。刚执行完 `init` 的新仓库没有分支文件，`log` 应提示还没有提交。
