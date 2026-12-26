---
title: 命令行与 init
permalink: /internals/
---

先建好 `demo/`，再执行 `python3 main.py init demo`，仓库就建在 `demo/` 里。如果紧接着执行 `python3 main.py add demo/hello.txt`，程序却会去当前目录找 `.pygit/`。这个差别来自 `main()` 里创建仓库对象的那一行。

## 从命令找到方法

一条命令从 `main.py` 进入。`main()` 解析参数，选出要调用的仓库方法。读写索引、对象和分支的代码集中在 `object.py`。

| 位置 | 读这段代码时看什么 |
| --- | --- |
| `main.py` 的 `main()` | `argparse` 选中哪个子命令，把哪些值传给仓库 |
| `object.py` 的 `GitRepository` | 当前目录在哪里，命令要读写哪些文件 |
| `GitObject` 和 `Blob` | 一份文件内容怎样得到对象 ID，存盘前怎样压缩 |
| `Tree` 和 `Commit` | 目录如何引用文件，一次提交如何引用目录和上一次提交 |

`add_subparsers(dest="command")` 把命令名放进 `args.command`。不传子命令时，程序打印帮助后返回。解析 `init demo` 得到 `command="init"` 和 `path="demo"`。解析 `add hello.txt notes` 得到的则是 `paths=["hello.txt", "notes"]`。

```python
repo = GitRepository(args.path if args.command == "init" else ".")
```

只有 `init` 接受仓库路径。`add` 的参数指向要暂存的文件或目录。假设 `demo/` 和 `main.py` 在同一层，先执行 `cd demo`，再运行 `python3 ../main.py add hello.txt`，仓库才会选对。

## init 写了什么
{: #init}

`GitRepository.__init__()` 用 `Path(path).resolve()` 确定仓库的绝对路径。到这一步，路径只存在内存里。调用 `repo.init()` 时，程序才在磁盘上创建下面的目录和文件。

```text
demo/
└── .pygit/
    ├── HEAD          ref: refs/heads/kosmigen
    ├── index         {}
    ├── objects/
    └── refs/
        └── heads/
```

`HEAD` 存的是分支文件的相对路径。第一次提交成功时才有提交 ID 可以写进 `refs/heads/kosmigen`。在这之前，读当前分支能拿到名字，读它的最新提交会得到 `None`。

`index` 是一份 JSON 字典，初始值由 `_save_index({})` 写入。`objects/` 存压缩后的对象。第一次 `add` 以后，可以用索引里哈希的前两位找目录，用剩下的字符找对象文件。

PyGit 把仓库数据放在 `.pygit/`，默认分支名为 `kosmigen`。[仓库初始化的参考代码]({{ site.tutorial.code }}#L144-L179)使用 `.git/` 和 `master`。两者都用 JSON 保存索引，Git 则使用二进制格式。请把练习数据和正式 Git 仓库分开。

## 重复初始化会怎样

`init()` 发现 `.pygit/` 已经存在时直接返回 `False`。`main()` 据此打印提示。可以再执行一次 `python3 "$PYGIT" init "$demo"`，打开入门练习目录里的 `.pygit/index`，原来的两条记录都还在。

`add` 和 `commit` 进入仓库方法前也会检查 `.pygit/`。缺少这个目录时，程序打印提示后返回。路径不存在等异常则由 `except` 捕获，进程以状态码 1 退出。

## 从 HEAD 找回一份笔记
{: #object-map}

假设已经把入门练习中的文件提交了一次，记作 `C1`。要找回当时的 `notes/day 1.txt`，从 `HEAD` 出发，可以这样一路读下去。图中只显示对象 ID 的前七位。

```text
HEAD
  └─ refs/heads/kosmigen
       └─ Commit C1
            └─ 根树 0853794
                 └─ notes  子树 80c3980
                      └─ day 1.txt  Blob 626799f
```

分支文件给出提交 ID，提交的 `tree` 行给出根树 ID。每读一层目录，就用路径中的一段名字查下一个 ID。最后取出 Blob 的正文，得到 `v1` 和一个换行。

要查这份笔记下一次准备提交的版本，直接读 `index["notes/day 1.txt"]` 就够了。假如把它改成 `v2` 再暂存，索引会指向新的 Blob。图里的 `C1` 仍然能找到原来的 `v1`。这两条查找路径正是 [`status` 判断已暂存改动]({{ '/status/' | relative_url }}#experiment)的依据。

## 子命令如何调用仓库方法
{: #cli}

以 `python3 main.py checkout -b draft` 为例。`argparse` 把命令名放进 `args.command`，把 `draft` 放进 `args.branch`。选项 `-b` 让 `args.create_branch` 取值为 `True`。最终，`main()` 调用的是 `repo.checkout("draft", True)`。

在 `main()` 调用 `argparser.parse_args()` 之前，先声明每条命令接受哪些参数。`store_true` 表示选项出现时得到 `True`，省略时得到 `False`。

```python
checkout = sub_argparser.add_parser("checkout", help="切换分支")
checkout.add_argument("branch")
checkout.add_argument("-b", "--create-branch", action="store_true")

branch = sub_argparser.add_parser("branch", help="管理分支")
branch.add_argument("name", nargs="?")
branch.add_argument("-d", "--delete", action="store_true")

log = sub_argparser.add_parser("log", help="查看历史")
log.add_argument("-n", "--max-count", type=int, default=10)
sub_argparser.add_parser("status", help="查看文件状态")
```

`main()` 在 `try` 里按命令名分派调用。下面这段紧接 `commit` 分支，先检查仓库目录，再把参数传给相应的方法。参数名里的连字符会变成下划线，例如 `--max-count` 对应 `args.max_count`。

```python
elif not repo.pygit_dir.is_dir():
    raise FileNotFoundError("请先在当前目录运行 init")
elif args.command == "checkout":
    repo.checkout(args.branch, args.create_branch)
elif args.command == "branch":
    repo.branch(args.name, args.delete)
elif args.command == "log":
    repo.log(args.max_count)
elif args.command == "status":
    repo.status()
```

`branch` 的名字可省略，`checkout` 的名字必填。接好参数后，`python3 main.py branch --help` 应显示可选的 `[name]`。`python3 main.py checkout` 缺少分支名，解析器会在接触仓库前报错。
