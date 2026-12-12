const express = require('express');

const SOURCE = 'https://taixiu.maksh3979madfw.com/api/luckydice/GetSoiCau';
const PORT = process.env.PORT || 3000;
const REFRESH_MS = 5000;
const HISTORY_LIMIT = 20;

let cache = { latest: null, history: [] };
let lastError = null;

function toSession(item) {
  return {
    phien: item.SessionId,
    xuc_xac_1: item.FirstDice,
    xuc_xac_2: item.SecondDice,
    xuc_xac_3: item.ThirdDice,
    tong: item.DiceSum,
    ket_qua: item.BetSide === 0 ? 'TAI' : 'XIU',
    update_at: (item.CreatedDate || '').replace('T', ' ').slice(0, 19)
  };
}

async function fetchData() {
  const res = await fetch(SOURCE, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list) || list.length === 0) throw new Error('API khong tra ve mang hop le');
  const sessions = list.map(toSession);
  const sorted = sessions.slice().sort((a, b) => Number(b.phien) - Number(a.phien));
  return { latest: sorted[0], history: sorted.slice(0, HISTORY_LIMIT) };
}

async function refresh() {
  try {
    const data = await fetchData();
    cache = data;
    lastError = null;
    console.log(`[${new Date().toISOString()}] max789 phien ${data.latest.phien}`);
  } catch (e) {
    lastError = e.message;
    console.error('Refresh loi:', e.message);
  }
}

function chuanHoaHuong(huong) {
  if (typeof huong === 'string') {
    const h = huong.trim().toUpperCase();
    if (h === 'TÀI' || h === 'TAI' || h === 'T') return 'TÀI';
  }
  return 'XỈU';
}

function voteLop1(lichSu) {
  if (!lichSu || lichSu.length === 0) return 'TÀI';
  if (lichSu.length < 3) {
    return chuanHoaHuong(lichSu[lichSu.length - 1].ket_qua_thuc);
  }

  let mocXX;
  if (lichSu.length >= 18) {
    mocXX = [lichSu[lichSu.length - 18], lichSu[lichSu.length - 10], lichSu[lichSu.length - 8]];
  } else {
    mocXX = [lichSu[lichSu.length - 3], lichSu[lichSu.length - 2], lichSu[lichSu.length - 1]];
  }

  const tongV1 = mocXX.reduce((s, p) => s + Number(p.x1 || 0), 0);
  const tongV2 = mocXX.reduce((s, p) => s + Number(p.x2 || 0), 0);
  const tongV3 = mocXX.reduce((s, p) => s + Number(p.x3 || 0), 0);

  const voteV1 = (tongV1 % 2 === 0) ? 'TÀI' : 'XỈU';
  const voteV2 = (tongV2 % 2 === 0) ? 'TÀI' : 'XỈU';
  const voteV3 = (tongV3 % 2 === 0) ? 'TÀI' : 'XỈU';

  const diemTai = [voteV1, voteV2, voteV3].filter(v => v === 'TÀI').length * 2.0;
  const diemXiu = [voteV1, voteV2, voteV3].filter(v => v === 'XỈU').length * 2.0;

  if (diemTai > diemXiu) return 'TÀI';
  if (diemXiu > diemTai) return 'XỈU';
  return chuanHoaHuong(lichSu[lichSu.length - 1].ket_qua_thuc);
}

const app = express();

app.get('/api/max789/predict', (req, res) => {
  if (!cache.history.length) {
    return res.status(503).json({ error: 'Chua co du lieu', detail: lastError });
  }

  const lichSu = cache.history.slice().reverse().map((p) => ({
    x1: p.xuc_xac_1,
    x2: p.xuc_xac_2,
    x3: p.xuc_xac_3,
    ket_qua_thuc: (() => {
      const kq = (p.ket_qua || '').trim().toUpperCase();
      if (kq.includes('TÀI') || kq.includes('TAI') || kq === 'T') return 'TÀI';
      if (kq.includes('XỈU') || kq.includes('XIU') || kq === 'X') return 'XỈU';
      return (Number(p.tong) >= 11) ? 'TÀI' : 'XỈU';
    })()
  }));

  const phienGanNhat = cache.latest?.phien ?? null;
  const phienDuDoan = phienGanNhat != null ? Number(phienGanNhat) + 1 : null;

  res.json({
    chu_so_huu: '@dndcc1',
    du_doan: voteLop1(lichSu),
    phien_du_doan: phienDuDoan,
    phien_gan_nhat: phienGanNhat,
    ket_qua_phien_gan_nhat: cache.latest?.ket_qua ?? null
  });
});

app.listen(PORT, () => {
  console.log(`Max789 predict API chay tai http://localhost:${PORT}/api/max789/predict`);
  refresh();
  setInterval(refresh, REFRESH_MS);
});
