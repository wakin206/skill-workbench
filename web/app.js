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

/* ----------------------------- 启动 ----------------------------- */
route();
