(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let content = {}, ws = { workshops: [] }, gal = null;

  const toast = (msg) => {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2200);
  };
  const api = (p, o = {}) => fetch(p, { credentials: 'same-origin', ...o });

  async function save(key, obj) {
    const r = await api('/api/save', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(obj) }) });
    if (!r.ok) throw new Error('Saving failed');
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
    toast('Uploading photo…');
    const r = await api('/api/upload', { method: 'POST', headers: { 'content-type': 'image/webp' }, body: await resize(file) });
    if (!r.ok) throw new Error('Upload failed');
    return (await r.json()).url;
  }

  function form(title, fields) {
    return new Promise((res) => {
      const d = $('#formDlg'), box = $('#formFields');
      $('#formTitle').textContent = title; box.innerHTML = '';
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
      const fin = (v) => { if (done) return; done = true; d.close(); res(v); };
      $('#formCancel').onclick = () => fin(null);
      $('#formForm').onsubmit = (e) => {
        e.preventDefault();
        const o = {};
        fields.forEach((f) => { const inp = box.querySelector('[name="' + f.k + '"]'); o[f.k] = f.file ? (inp.files[0] || null) : inp.value.trim(); });
        fin(o);
      };
      d.onclose = () => fin(null);
      d.showModal();
      box.querySelector('input,textarea').focus();
    });
  }

  const show = (v) => {
    ['login', 'home', 'ws', 'gal'].forEach((x) => { $('#v-' + x).hidden = x !== v; });
    window.scrollTo(0, 0);
  };
  const swap = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
  const thumb = (u) => `<div class="th"${u ? ` style="background-image:url('${esc(u)}')"` : ''}></div>`;
  const rowBtns = (a) => `<div class="rb"><button data-a="${a}-edit">✏️ Edit</button><button data-a="${a}-up" aria-label="Up">↑</button><button data-a="${a}-down" aria-label="Down">↓</button><button class="del" data-a="${a}-del" aria-label="Delete">🗑</button></div>`;

  /* ---------- workshops (same data the Workshops page uses) ---------- */
  const wsFields = (x = {}) => [
    { k: 'title', label: 'Title', value: x.title },
    { k: 'date', label: 'When (e.g. Sat 14 March, 14:00)', value: x.date },
    { k: 'text', label: 'Description', value: x.text, multi: true, rows: 6 },
    { k: 'price', label: 'Price (e.g. €45 per person, optional)', value: x.price },
    { k: 'link', label: 'Sign-up link or mailto: address (optional)', value: x.link, ph: 'https://…' },
    { k: 'img', label: x.img ? 'New photo (leave empty to keep the current one)' : 'Photo (optional)', file: true },
  ];
  const drawWs = () => {
    $('#wsList').innerHTML = ws.workshops.length ? ws.workshops.map((x, i) => `
      <div class="row" data-i="${i}">${thumb(x.img)}<div class="rt"><b>${esc(x.title)}</b><small>${esc(x.date || '')}</small></div>${rowBtns('ws')}</div>`).join('')
      : '<p class="mg-hint">No workshops yet.</p>';
  };
  async function wsAdd() {
    const v = await form('New workshop', wsFields());
    if (!v || !v.title) return;
    try {
      const img = v.img ? await uploadImage(v.img) : '';
      ws.workshops.unshift({ id: 'w' + Date.now().toString(36), title: v.title, date: v.date, text: v.text, price: v.price, link: v.link, img });
      await save('list_workshops', ws); drawWs();
    } catch (err) { toast(err.message); }
  }
  $('#wsAdd').onclick = wsAdd;
  $('#wsList').onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const i = +b.closest('.row').dataset.i, a = b.dataset.a, list = ws.workshops;
    let changed = false;
    try {
      if (a === 'ws-edit') {
        const v = await form('Edit workshop', wsFields(list[i]));
        if (v && v.title) { Object.assign(list[i], { title: v.title, date: v.date, text: v.text, price: v.price, link: v.link, img: v.img ? await uploadImage(v.img) : list[i].img }); changed = true; }
      } else if (a === 'ws-up') changed = swap(list, i, -1);
      else if (a === 'ws-down') changed = swap(list, i, 1);
      else if (a === 'ws-del' && confirm('Delete "' + list[i].title + '"? This cannot be undone.')) { list.splice(i, 1); changed = true; }
      if (changed) { await save('list_workshops', ws); drawWs(); }
    } catch (err) { toast(err.message); }
  };

  /* ---------- gallery ---------- */
  const drawGal = () => {
    $('#galList').innerHTML = gal.photos.length ? gal.photos.map((p, i) => `
      <div class="row" data-i="${i}">${thumb(p.src)}<div class="rt"><b>${esc(p.alt || 'Photo ' + (i + 1))}</b></div><div class="rb"><button data-a="ph-up" aria-label="Up">↑</button><button data-a="ph-down" aria-label="Down">↓</button><button class="del" data-a="ph-del">🗑 Delete</button></div></div>`).join('')
      : '<p class="mg-hint">No photos yet.</p>';
  };
  $('#galAdd').onclick = async () => {
    const v = await form('Add photo', [{ k: 'f', label: 'Choose a photo', file: true }, { k: 'alt', label: 'Short description (optional)' }]);
    if (!v || !v.f) return;
    try { gal.photos.push({ src: await uploadImage(v.f), alt: v.alt || '' }); await save('list_gallery', gal); drawGal(); } catch (err) { toast(err.message); }
  };
  $('#galList').onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const i = +b.closest('.row').dataset.i, a = b.dataset.a, list = gal.photos;
    let changed = false;
    try {
      if (a === 'ph-up') changed = swap(list, i, -1);
      else if (a === 'ph-down') changed = swap(list, i, 1);
      else if (a === 'ph-del' && confirm('Delete this photo from the gallery?')) { list.splice(i, 1); changed = true; }
      if (changed) { await save('list_gallery', gal); drawGal(); }
    } catch (err) { toast(err.message); }
  };

  /* ---------- navigation + login ---------- */
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (!g) return;
    const v = g.dataset.go;
    if (v === 'ws-add') { show('ws'); wsAdd(); } else show(v);
  });
  $('#mgOut').onclick = async () => { await api('/api/logout', { method: 'POST' }); show('login'); };
  $('#mgLogin').onsubmit = async (e) => {
    e.preventDefault();
    const r = await api('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('#mgPw').value }) });
    if (r.ok) { $('#mgPw').value = ''; await start(); } else $('#mgErr').textContent = 'Wrong password';
  };

  async function start() {
    let admin = false;
    try { admin = (await (await api('/api/me')).json()).admin; } catch {}
    if (!admin) return show('login');
    try { content = await (await api('/api/content')).json(); } catch {}
    if (content.list_workshops) { try { ws = JSON.parse(content.list_workshops); } catch {} }
    if (content.list_gallery) { try { gal = JSON.parse(content.list_gallery); } catch {} }
    if (!gal) gal = await (await fetch('/data/gallery.json')).json();
    drawWs(); drawGal(); show('home');
  }
  start();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
