---
title: 用两个分支验收
permalink: /practice/
---

给两个分支各留一版 `hello.txt`，再来回切换。问候语应该变，旁边的笔记应该始终在。如果第二次提交遗漏了没改过的文件，切回去时就会少掉那份笔记。

## 从命令找到仓库方法
{: #checklist}

在[练习副本]({{ '/guide/' | relative_url }}#copy)里打开 `main.py`。[`main()` 解析命令行参数]({{ '/internals/' | relative_url }}#cli)后，把操作交给 `object.py` 中的 `GitRepository`。如果运行结果和预期不同，可以按下表找到对应的方法。

| 命令 | 从哪里看起 |
| --- | --- |
| [`init`]({{ '/internals/' | relative_url }}#init) | `init()` 创建仓库目录，写入 `HEAD` 和空索引 |
| [`add`]({{ '/add/' | relative_url }}) | `add_file()` 和 `add_directory()` 保存 Blob，把路径和 ID 写入索引 |
| [`commit`]({{ '/commit/' | relative_url }}#write) | [`_create_tree_from_index()`]({{ '/tree/' | relative_url }}#build) 生成根树，`commit()` 保存提交并移动当前分支 |
| [`checkout`]({{ '/checkout/' | relative_url }}#switch) | `_snapshot()` 展开两棵树，`restore_working_directory()` 恢复文件和索引，`checkout()` 更新 `HEAD` |
| [`branch`]({{ '/branch/' | relative_url }}) | `branch()` 根据参数列出、创建或删除 `refs/heads/` 下的分支文件 |
| [`log`]({{ '/log/' | relative_url }}) | `log()` 从当前提交出发，沿第一个父提交回溯 |
| [`status`]({{ '/status/' | relative_url }}#scan) | `status()` 比较上次提交、索引和工作区中同一路径的 Blob ID |

从练习副本所在目录开始，下面五步都用同一个终端。每次提交后[保留完整索引]({{ '/commit/' | relative_url }}#index-policy)，这样可以检查没修改过的文件是否也进入了新快照。

## 1. 创建第一份快照

```bash
PYGIT="$PWD/main.py"
demo=$(mktemp -d)
cd "$demo"
python3 "$PYGIT" init
python3 "$PYGIT" log
mkdir notes
printf 'v1\n' > hello.txt
cp hello.txt "notes/day 1.txt"
python3 "$PYGIT" add hello.txt notes
python3 "$PYGIT" commit -m "第一版" --author "Lin Chen <lin@example.com>"
first=$(cat .pygit/refs/heads/kosmigen)
python3 "$PYGIT" status
```

第一次 `log` 应提示还没有提交。提交后，`first` 是 `C1` 的完整 ID，`status` 应显示当前分支 `kosmigen`，工作区干净。提交时间参与哈希计算，重做练习时提交 ID 可能不同。

## 2. 创建分支，观察 HEAD

```bash
python3 "$PYGIT" branch spare
python3 "$PYGIT" branch
python3 "$PYGIT" branch -d spare
python3 "$PYGIT" checkout -b draft
cat .pygit/HEAD
cmp .pygit/refs/heads/kosmigen .pygit/refs/heads/draft
```

单独创建 `spare` 后，星号仍在 `kosmigen` 旁边。`checkout -b draft` 才让 `HEAD` 改指 `draft`。此时 `cmp` 应当没有输出，两个分支还指向同一次提交。

## 3. 一次看全四组状态
{: #status-check}

```bash
printf 'v2\n' > hello.txt
python3 "$PYGIT" add hello.txt
printf 'v3\n' > hello.txt
mv "notes/day 1.txt" scratch.txt
python3 "$PYGIT" status
```

```text
当前分支 draft
已暂存
  修改 hello.txt
未暂存
  hello.txt
未跟踪
  scratch.txt
已删除
  notes/day 1.txt
```

`hello.txt` 的两行分别对应索引里的 `v2` 和磁盘上的 `v3`。`status` 按路径逐一比较。笔记改了位置，旧路径只在提交和索引里出现，新路径只在工作区出现，因此前者显示为已删除，后者显示为未跟踪。

## 4. 提交 v2，留下 v3

```bash
mv scratch.txt "notes/day 1.txt"
python3 "$PYGIT" commit --message "更新问候语"
second=$(cat .pygit/refs/heads/draft)
python3 "$PYGIT" status
python3 "$PYGIT" log -n 2
```

恢复笔记的原路径后，没有再次暂存 `hello.txt`。因此 `C2` 保存的是 `v2`，`status` 只剩一项未暂存的 `hello.txt`。`log` 从上到下应是“更新问候语”和“第一版”。

现在切换会被练习里的保护检查拦住。下面只把临时目录里的 `hello.txt` 写回 `v2`。再尝试提交一次，确认没有改动时分支 ID 不会变。

```bash
printf 'v2\n' > hello.txt
python3 "$PYGIT" commit -m "重复提交"
test "$second" = "$(cat .pygit/refs/heads/draft)"
test "$first" = "$(cat .pygit/refs/heads/kosmigen)"
test "$first" != "$second"
```

## 5. 在两个分支之间往返

```bash
python3 "$PYGIT" checkout kosmigen
cat hello.txt "notes/day 1.txt"
python3 "$PYGIT" log --max-count 2
python3 "$PYGIT" checkout draft
cat hello.txt "notes/day 1.txt"
python3 "$PYGIT" status
```

| 检查项 | kosmigen | draft |
| --- | --- | --- |
| `hello.txt` | v1 | v2 |
| `notes/day 1.txt` | v1 | v1 |
| 可见历史 | C1 | C2、C1 |
| 切换后的索引 | 与 C1 一致 | 与 C2 一致 |

如果第二次切换后笔记消失，先检查 `commit` 有没有清空索引。如果文件内容正确却一直显示已修改，检查 `checkout` 最后写回的是哪棵树展开的索引。

## 用同一组对象练习其他操作
{: #extensions}

此时 `kosmigen` 指向 `C1`，`draft` 指向 `C2`。下面每项练习都从这个状态开始。

### 给 C1 建一个轻量标签

把 `C1` 的完整 ID 写入 `.pygit/refs/tags/v1`。查找标签 `v1` 时，读出这个 ID 就能找到第一份快照。切到 `kosmigen` 再提交一次，比较分支文件和标签文件。分支指向新提交，标签仍指向 `C1`。

### 按提交 ID 检出

直接用 `C1` 的 ID 读取提交，沿用 [`checkout` 的恢复逻辑]({{ '/checkout/' | relative_url }}#restore)更新工作区和索引。最后把 `C1` 的 ID 直接写入 `HEAD`，两个分支文件保持原样。此时 `HEAD` 处于分离状态。读取历史时，遇到 `ref:` 前缀就查分支，否则直接使用 `HEAD` 里的提交 ID。

### 用 stash 分别保存暂存区和工作区

在 `draft` 上把 `hello.txt` 改成 `v3` 并暂存，再把磁盘上的内容改成 `v4`。从索引建一棵树，再用工作区里已跟踪文件的实际内容建另一棵树。把两棵树的 ID 和基准提交 `C2` 一起保存，再将索引和工作区恢复到 `C2`。切走再回来，在干净的 `C2` 上恢复这两棵树。`status` 应该再次显示同一路径的两次改动，索引是 `v3`，工作区是 `v4`。

### 用 merge 合并两个分支

在 `kosmigen` 上只修改笔记，提交为 `C3`。合并 `draft` 时，以共同祖先 `C1` 为基准，逐个路径比较 `C2` 和 `C3`。只有一边改动时取改动后的版本，两边改成相同内容时保留一份，两边改成不同内容时先解决冲突。用结果建树，创建一个父提交依次为 `C3`、`C2` 的合并提交。新快照里应同时有 `v2` 的问候语和改过的笔记。

### 用 cherry-pick 取出一次改动

在 `kosmigen` 上修改笔记并提交为 `C3`。要把 `C2` 的改动带过来，先比较 `C2` 和它的父提交 `C1`。两者只有 `hello.txt` 不同。把这处改动应用到 `C3` 的快照上，再创建一次提交。新快照也有两份改动，但新提交只有一个父提交 `C3`。
