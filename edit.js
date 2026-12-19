/* Yumé – live content + in-page editor.
   Visitors: saved texts/photos/menu/workshops are loaded from /api/content.
   Owner: open any page with ?admin, log in, and every editable thing gets a blue button. */
(() => {
  const $ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nl = (s) => esc(s).replace(/\n/g, '<br>');
  const api = (path, opts = {}) => fetch(path, { credentials: 'same-origin', ...opts });
  const safeUrl = (u) => (/^(https?:\/\/|mailto:)/i.test(u || '') ? u : '');
  const swap = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
  let content = {}, admin = false;

  /* ---------- small UI helpers ---------- */
  const toast = (msg) => {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  };

  function form(title, fields) {
    return new Promise((res) => {
      const d = document.createElement('dialog');
      d.innerHTML = '<form><h3></h3><div class="flds"></div><div class="dlg-btns"><button type="button" class="b-ghost">Cancel</button><button type="submit" class="b-main">Save</button></div></form>';
      d.querySelector('h3').textContent = title;
      const box = d.querySelector('.flds');
      fields.forEach((f) => {
        const l = document.createElement('label'); l.className = 'fld'; l.textContent = f.label;
        const i = document.createElement(f.multi ? 'textarea' : 'input');
        if (f.multi) i.rows = f.rows || 3;
        i.name = f.k;
        if (f.file) { i.type = 'file'; i.accept = 'image/*'; } else i.value = f.value || '';
        if (f.ph) i.placeholder = f.ph;
        l.appendChild(i); box.appendChild(l);
      });
      let done = false;
      const fin = (v) => { if (done) return; done = true; d.close(); d.remove(); res(v); };
      d.querySelector('.b-ghost').onclick = () => fin(null);
      d.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const o = {};
        fields.forEach((f) => { const inp = box.querySelector('[name="' + f.k + '"]'); o[f.k] = f.file ? (inp.files[0] || null) : inp.value.trim(); });
        fin(o);
      };
      d.onclose = () => fin(null);
      document.body.appendChild(d);
      d.showModal();
      box.querySelector('input,textarea').focus();
    });
  }

  /* ---------- saving + photos ---------- */
  async function save(key, value) {
    const r = await api('/api/save', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, value }) });
    if (!r.ok) throw new Error('Saving failed');
    content[key] = value;
    toast('Saved ✓');
  }

  function resize(file, max = 1600) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error('Photo not readable'))), 'image/webp', 0.82);
      };
      img.onerror = () => reject(new Error('Photo not readable'));
      img.src = URL.createObjectURL(file);
    });
  }
  async function uploadImage(file) {
    const blob = await resize(file);
    const r = await api('/api/upload', { method: 'POST', headers: { 'content-type': 'image/webp' }, body: blob });
    if (!r.ok) throw new Error('Upload failed');
    return (await r.json()).url;
  }

  /* ---------- plain texts + hero photo ---------- */
  function apply() {
    $('[data-edit]').forEach((el) => {
      const v = content[el.dataset.edit];
      if (typeof v !== 'string') return;
      el.textContent = v;
      if (el.dataset.link === 'maps') el.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v);
    });
    $('[data-img]').forEach((el) => { const v = content[el.dataset.img]; if (v) el.src = v; });
  }

  function enableEdit() {
    document.body.classList.add('editing');
    const out = document.createElement('button');
    out.className = 'ed-out'; out.textContent = 'Log out';
    out.onclick = async () => { await api('/api/logout', { method: 'POST' }); location.href = location.pathname; };
    document.body.appendChild(out);
    $('[data-edit]').forEach((el) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-btn'; b.textContent = '✏️ Edit';
      b.onclick = async (e) => {
        e.preventDefault(); e.stopPropagation();
        const v = await form('Edit text', [{ k: 't', label: 'Text', value: el.textContent.trim(), multi: true, rows: 3 }]);
        if (!v || !v.t) return;
        try { await save(el.dataset.edit, v.t); apply(); } catch (err) { toast(err.message); }
      };
      el.insertAdjacentElement('afterend', b);
    });
    $('[data-img]').forEach((el) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-btn img'; b.textContent = '📷 Change photo';
      b.onclick = async (e) => {
        e.preventDefault(); e.stopPropagation();
        const v = await form('Change photo', [{ k: 'f', label: 'Choose a photo', file: true }]);
        if (!v || !v.f) return;
        try { toast('Uploading…'); await save(el.dataset.img, await uploadImage(v.f)); apply(); } catch (err) { toast(err.message); }
      };
      el.parentElement.appendChild(b);
    });
  }

  /* ---------- menu ---------- */
  const menuEl = $('#menu')[0];
  let menu = null;
  const tools = (act, attrs, extra = '') =>
    `<span class="ed-row">${extra}<button class="ed-btn sm" data-act="${act}-edit" ${attrs}>✏️</button><button class="ed-btn sm" data-act="${act}-up" ${attrs}>▲</button><button class="ed-btn sm" data-act="${act}-down" ${attrs}>▼</button><button class="ed-btn sm del" data-act="${act}-del" ${attrs}>🗑</button></span>`;

  function renderMenu(m, edit) {
    const out = m.groups.map((g, gi) => {
      const items = g.items.map((it, i) =>
        `<section>${it.name ? `<h2>${esc(it.name)}${it.price ? ` <span class="price">${esc(it.price)}</span>` : ''}</h2>` : ''}` +
        `${it.desc ? `<p${it.note ? ' class="note"' : ''}>${nl(it.desc)}</p>` : ''}${edit ? tools('item', `data-g="${gi}" data-i="${i}"`) : ''}</section>`).join('');
      const bar = edit ? `<div class="ed-group"><button class="ed-btn sm" data-act="item-add" data-g="${gi}">+ Add item</button><button class="ed-btn sm" data-act="group-up" data-g="${gi}">▲ Group</button><button class="ed-btn sm" data-act="group-down" data-g="${gi}">▼ Group</button><button class="ed-btn sm del" data-act="group-del" data-g="${gi}">🗑 Group</button></div>` : '';
      return (gi ? '<hr class="rule">' : '') + items + bar;
    }).join('');
    return out + (edit ? '<div class="ed-group"><button class="ed-btn" data-act="group-add">+ New group</button></div>' : '');
  }

  const itemFields = (it = {}) => [
    { k: 'name', label: 'Name', value: it.name },
    { k: 'price', label: 'Price (e.g. 3.50, optional)', value: it.price, ph: '3.50' },
    { k: 'desc', label: 'Small text under it (optional)', value: it.desc, multi: true, rows: 3 },
  ];

  async function menuClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, g = +b.dataset.g, i = b.dataset.i != null ? +b.dataset.i : null, gs = menu.groups;
    let changed = false;
    if (act === 'group-add') { gs.push({ items: [] }); changed = true; }
    else if (act === 'group-up') changed = swap(gs, g, -1);
    else if (act === 'group-down') changed = swap(gs, g, 1);
    else if (act === 'group-del') { if (confirm('Delete this whole group and all items in it?')) { gs.splice(g, 1); changed = true; } }
    else if (act === 'item-add') {
      const v = await form('Add item', itemFields());
      if (v && (v.name || v.desc)) { gs[g].items.push(v); changed = true; }
    } else if (act === 'item-edit') {
      const v = await form('Edit item', itemFields(gs[g].items[i]));
      if (v && (v.name || v.desc)) { Object.assign(gs[g].items[i], v); changed = true; }
    } else if (act === 'item-up') changed = swap(gs[g].items, i, -1);
    else if (act === 'item-down') changed = swap(gs[g].items, i, 1);
    else if (act === 'item-del') { if (confirm('Delete "' + (gs[g].items[i].name || 'this item') + '"?')) { gs[g].items.splice(i, 1); changed = true; } }
    if (!changed) return;
    try { await save('menu_main', JSON.stringify(menu)); } catch (err) { toast(err.message); }
    menuEl.innerHTML = renderMenu(menu, true);
  }

  async function initMenu() {
    if (!menuEl) return;
    if (content.menu_main) { try { menu = JSON.parse(content.menu_main); } catch {} }
    if (!menu && admin) menu = await (await fetch('/data/menu.json')).json();
    if (!menu) return; // untouched: keep the built-in menu
    menuEl.innerHTML = renderMenu(menu, admin);
    if (admin) menuEl.onclick = menuClick;
  }

  /* ---------- workshops ---------- */
  const wsEl = $('#workshops')[0];
  let ws = null;

  function renderWorkshops(w, edit) {
    const cards = w.workshops.map((x, i) => {
      const link = safeUrl(x.link);
      return `<article class="ws">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : ''}<h2>${esc(x.title)}</h2>` +
        `${x.date ? `<p class="when">${esc(x.date)}</p>` : ''}${x.text ? `<p>${nl(x.text)}</p>` : ''}${x.price ? `<p class="price">${esc(x.price)}</p>` : ''}` +
        `${link ? `<p><a class="ws-link" href="${esc(link)}" target="_blank" rel="noopener">Sign up</a></p>` : ''}${edit ? tools('ws', `data-i="${i}"`) : ''}</article>`;
    }).join('');
    return cards + (edit ? '<div class="ed-group"><button class="ed-btn" data-act="ws-add">+ New workshop</button></div>' : '');
  }
  const wsFields = (x = {}) => [
    { k: 'title', label: 'Title', value: x.title },
    { k: 'date', label: 'When (e.g. Sat 14 March, 14:00)', value: x.date },
    { k: 'text', label: 'Description', value: x.text, multi: true, rows: 5 },
    { k: 'price', label: 'Price (e.g. €45 per person, optional)', value: x.price },
    { k: 'link', label: 'Sign-up link or mailto: address (optional)', value: x.link, ph: 'https://…' },
    { k: 'img', label: x.img ? 'New photo (leave empty to keep the current one)' : 'Photo (optional)', file: true },
  ];
  function drawWs(edit) {
    wsEl.innerHTML = renderWorkshops(ws, edit);
    const empty = $('#wsEmpty')[0];
    if (empty) empty.hidden = ws.workshops.length > 0;
  }
  async function wsClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, i = b.dataset.i != null ? +b.dataset.i : null, list = ws.workshops;
    let changed = false;
    try {
      if (act === 'ws-add') {
        const v = await form('New workshop', wsFields());
        if (v && v.title) { const img = v.img ? await uploadImage(v.img) : ''; list.unshift({ id: 'w' + Date.now().toString(36), title: v.title, date: v.date, text: v.text, price: v.price, link: v.link, img }); changed = true; }
      } else if (act === 'ws-edit') {
        const v = await form('Edit workshop', wsFields(list[i]));
        if (v && v.title) { const img = v.img ? await uploadImage(v.img) : list[i].img; Object.assign(list[i], { title: v.title, date: v.date, text: v.text, price: v.price, link: v.link, img }); changed = true; }
      } else if (act === 'ws-up') changed = swap(list, i, -1);
      else if (act === 'ws-down') changed = swap(list, i, 1);
      else if (act === 'ws-del') { if (confirm('Delete "' + list[i].title + '"?')) { list.splice(i, 1); changed = true; } }
      if (!changed) return;
      await save('list_workshops', JSON.stringify(ws));
    } catch (err) { toast(err.message); }
    drawWs(true);
  }
  async function initWorkshops() {
    if (!wsEl) return;
    if (content.list_workshops) { try { ws = JSON.parse(content.list_workshops); } catch {} }
    if (!ws) ws = { workshops: [] };
    drawWs(admin);
    if (admin) wsEl.onclick = wsClick;
  }

  /* ---------- gallery ---------- */
  const galEl = $('#gallery')[0];
  let gal = null;
  function renderGallery(g, edit) {
    const out = g.photos.map((p, i) =>
      `<figure style="animation-delay:${(0.05 + i * 0.07).toFixed(2)}s"><img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy">${edit ? tools('ph', `data-i="${i}"`).replace(/<button class="ed-btn sm" data-act="ph-edit"[^>]*>[^<]*<\/button>/, '') : ''}</figure>`).join('');
    return out + (edit ? '<div class="ed-group ed-wide"><button class="ed-btn" data-act="ph-add">+ Add photo</button></div>' : '');
  }
  async function galClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, i = b.dataset.i != null ? +b.dataset.i : null, list = gal.photos;
    let changed = false;
    try {
      if (act === 'ph-add') {
        const v = await form('Add photo', [{ k: 'f', label: 'Choose a photo', file: true }, { k: 'alt', label: 'Short description (optional, for screen readers)' }]);
        if (v && v.f) { toast('Uploading…'); list.push({ src: await uploadImage(v.f), alt: v.alt || '' }); changed = true; }
      } else if (act === 'ph-up') changed = swap(list, i, -1);
      else if (act === 'ph-down') changed = swap(list, i, 1);
      else if (act === 'ph-del') { if (confirm('Delete this photo from the gallery?')) { list.splice(i, 1); changed = true; } }
      if (!changed) return;
      await save('list_gallery', JSON.stringify(gal));
    } catch (err) { toast(err.message); }
    galEl.innerHTML = renderGallery(gal, true);
  }
  async function initGallery() {
    if (!galEl) return;
    if (content.list_gallery) { try { gal = JSON.parse(content.list_gallery); } catch {} }
    if (!gal && admin) gal = await (await fetch('/data/gallery.json')).json();
    if (!gal) return; // untouched: keep the built-in gallery
    galEl.innerHTML = renderGallery(gal, admin);
    if (admin) galEl.onclick = galClick;
  }

  /* ---------- login (only via ?admin) ---------- */
  function loginDialog() {
    const d = document.createElement('dialog');
    d.innerHTML = '<form><h3>Log in</h3><div class="flds"><label class="fld">Password<input type="password" autocomplete="current-password" required></label></div><p class="err"></p><div class="dlg-btns"><button type="button" class="b-ghost">Cancel</button><button type="submit" class="b-main">Log in</button></div></form>';
    d.querySelector('.b-ghost').onclick = () => d.close();
    d.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const r = await api('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: d.querySelector('input').value }) });
      if (r.ok) location.reload(); else d.querySelector('.err').textContent = 'Wrong password';
    };
    document.body.appendChild(d);
    d.showModal();
  }

  /* ---------- boot ---------- */
  (async () => {
    try { content = await (await api('/api/content')).json(); apply(); } catch {}
    try { admin = (await (await api('/api/me')).json()).admin; } catch {}
    if (admin) enableEdit();
    try { await initMenu(); await initWorkshops(); await initGallery(); } catch (err) { console.error(err); }
    if (!admin && location.search.includes('admin')) loginDialog();
  })();
})();
