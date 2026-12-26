(() => {
  const lab = document.querySelector("[data-status-lab]");
  if (!lab) return;

  const field = name => lab.querySelector("[data-" + name + "]");
  const start = field("start");
  const edit = field("edit");
  const add = field("add");
  const commit = field("commit");
  const remove = field("remove");
  const result = lab.querySelector("output");
  const version = n => n === null ? "无" : "v" + n;
  let head, index, work, revision;

  function render() {
    field("head").textContent = version(head);
    field("index").textContent = version(index);
    field("work").textContent = version(work);
    edit.textContent = work === null ? "重建" : "修改";
    add.disabled = work === null || work === index;
    commit.disabled = index === null || index === head;
    remove.disabled = work === null;

    const lines = [];
    if (index !== head) {
      lines.push((head === null ? "已暂存新增 " : "已暂存修改 ") + version(index));
    }
    if (work === null && index !== null) {
      lines.push("工作区已删除，索引保留 " + version(index));
    } else if (work !== null && index === null) {
      lines.push("未跟踪 " + version(work));
    } else if (work !== index) {
      lines.push("未暂存修改 " + version(work));
    }
    result.textContent = lines.join("，") || (head === null ? "还没有文件" : "工作区干净");
  }

  function reset() {
    const initial = { edited: [1, 2, 3], new: [null, null, 1], clean: [1, 1, 1] };
    [head, index, work] = initial[start.value];
    revision = work;
    render();
  }

  edit.onclick = () => { work = ++revision; render(); };
  add.onclick = () => { index = work; render(); };
  commit.onclick = () => { head = index; render(); };
  remove.onclick = () => { work = null; render(); };
  start.onchange = reset;
  field("reset").onclick = reset;
  reset();
  lab.hidden = false;
})();
