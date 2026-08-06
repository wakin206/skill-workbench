// Skill Workbench 前端（零依赖 vanilla SPA，hash 路由）
// 对应原型：总览(M1) / Skill 库(M2,M4) / 详情(M3,M5) / 分类(M4)

const state = {
  search: '',
  view: 'card', // card | list
  category: '', // 分类筛选，'' = 全部
};

const $app = document.getElementById('app');
const $search = document.getElementById('globalSearch');
const $toast = document.getElementById('toast');

/* ----------------------------- 工具 ----------------------------- */
async function api(path, opts) {
  const res = await fetch(path, opts);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}
let toastTimer;
function toast(msg) {
  $toast.textContent = msg;
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($toast.hidden = true), 1800);
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}
function initial(name) {
  const s = (name || '?').trim();
  return s ? s[0].toUpperCase() : '?';
}
function fmtSize(b) {
  if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
  return b + ' B';
}

/* 轻量 markdown（转义优先，仅支持常用块/行内元素） */
function inline(s) {
  s = esc(s);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return s;
}
function md(src) {
  const lines = String(src ?? '').replace(/\r/g, '').split('\n');
  const out = [];
  let para = [];
  let inCode = false;
  let codeBuf = [];
  let listOpen = false;
  let listType = 'ul';
  const closeList = () => {
    if (listOpen) {
      out.push(`</${listType}>`);
      listOpen = false;
    }
  };
  const flushPara = () => {
    if (para.length) {
      out.push('<p>' + inline(para.join(' ')) + '</p>');
      para = [];
    }
  };
  for (const line of lines) {
    if (/^```/.test(line)) {
      flushPara();
      closeList();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push('<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (!line.trim()) {
      flushPara();
      closeList();
      continue;
    }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      flushPara();
      closeList();
      const lvl = m[1].length;
      out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
    } else if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) {
      flushPara();
      if (!listOpen || listType !== 'ul') {
        closeList();
        out.push('<ul>');
        listOpen = true;
        listType = 'ul';
      }
      out.push('<li>' + inline(m[1]) + '</li>');
    } else if ((m = line.match(/^\s*\d+\.\s+(.*)$/))) {
      flushPara();
      if (!listOpen || listType !== 'ol') {
        closeList();
        out.push('<ol>');
        listOpen = true;
        listType = 'ol';
      }
      out.push('<li>' + inline(m[1]) + '</li>');
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      flushPara();
      closeList();
      out.push('<blockquote>' + inline(m[1]) + '</blockquote>');
    } else if ((m = line.match(/^(---|\*\*\*|___)\s*$/))) {
      flushPara();
      closeList();
      out.push('<hr/>');
    } else {
      para.push(line.trim());
    }
  }
  flushPara();
  closeList();
  return out.join('\n');
}

/* ----------------------------- 路由 ----------------------------- */
function route() {
  const hash = location.hash || '#/overview';
  const nav = document.querySelectorAll('.nav a');
  nav.forEach((a) => a.classList.toggle('active', a.dataset.route && hash.includes(a.dataset.route)));

  if (hash.startsWith('#/skill/')) {
    return renderDetail(decodeURIComponent(hash.slice('#/skill/'.length)));
  }
  if (hash.startsWith('#/categories')) return renderCategories();
  if (hash.startsWith('#/leaderboard')) return renderLeaderboard();
  if (hash.startsWith('#/updates')) return renderUpdates();
  if (hash.startsWith('#/create')) return renderCreate();
  if (hash.startsWith('#/library')) return renderLibrary();
  return renderOverview();
}
window.addEventListener('hashchange', route);

/* --------------------------- 总览 M1 --------------------------- */
async function renderOverview() {
  let data;
  try {
    data = await api('/api/overview');
  } catch (e) {
    $app.innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
    return;
  }
  const max = Math.max(1, ...data.byCategory.map((c) => c.count));
  const bars = data.byCategory
    .map(
      (c) => `
      <div class="bar">
        <span class="name">${esc(c.name)}</span>
        <span class="track"><span class="fill" style="width:${(c.count / max) * 100}%;background:${c.color}"></span></span>
        <span class="val">${c.count}</span>
      </div>`
    )
    .join('');

  const att =
    data.attention.length === 0
      ? `<div class="empty">🎉 没有需要处理的技能，干净。</div>`
      : `<div class="attention">${data.attention
          .map(
            (a) => `
        <div class="att-row" data-id="${esc(a.id)}">
          <span class="nm">${esc(a.displayName)}</span>
          ${a.reasons.map((r) => `<span class="chip ${/冲突/.test(r) ? 'danger' : 'warn'}">${esc(r)}</span>`).join('')}
        </div>`
          )
          .join('')}</div>`;

  $app.innerHTML = `
    <div class="view-head"><h1>总览看板</h1><span class="muted">本地已扫描 ${data.total} 个技能</span></div>
    <div class="metrics">
      <div class="metric"><div class="num">${data.total}</div><div class="label">已安装</div></div>
      <div class="metric ok"><div class="num">${data.categorized}</div><div class="label">已分类</div></div>
      <div class="metric"><div class="num">${data.noted}</div><div class="label">已写备注</div></div>
      <div class="metric warn"><div class="num">${data.needsAttention}</div><div class="label">需要处理</div></div>
    </div>
    <div class="panel"><h2>分类分布</h2>${bars || '<div class="empty">暂无分类</div>'}</div>
    <div class="panel"><h2>需要你处理</h2>${att}</div>`;

  $app.querySelectorAll('.att-row').forEach((r) =>
    r.addEventListener('click', () => (location.hash = '#/skill/' + encodeURIComponent(r.dataset.id)))
  );
}

/* --------------------------- Skill 库 M2/M4 --------------------------- */
async function renderLibrary() {
  let [skills, cats] = await Promise.all([api('/api/skills?q=' + encodeURIComponent(state.search) + '&category=' + encodeURIComponent(state.category)), api('/api/categories')]);
  const catChips =
    `<span class="fchip ${state.category === '' ? 'active' : ''}" data-cat="">全部</span>` +
    cats
      .map(
        (c) =>
          `<span class="fchip ${state.category === c.id ? 'active' : ''}" data-cat="${esc(c.id)}"><span class="dot" style="background:${c.color}"></span>${esc(c.name)}</span>`
      )
      .join('');

  const cards = skills
    .map((s) => {
      const cat = cats.find((c) => c.id === s.categoryId);
      return `
      <div class="card" data-id="${esc(s.id)}">
        <div class="top">
          <div class="avatar">${initial(s.displayName)}</div>
          <div>
            <div class="title">${esc(s.displayName)}${s.alias ? ` <span class="chip">别名</span>` : ''}</div>
            <div class="dir">${esc(s.id)}</div>
          </div>
        </div>
        ${s.notes ? `<div class="notes">${esc(s.notes)}</div>` : ''}
        <div class="desc">${esc(s.description || '（无描述）')}</div>
        <div class="foot">
          ${cat ? `<span class="cat-tag" style="background:${cat.color}">${esc(cat.name)}</span>` : '<span class="chip">未分类</span>'}
          ${s.conflict ? `<span class="badge conflict">同名冲突</span>` : ''}
          <span>${s.version ? 'v' + esc(s.version) : '无版本'}</span>
          <span>${fmtSize(s.bytes)} · ${s.lines} 行</span>
        </div>
      </div>`;
    })
    .join('');

  const rows = skills
    .map(
      (s) => `
      <div class="lrow" data-id="${esc(s.id)}">
        <div><div class="lname">${esc(s.displayName)}</div><div class="ldir">${esc(s.id)}</div></div>
        <div class="cat-tag" style="background:${esc((cats.find((c) => c.id === s.categoryId) || {}).color || '#94a3b8')}">${esc((cats.find((c) => c.id === s.categoryId) || {}).name || '未分类')}</div>
        <div class="lmeta">${s.version ? 'v' + esc(s.version) : '无版本'}</div>
        <div class="lmeta">${fmtSize(s.bytes)}</div>
      </div>`
    )
    .join('');

  $app.innerHTML = `
    <div class="view-head"><h1>Skill 库</h1><span class="muted">${skills.length} 个结果</span></div>
    <div class="toolbar">
      <div class="chips">${catChips}</div>
      <span class="spacer"></span>
      <div class="toggle">
        <button data-view="card" class="${state.view === 'card' ? 'active' : ''}">卡片</button>
        <button data-view="list" class="${state.view === 'list' ? 'active' : ''}">列表</button>
      </div>
    </div>
    ${
      skills.length === 0
        ? '<div class="empty">没有匹配的技能。试试更换关键词或筛选条件。</div>'
        : state.view === 'card'
        ? `<div class="grid">${cards}</div>`
        : `<div class="list">${rows}</div>`
    }`;

  $app.querySelectorAll('[data-id]').forEach((el) =>
    el.addEventListener('click', () => (location.hash = '#/skill/' + encodeURIComponent(el.dataset.id)))
  );
  $app.querySelectorAll('.fchip').forEach((el) =>
    el.addEventListener('click', () => {
      state.category = el.dataset.cat;
      renderLibrary();
    })
  );
  $app.querySelectorAll('.toggle button').forEach((el) =>
    el.addEventListener('click', () => {
      state.view = el.dataset.view;
      renderLibrary();
    })
  );
}

/* --------------------------- 详情 M3/M5 --------------------------- */
let saveTimer;
async function renderDetail(id) {
  let data;
  try {
    data = await api('/api/skills/' + encodeURIComponent(id));
  } catch (e) {
    $app.innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
    return;
  }
  const s = data.skill;
  const cats = await api('/api/categories');
  const catOpts = `<option value="">未分类</option>` + cats.map((c) => `<option value="${esc(c.id)}" ${s.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  $app.innerHTML = `
    <div class="view-head">
      <h1>${esc(s.displayName)}</h1>
      <span class="muted">${esc(s.id)}</span>
    </div>
    <div class="detail">
      <div class="doc">
        <span class="readonly">只读 · 源文件 SKILL.md 永不被本工具修改（规则 R1）</span>
        ${data.content ? md(data.content) : '<p class="empty">无法读取源文件。</p>'}
      </div>
      <div class="side">
        <h3>标注（仅存于本地元数据）</h3>
        <div class="field">
          <label>显示别名</label>
          <input id="f-alias" value="${esc(s.alias || '')}" placeholder="让不可读的目录名变得可读" />
        </div>
        <div class="field">
          <label>分类</label>
          <select id="f-cat">${catOpts}</select>
        </div>
        <div class="field">
          <label>标签（逗号分隔）</label>
          <input id="f-tags" value="${esc((s.tags || []).join(', '))}" placeholder="如：高频, 待评估" />
        </div>
        <div class="field">
          <label>备注</label>
          <textarea id="f-notes" placeholder="使用心得、注意事项…">${esc(s.notes || '')}</textarea>
          <div class="save-state" id="saveState"></div>
        </div>
        <button class="btn primary" id="saveBtn">保存</button>
      </div>
    </div>`;

  const st = document.getElementById('saveState');
  const doSave = async () => {
    st.textContent = '保存中…';
    st.className = 'save-state saving';
    const payload = {
      alias: document.getElementById('f-alias').value.trim(),
      categoryId: document.getElementById('f-cat').value,
      tags: document
        .getElementById('f-tags')
        .value.split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      notes: document.getElementById('f-notes').value,
    };
    try {
      await api('/api/skills/' + encodeURIComponent(id) + '/meta', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      st.textContent = '已保存 ✓';
      st.className = 'save-state ok';
      toast('已保存标注');
    } catch (e) {
      st.textContent = '保存失败：' + e.message;
      st.className = 'save-state';
    }
  };
  document.getElementById('saveBtn').addEventListener('click', doSave);
  // 失焦 / 输入停顿自动保存
  ['f-alias', 'f-cat', 'f-tags', 'f-notes'].forEach((fid) => {
    const el = document.getElementById(fid);
    el.addEventListener('blur', doSave);
    el.addEventListener('input', () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(doSave, 700);
    });
  });
}

/* --------------------------- 分类 M4 --------------------------- */
async function renderCategories() {
  const [cats, ov] = await Promise.all([api('/api/categories'), api('/api/overview')]);
  const countOf = (cid) => (ov.byCategory.find((c) => c.id === cid) || {}).count ?? 0;

  $app.innerHTML = `
    <div class="view-head"><h1>分类管理</h1><span class="muted">${cats.length} 个分类</span></div>
    <div class="panel">
      <h2>现有分类</h2>
      <div class="catlist">
        ${cats
          .map(
            (c) => `
          <div class="catrow" data-id="${esc(c.id)}">
            <span class="dot" style="background:${c.color}"></span>
            <span class="cname">${esc(c.name)}</span>
            <span class="ccount">${countOf(c.id)} 个技能</span>
            <input type="color" value="${esc(c.color)}" data-color="${esc(c.id)}" />
            <button class="btn danger" data-del="${esc(c.id)}">删除</button>
          </div>`
          )
          .join('')}
      </div>
    </div>
    <div class="panel">
      <h2>新增分类</h2>
      <div class="toolbar">
        <input id="newName" placeholder="分类名称，如：自动化" style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;font:inherit" />
        <input id="newColor" type="color" value="#64748b" style="width:40px;height:36px" />
        <button class="btn primary" id="addCat">添加</button>
      </div>
    </div>`;

  $app.querySelectorAll('[data-color]').forEach((el) =>
    el.addEventListener('input', async () => {
      const id = el.dataset.color;
      const cat = cats.find((c) => c.id === id);
      await api('/api/categories/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ color: el.value, name: cat.name }),
      });
      toast('已更新颜色');
    })
  );
  $app.querySelectorAll('[data-del]').forEach((el) =>
    el.addEventListener('click', async () => {
      if (!confirm('删除该分类？已归类的技能将变为「未分类」。')) return;
      await api('/api/categories/' + encodeURIComponent(el.dataset.del), { method: 'DELETE' });
      renderCategories();
    })
  );
  document.getElementById('addCat').addEventListener('click', async () => {
    const name = document.getElementById('newName').value.trim();
    if (!name) return toast('请填写名称');
    const color = document.getElementById('newColor').value;
    await api('/api/categories', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, color }),
    });
    renderCategories();
  });
}

/* --------------------------- 顶栏搜索 --------------------------- */
$search.addEventListener('input', () => {
  state.search = $search.value;
  if (!(location.hash || '#/overview').startsWith('#/library')) {
    location.hash = '#/library';
  } else {
    renderLibrary();
  }
});

/* --------------------------- 排行榜 M6 + 安装 M8 --------------------------- */
async function renderLeaderboard() {
  let d;
  try {
    d = await api('/api/leaderboard');
  } catch (e) {
    $app.innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
    return;
  }

  const stats = `
    <div class="metrics">
      <div class="metric"><div class="num">${d.total}</div><div class="label">技能总数</div></div>
      <div class="metric warn"><div class="num">${d.conflictCount}</div><div class="label">同名冲突</div></div>
      <div class="metric warn"><div class="num">${d.needsAttention}</div><div class="label">待处理</div></div>
      <div class="metric ok"><div class="num">${d.categorized}</div><div class="label">已分类</div></div>
    </div>`;

  const row = (it, sub) => `
    <div class="lb-row" data-id="${esc(it.id)}">
      <span class="lb-name">${esc(it.name)}</span>
      <span class="lb-sub">${esc(sub)}</span>
    </div>`;
  const block = (title, items, sub) => `
    <div class="panel">
      <h2>${title}</h2>
      ${items.length ? `<div class="lb">${items.map((it) => row(it, sub(it))).join('')}</div>` : '<div class="empty">暂无数据</div>'}
    </div>`;

  $app.innerHTML = `
    <div class="view-head"><h1>本地资产排行榜</h1><span class="muted">基于本机已安装技能统计（无远端市场，落地为本机榜单）</span></div>
    ${stats}
    <div class="two-col">
      ${block('体量 Top 5', d.bySize, (it) => fmtSize(it.bytes) + ' · ' + it.lines + ' 行')}
      ${block('备注最详尽 Top 5', d.byNotes, (it) => it.noteLen + ' 字')}
    </div>
    ${block('最近新增 / 更新 Top 5', d.recentlyAdded, (it) => '更新于 ' + new Date(it.addedAt).toLocaleString('zh-CN'))}
    <div class="panel">
      <h2>一键安装</h2>
      <div class="toolbar">
        <input id="instSrc" placeholder="本地目录路径 或 git URL，如 /path/to/skill 或 https://github.com/x/y.git"
          style="flex:1;padding:8px 10px;border:1px solid var(--border);border-radius:8px;font:inherit" />
        <button class="btn primary" id="instBtn">安装</button>
      </div>
      <div class="save-state" id="instState"></div>
    </div>`;

  $app.querySelectorAll('.lb-row[data-id]').forEach((el) =>
    el.addEventListener('click', () => (location.hash = '#/skill/' + encodeURIComponent(el.dataset.id)))
  );
  document.getElementById('instBtn').addEventListener('click', async () => {
    const src = document.getElementById('instSrc').value.trim();
    const st = document.getElementById('instState');
    if (!src) return toast('请填写来源');
    st.textContent = '安装中…';
    st.className = 'save-state saving';
    try {
      const r = await api('/api/install', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ source: src }),
      });
      if (r.ok) {
        st.textContent = '已安装：' + r.message;
        st.className = 'save-state ok';
        toast('安装成功');
      } else {
        st.textContent = '失败：' + r.message;
        st.className = 'save-state';
      }
    } catch (e) {
      st.textContent = '安装失败：' + e.message;
      st.className = 'save-state';
    }
  });
}

/* --------------------------- 更新中心 M7 --------------------------- */
async function renderUpdates() {
  let d;
  try {
    d = await api('/api/updates');
  } catch (e) {
    $app.innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
    return;
  }
  const when = (t) => (t ? new Date(t).toLocaleString('zh-CN') : '—');
  const listBlock = (title, items, html) => `
    <div class="panel">
      <h2>${title}</h2>
      ${items.length ? `<div class="attention">${items.map(html).join('')}</div>` : '<div class="empty">无</div>'}
    </div>`;

  $app.innerHTML = `
    <div class="view-head"><h1>更新中心</h1><span class="muted">对比上次扫描，发现本地技能的增删与版本变化</span></div>
    <div class="panel">
      <div class="toolbar">
        <span class="muted">上次扫描：${when(d.scannedAt)}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="rescanBtn">立即重新扫描</button>
      </div>
    </div>
    ${listBlock('新增', d.added, (id) => `<div class="att-row"><span class="nm">${esc(id)}</span><span class="chip ok">新增</span></div>`)}
    ${listBlock('移除', d.removed, (id) => `<div class="att-row"><span class="nm">${esc(id)}</span><span class="chip warn">已移除</span></div>`)}
    ${listBlock('版本变化', d.versionChanged, (c) => `<div class="att-row"><span class="nm">${esc(c.id)}</span><span class="chip">${esc(c.from || '无')} → ${esc(c.to || '无')}</span></div>`)}`;

  document.getElementById('rescanBtn').addEventListener('click', async () => {
    const btn = document.getElementById('rescanBtn');
    btn.disabled = true;
    btn.textContent = '扫描中…';
    try {
      await api('/api/rescan', { method: 'POST' });
      toast('重新扫描完成');
      renderUpdates();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '立即重新扫描';
      toast('扫描失败：' + e.message);
    }
  });
}

/* --------------------------- 创建向导 M9 --------------------------- */
async function renderCreate() {
  let cats = [];
  try {
    cats = await api('/api/categories');
  } catch (e) {
    $app.innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
    return;
  }
  const catOpts = '<option value="">未分类</option>' + cats.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');

  $app.innerHTML = `
    <div class="view-head"><h1>新建技能向导</h1><span class="muted">生成新的 SKILL.md 到本地（只新增，不修改任何已有文件）</span></div>
    <div class="panel wizard">
      <h2>基本信息</h2>
      <div class="field"><label>技能名称 *</label><input id="c-name" placeholder="如：PDF 提取器" /></div>
      <div class="field"><label>目录名（可选，仅字母数字 _ -）</label><input id="c-dir" placeholder="留空则按名称自动生成" /></div>
      <div class="field"><label>描述</label><textarea id="c-desc" placeholder="一句话说明用途"></textarea></div>
      <div class="field"><label>版本</label><input id="c-ver" placeholder="如 0.1.0" /></div>
      <div class="field"><label>作者</label><input id="c-author" placeholder="可选" /></div>
      <div class="field"><label>许可证</label><input id="c-license" placeholder="可选" /></div>
      <h2>本地标注</h2>
      <div class="field"><label>分类</label><select id="c-cat">${catOpts}</select></div>
      <div class="field"><label>标签（逗号分隔）</label><input id="c-tags" placeholder="如：实验, 高频" /></div>
      <div class="field"><label>备注</label><textarea id="c-notes" placeholder="用途、注意事项…"></textarea></div>
      <div class="save-state" id="cState"></div>
      <button class="btn primary" id="createBtn">创建技能</button>
    </div>`;

  document.getElementById('createBtn').addEventListener('click', async () => {
    const name = document.getElementById('c-name').value.trim();
    if (!name) return toast('请填写技能名称');
    const st = document.getElementById('cState');
    st.textContent = '创建中…';
    st.className = 'save-state saving';
    const payload = {
      name,
      dirName: document.getElementById('c-dir').value.trim() || undefined,
      description: document.getElementById('c-desc').value.trim() || undefined,
      version: document.getElementById('c-ver').value.trim() || undefined,
      author: document.getElementById('c-author').value.trim() || undefined,
      license: document.getElementById('c-license').value.trim() || undefined,
      categoryId: document.getElementById('c-cat').value || undefined,
      tags: document.getElementById('c-tags').value.split(',').map((t) => t.trim()).filter(Boolean),
      notes: document.getElementById('c-notes').value || undefined,
    };
    try {
      const r = await api('/api/skills', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      st.textContent = '已创建 ✓';
      st.className = 'save-state ok';
      toast('技能已创建');
      const newId = r.id || (r.skill && r.skill.id);
      setTimeout(() => (location.hash = '#/skill/' + encodeURIComponent(newId)), 600);
    } catch (e) {
      st.textContent = '创建失败：' + e.message;
      st.className = 'save-state';
    }
  });
}

/* ----------------------------- 启动 ----------------------------- */
route();
