// Biến chữ thô trong ô Google Sheet thành HTML dễ đọc: gạch đầu dòng, đề mục, đoạn; không đổi lời.
import { esc } from './types';

const TEN_RIENG = [
  'APP', 'Circo', 'E. coli', 'Spectomycin', 'Mycos', 'Suis', 'Megatech', 'GENTADOX', 'FLO-DOXY', 'BENCID', 'DOXY TYLO',
  'FLO DOXY', 'NUTRI MAX', 'BOGARU', 'GROWTH', 'BIO CLEAN', 'BIO NANO', 'VASEED', 'OXYTETRA', 'GLUCO KC', 'MONOCOX', 'HEPAPLUS',
  'DETOX POWER', 'GLUCAN IMMUNO', 'SUPER BIO', 'ALL ZYME', 'BIG SIZE', 'BROME', 'MAX', 'CSKH', 'KH', 'CRD', 'HDSD', 'Zalo', 'H5N1',
  'Newcastle',
];
const GACH_DAU = /^(?:[-–•*+➡✅❌⚡🌿🌾🔥💪]\uFE0F?\s*)+/u;

function coChuThuong(s: string): boolean {
  return s !== s.toUpperCase();
}

/** "HƯỚNG DẪN SAU MUA" → "Hướng dẫn sau mua", giữ nguyên tên thuốc và chữ viết tắt. */
export function haChu(s: string): string {
  const goc = s.replace(/\s+/g, ' ').trim();
  if (!goc || coChuThuong(goc)) return goc;
  let kq = goc.toLowerCase().replaceAll('vacine', 'vắc xin').replaceAll('ecoli', 'e. coli').replaceAll('flo- doxy', 'flo-doxy').replaceAll('flo - doxy', 'flo-doxy');
  for (const ten of TEN_RIENG) {
    kq = kq.replace(new RegExp(`(?<![\\p{L}])${ten.replace('.', '\\.')}(?![\\p{L}])`, 'giu'), ten);
  }
  return kq.charAt(0).toUpperCase() + kq.slice(1);
}

/** Câu mẫu trong sheet có tên một người thật: đổi thành ô điền tên của người đang học. */
export function boTenThat(s: string): string {
  return s.replace(/Em tên là (?:[\p{L}.…]+ ?){1,3}? ?Thú Y/gu, 'Em tên là [Tên bạn] Thú Y');
}

function laDeMuc(dong: string): boolean {
  if (dong.length > 110 || GACH_DAU.test(dong)) return false;
  if (dong.endsWith(':')) return true;
  return !coChuThuong(dong) && (dong.match(/\p{L}/gu)?.length ?? 0) > 5;
}

export function tachDong(s: string): string[] {
  return boTenThat(s).split(/\r?\n/).map(d => d.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export function veVanBan(s: string): string {
  let html = '';
  let dangMo = false;
  for (const d of tachDong(s)) {
    if (dangMo && d.startsWith('(')) {
      // Liều hoặc chú thích xuống dòng ngay dưới một ý: để chung ý đó.
      html = `${html.slice(0, -5)} <span class="kem">${esc(d)}</span></li>`;
    } else if (laDeMuc(d) || laDeMuc(d.replace(GACH_DAU, '')) && d.endsWith(':')) {
      if (dangMo) html += '</ul>';
      dangMo = false;
      html += `<h4>${esc(haChu(d.replace(GACH_DAU, '')))}</h4>`;
    } else if (GACH_DAU.test(d)) {
      const chu = d.replace(GACH_DAU, '');
      if (!chu) continue;
      html += `${dangMo ? '' : '<ul>'}<li>${esc(haChu(chu))}</li>`;
      dangMo = true;
    } else {
      if (dangMo) html += '</ul>';
      dangMo = false;
      html += `<p>${esc(d)}</p>`;
    }
  }
  return `<div class="vb">${html}${dangMo ? '</ul>' : ''}</div>`;
}

/** Tách "TÊN\n( chú thích)" thành tên và chú thích. */
export function tachTen(s: string): { ten: string; phu: string } {
  const gon = s.replace(/\s+/g, ' ').trim();
  const m = /^([^()]*?)\s*\(\s*([^()]+?)\s*\)\s*$/.exec(gon);
  return m && m[1] ? { ten: haChu(m[1]), phu: m[2] } : { ten: haChu(gon), phu: '' };
}
