# teamsafrich

Report card ejen, dihoskan di Netlify. Data disimpan dalam Netlify Blobs, bukan dalam repo ini.

- `halaman.html`: borang ejen dan dashboard admin. Selepas ubah, jalankan `python3 bina.py` untuk bina semula `site/`.
- `pilihan.json`: senarai masalah dan training.
- `netlify/functions/api.mjs`: simpan dan kira data.
- PIN admin ditetapkan sebagai `ADMIN_PIN` dalam Environment variables di Netlify. Jangan tulis PIN dalam repo ini.
