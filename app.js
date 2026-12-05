'use strict';
const $root = document.getElementById('root');
let me = null, tab = 'gen', adminTab = 'users', cur = null, created = null, timer = null, lastName = '';

const h = (t, a = {}, ...c) => {
  const e = document.createElement(t);
  for (const [k, v] of Object.entries(a)) {
    if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const x of c.flat()) if (x != null && x !== false) e.append(x.nodeType ? x : document.createTextNode(String(x)));
  return e;
};
async function api(method, url, body) {
  const r = await fetch('/api' + url, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let d = {};
  try { d = await r.json(); } catch { /* kosong */ }
  if (!r.ok) {
    if (r.status === 401 && me) { me = null; render(); }
    throw new Error(d.error || 'Terjadi kesalahan. Coba lagi.');
  }
  return d;
}
function toast(msg, bad) {
  const t = h('div', { class: 'toast' + (bad ? ' bad' : '') }, msg);
  document.body.append(t); setTimeout(() => t.remove(), 3200);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = h('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast('Tersalin ♡');
}
const act = (fn, reload) => async () => { try { await fn(); if (reload) await reload(); } catch (e) { toast(e.message, true); } };
const footer = () => h('footer', {},
  h('p', {}, 'Note: Jika karakter kamu belum di-ACC, coba edit bagian Dialog Awal, kemudian generate ulang. Terkadang perubahan kecil pada dialog bisa membantu karakter memenuhi ketentuan platform.'),
  h('p', {}, 'Created with syaa×ryu ♡'));
const refreshMe = async () => { me = await api('GET', '/me'); };
function render() { clearInterval(timer); $root.replaceChildren(me ? shell() : loginView()); }

/* ---------- Login ---------- */
function loginView() {
  const err = h('p', { class: 'err' });
  const u = h('input', { placeholder: 'Username', autocomplete: 'username', maxlength: 30 });
  const p = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password' });
  const f = h('form', {
    class: 'card',
    onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      try { await api('POST', '/login', { username: u.value, password: p.value }); await refreshMe(); render(); }
      catch (x) { err.textContent = x.message; }
    },
  }, h('div', { class: 'logo' }, 'syaa×ryu'), h('p', { class: 'muted' }, 'Masuk dengan akun yang diberikan owner.'),
  u, p, h('button', { class: 'btn' }, 'Login'), err);
  return h('main', { class: 'wrap narrow' }, f, footer());
}

/* ---------- Shell ---------- */
function shell() {
  const tabs = [['gen', 'Generate'], ['hist', 'Riwayat'], ['guide', 'Panduan'], ['token', 'Token']];
  if (me.role !== 'owner') tabs.splice(2, 0, ['chat', 'Chat Admin']);
  if (me.role === 'owner') tabs.push(['admin', 'Owner']);
  const label = (k, l) => (k === 'chat' && me.unread ? `${l} (${me.unread})` : l);
  const views = { gen: genView, hist: histView, chat: chatView, guide: guideView, token: tokenView, admin: adminView };
  return h('main', { class: 'wrap' },
    h('header', { class: 'top' }, h('div', { class: 'logo' }, 'syaa×ryu'),
      h('div', { class: 'row' }, h('span', { class: 'muted' }, me.username, me.role === 'owner' ? h('span', { class: 'pill' }, 'OWNER') : null),
        h('button', { class: 'btn ghost sm', onclick: async () => { await api('POST', '/logout'); me = null; cur = null; render(); } }, 'Logout'))),
    h('nav', {}, tabs.map(([k, l]) => h('button', { class: tab === k ? 'on' : '', id: 'tab-' + k, onclick: () => { tab = k; render(); } }, label(k, l)))),
    views[tab](), footer());
}
const quotaLine = () => h('p', { class: 'muted' },
  `Sisa kuota hari ini: ${me.daily_left}/${me.daily_quota}`, me.bonus ? ` + ${me.bonus} bonus token` : '',
  ` · Sisa batas perangkat: ${me.device_left} · reset harian (${me.timezone})`);

/* ---------- Tampilan karakter ---------- */
const SECTIONS = [['Nama Karakter', 'nama'], ['Pembuka', 'pembuka'], ['Info Publik', 'info_publik'],
  ['Kepribadian, Latar Belakang, dan Awal Hubungan', 'kepribadian'], ['Intro', 'intro'], ['Dialog Awal', 'dialog_awal']];
const visualText = (v) => `Rambut: ${v.rambut}\nPenampilan: ${v.penampilan}\nPakaian: ${v.pakaian}\nAura & ekspresi: ${v.aura}`;
const allText = (c) => SECTIONS.map(([l, k]) => `${l.toUpperCase()}\n${c[k]}`).join('\n\n') + '\n\nREFERENSI VISUAL\n' + visualText(c.visual);
function resultView(c, run) {
  const box = h('div', {}, h('div', { class: 'row' },
    h('button', { class: 'btn', onclick: () => copy(allText(c)) }, 'Copy All'),
    run ? h('button', { class: 'btn ghost', onclick: () => run(lastName) }, 'Generate Again') : null));
  for (const [l, k] of SECTIONS) {
    box.append(h('div', { class: 'card' },
      h('div', { class: 'sec-h' }, h('h3', {}, l), h('button', { class: 'btn ghost sm', onclick: () => copy(c[k]) }, 'Copy')),
      h('div', { class: 'txt' }, c[k]),
      ['info_publik', 'kepribadian', 'intro'].includes(k) ? h('p', { class: 'muted' }, `${[...c[k]].length} karakter`) : null));
  }
  const refs = c.visual.referensi.map((q) => h('span', {}, h('a', { href: 'https://www.pinterest.com/search/pins/?q=' + encodeURIComponent(q), target: '_blank', rel: 'noopener noreferrer' }, q + ' ↗'), ' · '));
  box.append(h('div', { class: 'card' },
    h('div', { class: 'sec-h' }, h('h3', {}, 'Referensi Visual'), h('button', { class: 'btn ghost sm', onclick: () => copy(visualText(c.visual)) }, 'Copy')),
    h('div', { class: 'txt' }, visualText(c.visual)),
    h('p', { class: 'muted' }, 'Cari referensi foto (hasil pencarian online, bukan foto karakter asli): '), h('p', {}, refs)));
  return box;
}

/* ---------- Generate ---------- */
function genView() {
  const inp = h('input', { placeholder: 'Nama karakter, mis. Arlo, Mira, Kaisar…', maxlength: 60, value: lastName });
  const msg = h('p', { class: 'err' });
  const btn = h('button', { class: 'btn' }, 'Generate Character');
  const run = async (name) => {
    name = name.trim();
    if (!name) { msg.textContent = 'Isi nama karakter dulu.'; return; }
    btn.disabled = true; msg.className = 'muted'; msg.textContent = 'Sedang membuat karakter… bisa sampai satu menit.';
    try {
      const d = await api('POST', '/generate', { name });
      cur = d.character; lastName = name; me = d.quota; render();
    } catch (e) { btn.disabled = false; msg.className = 'err'; msg.textContent = e.message; }
  };
  btn.onclick = () => run(inp.value);
  inp.onkeydown = (e) => { if (e.key === 'Enter') run(inp.value); };
  return h('div', {},
    h('div', { class: 'card' }, h('h1', {}, 'AI Character Creator'), h('p', { class: 'muted' }, 'Create your own character, your own story.'),
      inp, h('div', { class: 'row' }, btn), msg, quotaLine()),
    cur ? resultView(cur, lastName ? run : null) : null);
}

/* ---------- Riwayat ---------- */
function histView() {
  const box = h('div', {}, h('p', { class: 'muted' }, 'Memuat…'));
  api('GET', '/characters').then((rows) => {
    box.replaceChildren(h('div', { class: 'row' }, h('h3', {}, `Riwayat (${rows.length})`),
      rows.length ? h('button', { class: 'btn red sm', onclick: async () => {
        if (!confirm('Hapus SEMUA riwayat karakter? Tindakan ini tidak bisa dibatalkan.')) return;
        try { await api('DELETE', '/characters'); render(); } catch (e) { toast(e.message, true); }
      } }, 'Hapus semua') : null),
    h('div', { class: 'card' }, rows.length ? rows.map((r) => h('div', { class: 'item' },
      h('b', {}, r.name), h('div', { class: 'muted' }, r.created_at + ' UTC'),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost sm', onclick: () => { cur = r.data; lastName = ''; tab = 'gen'; render(); } }, 'Buka'),
        h('button', { class: 'btn ghost sm', onclick: () => copy(allText(r.data)) }, 'Copy All'),
        h('button', { class: 'btn red sm', onclick: async () => {
          if (!confirm(`Hapus "${r.name}" dari riwayat?`)) return;
          try { await api('DELETE', '/characters/' + r.id); render(); } catch (e) { toast(e.message, true); }
        } }, 'Hapus')))) : h('p', { class: 'muted' }, 'Belum ada karakter.')));
  }).catch((e) => { box.textContent = e.message; });
  return box;
}

/* ---------- Panduan ---------- */
function guideView() {
  const out = h('div');
  const steps = [
    'Buka tab Generate, isi nama karakter, lalu tekan Generate Character.',
    'Tekan Copy All (semua bagian sekaligus) atau tombol Copy di tiap bagian.',
    'Buka MochiChat dan buat karakter baru. Tempel tiap bagian ke kolom yang sama: Nama, Pembuka, Info Publik, Kepribadian/Latar Belakang/Awal Hubungan, Intro, dan Dialog Awal. (Nama kolom di aplikasinya bisa sedikit berbeda.)',
    'Kalau karakter belum di-ACC atau ditolak, edit sedikit bagian Dialog Awal (kalimat pembuka dari karakter), lalu kirim ulang di MochiChat.',
    'Kalau masih ditolak, tekan Generate Again di sini, lalu tempel hasil yang baru.',
    'Untuk beans: tekan tombol "Dapatkan Beans" di bawah untuk melihat info kode undangan dari owner.',
  ];
  const btn = h('button', { class: 'btn', onclick: async () => {
    try {
      const g = await api('GET', '/guide');
      out.replaceChildren(g.beans_text
        ? h('div', { class: 'card' }, h('div', { class: 'txt' }, g.beans_text), h('button', { class: 'btn ghost sm', onclick: () => copy(g.beans_text) }, 'Copy'))
        : h('p', { class: 'muted' }, 'Owner belum mengisi info kode undangan.'));
    } catch (e) { toast(e.message, true); }
  } }, 'Dapatkan Beans');
  return h('div', {}, h('div', { class: 'card' }, h('h3', {}, 'Cara memasukkan ke MochiChat'),
    h('ol', {}, steps.map((t) => h('li', {}, t)))), h('div', { class: 'card' }, h('h3', {}, 'Beans'), btn, out));
}

/* ---------- Token ---------- */
function tokenView() {
  const inp = h('input', { placeholder: 'Kode token', maxlength: 32 });
  const msg = h('p', { class: 'err' });
  return h('div', { class: 'card' }, h('h3', {}, 'Pakai token'), h('p', { class: 'muted' }, 'Token dari owner menambah kuota bonus.'), quotaLine(),
    inp, h('button', { class: 'btn', onclick: async () => {
      try { me = await api('POST', '/redeem', { code: inp.value }); toast('Token berhasil dipakai ♡'); render(); }
      catch (e) { msg.textContent = e.message; }
    } }, 'Pakai'), msg);
}

/* ---------- Chat ---------- */
function bubbles(msgs, mine) {
  return msgs.length ? msgs.map((m) => h('div', { class: 'bub' + (m.sender === mine ? ' me' : '') }, m.body, h('div', { class: 'muted', style: 'font-size:11px;color:inherit;opacity:.7' }, m.created_at + ' UTC')))
    : [h('p', { class: 'muted' }, 'Belum ada pesan.')];
}
function chatUI(loadMsgs, send, mineSender, title) {
  const list = h('div', { class: 'chatbox' });
  const inp = h('textarea', { placeholder: 'Tulis pesan…', maxlength: 1000, style: 'min-height:70px' });
  const load = async () => {
    try { const m = await loadMsgs(); const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 60 || !list.children.length; list.replaceChildren(...bubbles(m, mineSender)); if (atEnd) list.scrollTop = list.scrollHeight; }
    catch { /* abaikan error polling */ }
  };
  load(); clearInterval(timer); timer = setInterval(load, 8000);
  return h('div', { class: 'card' }, h('h3', {}, title), list, inp,
    h('button', { class: 'btn', onclick: act(async () => { const t = inp.value; await send(t); inp.value = ''; await load(); }) }, 'Kirim'));
}
function chatView() {
  return chatUI(() => api('GET', '/chat'), (t) => api('POST', '/chat', { body: t }), 'user', 'Chat ke Admin');
}

/* ---------- Owner ---------- */
function adminView() {
  const subs = [['users', 'Akun'], ['tokens', 'Token'], ['chat', 'Chat'], ['set', 'Pengaturan']];
  const body = { users: aUsers, tokens: aTokens, chat: aChat, set: aSettings }[adminTab]();
  return h('div', {}, h('nav', {}, subs.map(([k, l]) => h('button', { class: adminTab === k ? 'on' : '', onclick: () => { adminTab = k; render(); } }, l))), body);
}

function aUsers() {
  const box = h('div', {}, h('p', { class: 'muted' }, 'Memuat…'));
  const load = async () => {
    const [us, se, st] = await Promise.all([api('GET', '/admin/users'), api('GET', '/admin/settings'), api('GET', '/admin/stats')]);
    const nu = h('input', { placeholder: 'Username', maxlength: 30, autocomplete: 'off' });
    const np = h('input', { placeholder: 'Password (min 8 karakter)', autocomplete: 'off' });
    const nq = h('input', { type: 'number', min: 0, max: 1000, value: se.default_quota });
    const ns = h('select', {}, h('option', { value: '1' }, 'Active'), h('option', { value: '0' }, 'Inactive'));
    const info = created ? h('div', { class: 'item' }, h('b', {}, 'Akun dibuat:'),
      h('div', { class: 'txt' }, `Username: ${created.u}\nPassword: ${created.p}\nLogin: ${location.origin}`),
      h('button', { class: 'btn ghost sm', onclick: () => copy(`Username: ${created.u}\nPassword: ${created.p}\nLogin: ${location.origin}`) }, 'Copy info akun'),
      h('p', { class: 'muted' }, 'Password hanya tampil sekarang. Berikan ke pengguna secara pribadi.')) : null;
    const create = h('div', { class: 'card' }, h('h3', {}, 'Create New User'), nu, np,
      h('label', { class: 'muted' }, 'Kuota harian'), nq, h('label', { class: 'muted' }, 'Status'), ns,
      h('button', { class: 'btn', onclick: act(async () => {
        await api('POST', '/admin/users', { username: nu.value, password: np.value, daily_quota: +nq.value, active: ns.value === '1' });
        created = { u: nu.value.trim(), p: np.value };
      }, load) }, 'Buat akun'), info);
    const list = h('div', { class: 'card' }, h('h3', {}, `Akun (${us.length})`), us.map((u) => h('div', { class: 'item' },
      h('b', {}, u.username), ' ', h('span', { class: 'pill' }, u.role), h('span', { class: 'pill' }, u.active ? 'aktif' : 'nonaktif'),
      h('div', { class: 'muted' }, `Kuota ${u.used_today}/${u.daily_quota} hari ini · bonus ${u.bonus} · total generate ${u.total}`),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost sm', onclick: act(async () => { const v = prompt('Kuota harian baru:', u.daily_quota); if (v !== null) await api('PATCH', '/admin/users/' + u.id, { daily_quota: +v }); }, load) }, 'Kuota'),
        h('button', { class: 'btn ghost sm', onclick: act(async () => { const v = prompt('Tambah kuota bonus (negatif untuk mengurangi):', '10'); if (v !== null) await api('PATCH', '/admin/users/' + u.id, { add_bonus: +v }); }, load) }, '+ Bonus'),
        h('button', { class: 'btn ghost sm', onclick: act(async () => { const v = prompt('Password baru (min 8 karakter):'); if (v) { await api('PATCH', '/admin/users/' + u.id, { password: v }); toast('Password diubah'); } }) }, 'Password'),
        u.role === 'owner' ? null : [
          h('button', { class: 'btn ghost sm', onclick: act(() => api('PATCH', '/admin/users/' + u.id, { active: !u.active }), load) }, u.active ? 'Nonaktifkan' : 'Aktifkan'),
          h('button', { class: 'btn red sm', onclick: act(async () => { if (confirm(`Hapus akun ${u.username} beserta riwayatnya?`)) await api('DELETE', '/admin/users/' + u.id); }, load) }, 'Hapus')]))));
    const stats = h('div', { class: 'card' }, h('div', { class: 'grid' },
      h('div', { class: 'stat' }, h('b', {}, st.users), 'Pengguna'), h('div', { class: 'stat' }, h('b', {}, st.characters), 'Karakter tersimpan'),
      h('div', { class: 'stat' }, h('b', {}, st.generated_total), 'Total generate')));
    box.replaceChildren(stats, create, list);
  };
  load().catch((e) => { box.textContent = e.message; });
  return box;
}

function aTokens() {
  const box = h('div', {}, h('p', { class: 'muted' }, 'Memuat…'));
  const load = async () => {
    const [tk, tu] = await Promise.all([api('GET', '/admin/tokens'), api('GET', '/admin/token-uses')]);
    const tq = h('input', { type: 'number', min: 1, max: 1000, value: 10 });
    const tm = h('input', { type: 'number', min: 1, value: 1 });
    const tc = h('input', { placeholder: 'Kode (kosongkan untuk acak)', maxlength: 32 });
    const make = h('div', { class: 'card' }, h('h3', {}, 'Buat token'),
      h('label', { class: 'muted' }, 'Tambahan kuota per pemakaian'), tq, h('label', { class: 'muted' }, 'Batas pemakaian (1 = sekali pakai)'), tm, tc,
      h('button', { class: 'btn', onclick: act(async () => { const r = await api('POST', '/admin/tokens', { amount: +tq.value, max_uses: +tm.value, code: tc.value }); await copy(r.code); }, load) }, 'Buat token'));
    const list = h('div', { class: 'card' }, h('h3', {}, 'Daftar token'), tk.length ? tk.map((t) => h('div', { class: 'item' }, h('b', {}, t.code), ' ', h('span', { class: 'pill' }, t.active ? 'aktif' : 'nonaktif'),
      h('div', { class: 'muted' }, `+${t.amount} kuota · dipakai ${t.uses}/${t.max_uses}`),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', onclick: () => copy(t.code) }, 'Copy'),
        h('button', { class: 'btn ghost sm', onclick: act(() => api('PATCH', '/admin/tokens/' + t.id, { active: !t.active }), load) }, t.active ? 'Nonaktifkan' : 'Aktifkan')))) : h('p', { class: 'muted' }, 'Belum ada token.'));
    const uses = h('div', { class: 'card' }, h('h3', {}, 'Riwayat pemakaian token'),
      tu.length ? tu.map((x) => h('div', { class: 'item muted' }, `${x.used_at} UTC · ${x.username} · ${x.code}`)) : h('p', { class: 'muted' }, 'Belum ada.'));
    box.replaceChildren(make, list, uses);
  };
  load().catch((e) => { box.textContent = e.message; });
  return box;
}

function aChat() {
  const box = h('div', {}, h('p', { class: 'muted' }, 'Memuat…'));
  const showList = async () => {
    clearInterval(timer);
    const th = await api('GET', '/admin/chat');
    await refreshMe();
    box.replaceChildren(h('div', { class: 'card' }, h('h3', {}, 'Chat dari pengguna'), th.length ? th.map((t) => h('div', { class: 'item' },
      h('b', {}, t.username), t.unread ? h('span', { class: 'pill' }, `${t.unread} baru`) : null, h('div', { class: 'muted' }, t.last),
      h('button', { class: 'btn ghost sm', onclick: () => openThread(t) }, 'Buka'))) : h('p', { class: 'muted' }, 'Belum ada pesan masuk.')));
  };
  const openThread = (t) => {
    box.replaceChildren(h('button', { class: 'btn ghost sm', onclick: () => showList().catch((e) => toast(e.message, true)) }, '← Kembali'),
      chatUI(() => api('GET', '/admin/chat/' + t.id), (txt) => api('POST', '/admin/chat/' + t.id, { body: txt }), 'admin', `Chat dengan ${t.username}`));
  };
  showList().catch((e) => { box.textContent = e.message; });
  return box;
}

function aSettings() {
  const box = h('div', {}, h('p', { class: 'muted' }, 'Memuat…'));
  Promise.all([api('GET', '/admin/settings'), api('GET', '/guide')]).then(([se, gd]) => {
    const dq = h('input', { type: 'number', min: 0, max: 1000, value: se.default_quota });
    const dl = h('input', { type: 'number', min: 1, value: se.device_limit });
    const bt = h('textarea', { maxlength: 2000, value: gd.beans_text });
    const beansCard = h('div', { class: 'card' }, h('h3', {}, 'Info beans / kode undangan'),
      h('p', { class: 'muted' }, 'Teks ini tampil ke pengguna saat menekan Dapatkan Beans di tab Panduan.'), bt,
      h('button', { class: 'btn', onclick: act(async () => { await api('PUT', '/admin/guide', { beans_text: bt.value }); toast('Tersimpan'); }) }, 'Simpan'));
    box.replaceChildren(beansCard, h('div', { class: 'card' }, h('h3', {}, 'Pengaturan sistem'),
      h('label', { class: 'muted' }, 'Kuota harian default untuk akun baru'), dq,
      h('label', { class: 'muted' }, 'Batas pembuatan karakter per perangkat'), dl,
      h('p', { class: 'muted' }, `Zona waktu reset kuota: ${se.timezone} (diatur lewat QUOTA_TIMEZONE di server)`),
      h('button', { class: 'btn', onclick: act(async () => { await api('PUT', '/admin/settings', { default_quota: +dq.value, device_limit: +dl.value }); toast('Tersimpan'); }) }, 'Simpan')));
  }).catch((e) => { box.textContent = e.message; });
  return box;
}

/* Badge chat: perbarui jumlah pesan baru tanpa render ulang halaman */
setInterval(async () => {
  if (!me || tab === 'chat' || (tab === 'admin' && adminTab === 'chat')) return;
  try {
    me = await api('GET', '/me');
    const b = document.getElementById('tab-chat');
    if (b) b.textContent = me.unread ? `Chat Admin (${me.unread})` : 'Chat Admin';
  } catch { /* abaikan */ }
}, 30000);

(async () => { try { await refreshMe(); } catch { me = null; } render(); })();
