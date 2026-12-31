// Backend report card ejen: semua data disimpan dalam Netlify Blobs, satu fail JSON bagi setiap ejen.
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';
import pilihan from '../../pilihan.json' with { type: 'json' };

const TZ = 'Asia/Kuala_Lumpur';
const KOSONG = /^(tiada|tidak ada|tak ada|takde|takda|tak de|xde|none|nil|no|n\/a|[-.\s]*)$/i;
const simpanan = nama => getStore({ name: nama, consistency: 'strong' });

class Gagal extends Error {}
const gagal = m => { throw new Gagal(m); };

// ---------- masa ----------
const kini = () => new Date().toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16); // 2027-01-05 10:00
const prev = m => { const [y, b] = m.split('-').map(Number); return b === 1 ? `${y - 1}-12` : `${y}-${String(b - 1).padStart(2, '0')}`; };
// Minggu 1 hingga 4 (minggu 4 dari 22 hari bulan). Isian lewat untuk bulan lepas dikira minggu 4.
const minggu = (at, m) => at.slice(0, 7) === m ? Math.min(4, Math.ceil(Number(at.slice(8, 10)) / 7)) : 4;
const diMinggu = (log, m, w) => log.filter(e => e.m === m && minggu(e.at, m) === w).at(-1);

// ---------- semakan input ----------
const teks = (s, n) => String(s ?? '').trim().slice(0, n);
function telefon(s) {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d[0] === '0') d = '6' + d; else if (d[0] === '1') d = '60' + d;
  if (!/^601\d{8,9}$/.test(d)) gagal('No telefon tak lengkap. Contoh: 012-345 6789.');
  return d;
}
function angka(d) {
  const [b, c, x] = [d.b, d.c, d.x].map(Number);
  if ([b, c, x].some(v => !(Number.isInteger(v) && v >= 0 && v < 1000))) gagal('Jumlah kes tidak sah.');
  return { b, c, x };
}
function tarikhLama(v, m) {
  return (Array.isArray(v) ? v : []).slice(0, 50).map(String).map(x => {
    if (!/^20\d\d-\d\d-\d\d$/.test(x) || isNaN(Date.parse(x)) || x >= m + '-01') gagal('Tarikh kes lama mesti sebelum bulan pertama anda isi.');
    return x;
  }).sort();
}
const senarai = (a, ok) => (Array.isArray(a) ? a : []).slice(0, 30).map(String)
  .filter(x => ok.includes(x) || x.startsWith('Lain: ') && !KOSONG.test(x.slice(6).trim())).map(x => x.slice(0, 200));

// On Going Case = kes dibawa dari bulan lepas + booking - convert - batal. Dikira semula untuk semua bulan.
function kira(a) {
  let m = '', bawa = 0, akhir = a.old.length, p;
  a.log.sort((x, y) => x.m < y.m ? -1 : x.m > y.m ? 1 : x.at < y.at ? -1 : x.at > y.at ? 1 : 0);
  for (const e of a.log) {
    if (e.m !== m) { m = e.m; bawa = akhir; p = { b: 0, c: 0, x: 0 }; }
    if (e.b < p.b || e.c < p.c || e.x < p.x) gagal('Jumlah bulan ini tak boleh kurang daripada minggu sebelumnya. Kalau minggu itu yang silap, admin perlu betulkan dahulu.');
    akhir = e.l = bawa + e.b - e.c - e.x;
    if (akhir < 0) gagal(`Convert dan batal melebihi kes yang ada (${bawa + e.b} kes, bulan ${m}).`);
    p = e;
  }
}
function baris(a) {
  const bulan = new Map();
  for (const e of a.log) bulan.set(e.m, [...(bulan.get(e.m) || []), e]);
  return [...bulan].map(([m, es]) => {
    const z = es.at(-1);
    return [z.at, m, a.p, z.b, z.l, z.c, z.iss, z.story, z.sug, z.tr, es.map(e => [e.at, e.b, e.l, e.c, e.x]), z.x];
  });
}
const milik = a => ({ name: a.n, old: a.old, rows: baris(a) });
const aktif = a => { if (a.off) gagal('Nombor ini tidak aktif. Hubungi admin.'); };

// ---------- simpanan ----------
const baca = p => simpanan('ejen').getWithMetadata(p, { type: 'json' });
// Baca, ubah, tulis. Kalau orang lain menulis serentak, ulang dengan data terkini supaya tiada yang hilang.
async function ubah(p, f, tiada) {
  const s = simpanan('ejen');
  for (let i = 0; i < 6; i++) {
    const r = await baca(p);
    const a = f(r ? r.data : null);
    if (!a) return gagal(tiada);
    const w = await s.setJSON(p, a, r ? { onlyIfMatch: r.etag } : { onlyIfNew: true });
    if (w.modified) return a;
    await new Promise(y => setTimeout(y, 40 + Math.random() * 120));
  }
  gagal('Sistem sibuk. Cuba sekali lagi sebentar lagi.');
}

// ---------- PIN admin ----------
const cap = s => createHash('sha256').update(String(s)).digest();
// Cubaan dikira sebelum PIN disemak, jadi cubaan serentak pun terhad: 6 bagi setiap alamat dan 60 keseluruhan dalam 15 minit.
async function cubaan(kunci, had) {
  const s = simpanan('sistem');
  for (let i = 0; i < 12; i++) {
    const r = await s.getWithMetadata(kunci, { type: 'json' }), t = Date.now();
    const g = r && r.data.hingga > t ? r.data : { n: 0, hingga: t + 9e5 };
    if (g.n >= had) gagal('Terlalu banyak cubaan. Cuba lagi dalam 15 minit.');
    const w = await s.setJSON(kunci, { n: g.n + 1, hingga: g.hingga }, r ? { onlyIfMatch: r.etag } : { onlyIfNew: true });
    if (w.modified) return () => s.delete(kunci);
    await new Promise(y => setTimeout(y, 30 + Math.random() * 90));
  }
  gagal('Sistem sibuk. Cuba sekali lagi sebentar lagi.');
}
async function admin(pin, ip) {
  const betul = process.env.ADMIN_PIN || '';
  if (betul.length < 8) gagal('PIN admin belum ditetapkan. Isi ADMIN_PIN (sekurang-kurangnya 8 aksara) dalam tetapan Netlify, kemudian deploy semula.');
  const buang = [await cubaan('ip-' + cap(ip).toString('hex').slice(0, 32), 6), await cubaan('semua', 60)];
  if (!timingSafeEqual(cap(pin), cap(betul))) gagal('PIN salah.');
  await Promise.all(buang.map(f => f()));
}

// ---------- dipanggil oleh halaman ----------
const fungsi = {
  apiStart: async () => ({ today: kini().slice(0, 10), ...pilihan }),
  apiLogin: async (_, t) => {
    const r = await baca(telefon(t));
    if (!r) return { state: 'new' };
    aktif(r.data);
    return milik(r.data);
  },
  apiRegister: async (_, t, nama) => {
    const p = telefon(t), n = teks(nama, 60);
    const ada = await baca(p);
    if (ada) { aktif(ada.data); return milik(ada.data); }
    if (!n) gagal('Isi nama anda.');
    return milik(await ubah(p, a => { if (a) { aktif(a); return a; } return { p, n, off: false, old: [], log: [], fix: [] }; }));
  },
  apiSubmit: async (_, t, d = {}) => {
    const p = telefon(t), at = kini(), cur = at.slice(0, 7);
    if (d.m !== cur && d.m !== prev(cur)) gagal('Hanya bulan ini dan bulan lepas boleh diisi.');
    const isi = { ...angka(d), iss: senarai(d.iss, pilihan.issues), story: teks(d.story, 600), sug: teks(d.sug, 600), tr: senarai(d.tr, pilihan.trainings) };
    return milik(await ubah(p, a => {
      if (!a) return null;
      aktif(a);
      // Sekali seminggu. Isian kedua dalam minggu yang sama ialah pembetulan, dan tarikh asal kekal.
      const sama = diMinggu(a.log, d.m, minggu(at, d.m));
      if (sama && d.m !== cur) gagal('Report card bulan itu sudah ditutup.');
      if (sama) Object.assign(sama, isi); else a.log.push({ at, m: d.m, ...isi });
      // Kes lama hanya boleh diisi bersama isian pertama.
      if (a.log.length === 1 && Array.isArray(d.old)) a.old = tarikhLama(d.old, d.m);
      kira(a);
      return a;
    }, 'Nombor ini belum didaftarkan.'));
  },
  apiAdmin: async (ip, pin) => {
    await admin(pin, ip);
    const s = simpanan('ejen'), { blobs } = await s.list(), semua = [];
    for (let i = 0; i < blobs.length; i += 25) semua.push(...await Promise.all(blobs.slice(i, i + 25).map(b => s.get(b.key, { type: 'json' }))));
    const ada = semua.filter(Boolean);
    return { agents: ada.map(a => [a.p, a.n, !a.off, a.old]), rows: ada.flatMap(baris) };
  },
  // Admin betulkan angka satu minggu, atau tarikh kes lama. Angka asal disimpan dalam a.fix.
  apiFix: async (ip, pin, t, d = {}) => {
    await admin(pin, ip);
    const tulis = e => `Booking ${e.b}, Convert ${e.c}, Batal ${e.x}`;
    return milik(await ubah(telefon(t), a => {
      if (!a) return null;
      let dulu, baru;
      if (d.old) {
        const old = tarikhLama(d.old, a.log.length ? a.log[0].m : kini().slice(0, 7));
        dulu = a.old.join(', ') || 'Tiada'; baru = old.join(', ') || 'Tiada'; a.old = old;
      } else {
        const e = diMinggu(a.log, String(d.m), Number(d.w));
        if (!e) gagal('Tiada isian untuk minggu itu.');
        dulu = tulis(e); Object.assign(e, angka(d)); baru = tulis(e);
      }
      kira(a);
      a.fix.push({ at: kini(), m: d.old ? 'Kes lama' : d.m, w: d.old ? '' : Number(d.w), dulu, baru, sebab: teks(d.why, 200) });
      return a;
    }, 'Ejen tiada dalam senarai.'));
  },
  apiStatus: async (ip, pin, t, hidup) => {
    await admin(pin, ip);
    const a = await ubah(telefon(t), a => a && { ...a, off: !hidup }, 'Ejen tiada dalam senarai.');
    return { on: !a.off };
  },
  // Salinan ejen yang dibuang disimpan dalam 'dibuang', kalau perlu dipulihkan.
  apiPadam: async (ip, pin, t) => {
    await admin(pin, ip);
    const p = telefon(t), r = await baca(p);
    if (!r) gagal('Ejen tiada dalam senarai.');
    await simpanan('dibuang').setJSON(`${p}-${Date.now()}`, r.data);
    await simpanan('ejen').delete(p);
    return { padam: true };
  },
};

export default async (req, context) => {
  let jawab;
  try {
    if (req.method !== 'POST') return new Response('Hanya POST', { status: 405 });
    const isi = await req.text();
    if (isi.length > 20000) gagal('Permintaan tidak sah.');
    let q; try { q = JSON.parse(isi); } catch { /* ditolak di bawah */ }
    if (!q || !Object.hasOwn(fungsi, q.fn)) gagal('Permintaan tidak sah.');
    jawab = { ok: await fungsi[q.fn](context?.ip || '-', ...(Array.isArray(q.args) ? q.args : [])) };
  } catch (e) {
    if (!(e instanceof Gagal)) console.error(e);
    jawab = { err: e instanceof Gagal ? e.message : 'Ada masalah pada sistem. Cuba sekali lagi.' };
  }
  return Response.json(jawab, { headers: { 'cache-control': 'no-store' } });
};
export const config = { path: '/api' };
