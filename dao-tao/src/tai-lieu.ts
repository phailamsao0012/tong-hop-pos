// Mỗi tab của sheet là một tài liệu: của ai (Chung, Sale, CSKH), học ngày nào, gồm những mục nào.
// Luật chia: tab ghi rõ SALE hoặc CSKH thì là phần riêng; mọi tab còn lại là phần chung, cả hai bên đều học.
import {
  docBangKichBanTheoGiaiDoan,
  docKichBanTheoO,
  docMucSanPham,
  docMucPancake,
  docMucVoGao,
  docTabBang,
  o,
  timTab,
  type GoiSheet,
  type MucBaiHoc,
  type TabSheet,
} from './noi-dung';
import type { TenBieuTuong } from './bieu-tuong';
import { haChu, tachDong } from './van-ban';
import { docCauHinh, foldVi, type BoPhan, type Env } from './types';

export type PhanHoc = 'chung' | BoPhan;
export type KieuTaiLieu = 'san-pham' | 'kich-ban' | 'buoc' | 'vo-gao' | 'ca-benh' | 'vac-xin' | 'lich-ga' | 'phac-do' | 'gia' | 'bang' | 'pancake';

export interface TaiLieu {
  slug: string;
  ngay: number;
  boPhan: PhanHoc;
  ten: string;
  moTa: string;
  bieuTuong: TenBieuTuong;
  kieu: KieuTaiLieu;
  tab: TabSheet;
  muc: MucBaiHoc[];
}

interface KhaiBao extends Omit<TaiLieu, 'tab' | 'muc'> {
  tab: string;
  docMuc: (tab: TabSheet) => MucBaiHoc[];
}

const motMuc = (id: string, ten: string) => (tab: TabSheet) => {
  const m = docTabBang(tab, id, ten);
  return m ? [m] : [];
};

const KHAI_BAO: KhaiBao[] = [
  {
    slug: 'san-pham', ngay: 1, boPhan: 'chung', kieu: 'san-pham', bieuTuong: 'hop', tab: 'SẢN PHẨM', docMuc: docMucSanPham,
    ten: 'Bảng sản phẩm', moTa: 'Công dụng, liều, thời gian ngưng của từng sản phẩm',
  },
  {
    slug: 'kich-ban-goi', ngay: 2, boPhan: 'chung', kieu: 'kich-ban', bieuTuong: 'dien-thoai', tab: 'KỊCH BẢN',
    docMuc: tab => docBangKichBanTheoGiaiDoan(tab),
    ten: 'Kịch bản gọi khách', moTa: 'Từ lúc khách nhận hàng tới chăm định kỳ, bán thêm, xử lý phàn nàn',
  },
  {
    slug: 'ca-thuong-gap', ngay: 2, boPhan: 'chung', kieu: 'ca-benh', bieuTuong: 'hoi', tab: 'BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC',
    docMuc: motMuc('ca-thuong-gap', 'Bệnh thường gặp sau khi chăm sóc'),
    ten: 'Ca bệnh khách hay hỏi', moTa: 'Câu khách hỏi và cách bác sĩ công ty trả lời',
  },
  {
    slug: 'vac-xin-lon', ngay: 2, boPhan: 'chung', kieu: 'vac-xin', bieuTuong: 'tiem', tab: 'VACINE CHO LỢN',
    docMuc: motMuc('vac-xin-lon', 'Lịch vắc xin cho lợn'),
    ten: 'Lịch vắc xin cho lợn', moTa: 'Từ 1 ngày tuổi đến 55 ngày tuổi',
  },
  {
    slug: 'vo-gao', ngay: 2, boPhan: 'chung', kieu: 'vo-gao', bieuTuong: 'lua', tab: 'KỊCH BẢN VÔ GẠO', docMuc: docMucVoGao,
    ten: 'Kịch bản Vô gạo (lúa)', moTa: 'Hỏi ruộng, tính số gói, hẹn đợt phun',
  },
  {
    slug: 'sale-mycos', ngay: 2, boPhan: 'sale', kieu: 'buoc', bieuTuong: 'dien-thoai', tab: 'SALE MYCOS',
    docMuc: tab => docKichBanTheoO(tab, 'kb-sale', 'Kịch bản Sale'),
    ten: 'Kịch bản bán Mycos', moTa: 'Mở đầu, hỏi triệu chứng, nói hậu quả, giới thiệu phác đồ',
  },
  {
    slug: 'cskh-mycos', ngay: 2, boPhan: 'cskh', kieu: 'gia', bieuTuong: 'the-gia', tab: 'CSKH MYCOS',
    docMuc: motMuc('kb-cskh-mycos', 'Chương trình CSKH Mycos'),
    ten: 'Chương trình Mycos', moTa: 'Combo, quà tặng và giá cho khách nuôi heo bị Mycos',
  },
  {
    slug: 'lich-cham-ga', ngay: 3, boPhan: 'chung', kieu: 'lich-ga', bieuTuong: 'lich', tab: 'LỊCH CHĂM GÀ',
    docMuc: motMuc('lich-cham-ga', 'Lịch chăm gà'),
    ten: 'Lịch chăm gà', moTa: 'Úm, nhiệt độ, thuốc phòng và vắc xin theo ngày tuổi',
  },
  {
    slug: 'phac-do-ga', ngay: 3, boPhan: 'chung', kieu: 'phac-do', bieuTuong: 'toa', tab: 'PHÁC ĐỒ GÀ',
    docMuc: motMuc('phac-do-ga', 'Phác đồ gà'),
    ten: 'Phác đồ gà', moTa: 'Triệu chứng, cách phòng và điều trị các bệnh hay gặp',
  },
  {
    slug: 'chuong-trinh-sale', ngay: 3, boPhan: 'sale', kieu: 'bang', bieuTuong: 'the-gia', tab: 'CHƯƠNG TRÌNH SALE',
    docMuc: motMuc('ct-sale-1', 'Chương trình bán hàng Sale'),
    ten: 'Chương trình bán hàng Sale', moTa: 'Combo, quà tặng và giá của Sale',
  },
  {
    slug: 'gia-lon', ngay: 3, boPhan: 'cskh', kieu: 'gia', bieuTuong: 'the-gia', tab: 'GIÁ CSKH LỢN',
    docMuc: motMuc('ct-cskh-lon', 'Giá CSKH Lợn'),
    ten: 'Giá CSKH Lợn', moTa: 'Combo, quà tặng và giá khi chăm khách nuôi lợn',
  },
  {
    slug: 'gia-ga', ngay: 3, boPhan: 'cskh', kieu: 'gia', bieuTuong: 'the-gia', tab: 'GIÁ CSKH GÀ',
    docMuc: motMuc('ct-cskh-ga', 'Giá CSKH Gà'),
    ten: 'Giá CSKH Gà', moTa: 'Combo, quà tặng và giá khi chăm khách nuôi gà',
  },
];

/** Các tài liệu một bộ phận phải học. Tab chưa có trong sheet, hoặc công tắc đang tắt, thì không hiện. */
export function dsTaiLieu(env: Env, goi: GoiSheet, boPhan: BoPhan): TaiLieu[] {
  const ch = docCauHinh(env);
  const kq: TaiLieu[] = [];
  for (const { tab: tenTab, docMuc, ...k } of KHAI_BAO) {
    if (k.boPhan !== 'chung' && k.boPhan !== boPhan) continue;
    if (k.slug === 'ca-thuong-gap' && !ch.hienTabBenh) continue;
    if (k.slug === 'phac-do-ga' && !ch.hienPhacDo) continue;
    const tab = timTab(goi.tabs, tenTab);
    const muc = tab ? docMuc(tab) : [];
    if (tab && muc.length > 0) kq.push({ ...k, tab, muc });
  }
  const tabPancake = timTab(goi.tabs, 'PANCAKE');
  for (const m of tabPancake ? docMucPancake(tabPancake, boPhan) : []) {
    kq.push({
      slug: `pancake-${m.id.toLowerCase()}`, ngay: 4, boPhan: m.boPhan ?? 'chung', kieu: 'pancake', bieuTuong: 'man-hinh',
      ten: m.tieuDe, moTa: `${m.buoc?.length ?? 0} bước thao tác`, tab: tabPancake!, muc: [m],
    });
  }
  return kq;
}

export function docMucTheoNgay(env: Env, goi: GoiSheet, ngay: number, boPhan: BoPhan): MucBaiHoc[] {
  return dsTaiLieu(env, goi, boPhan).filter(t => t.ngay === ngay).flatMap(t => t.muc);
}

// ======================== BẢNG GIÁ ========================

export interface DongGia {
  mua: string;
  gia: string;
  qua: string;
  ghiChu: string;
}

export interface BangGia {
  nhom: string;
  ten: string;
  ghiChu: string;
  dong: DongGia[];
}

type CotGia = 'mua' | 'gia' | 'qua' | 'tong' | 'ghiChu';

function loaiCot(chu: string): CotGia | null {
  const f = foldVi(chu);
  if (f === 'combo' || f === 'san pham' || f === 'so luong') return 'mua';
  if (f === 'gia') return 'gia';
  if (f === 'thanh tien' || f === 'tong tien') return 'tong';
  if (f.startsWith('qua tang')) return 'qua';
  return f === 'ghi chu' ? 'ghiChu' : null;
}

const gonDong = (s: string) => s.replace(/\s+/g, ' ').trim();
/** "600,000 ₫" → "600.000 đ". */
export const chuanGia = (s: string) => gonDong(s).replace(/(\d),(?=\d{3})/g, '$1.').replaceAll('₫', 'đ');
const HET_BAN = /good ?kill|het hang/;

function tachQua(mua: string, qua: string): { mua: string; qua: string } {
  if (qua || /tặng.*-\s*\d+\s*tặng/i.test(mua)) return { mua, qua };
  const m = /^(.*?\S)\s+tặng\s+(.+)$/i.exec(mua);
  return m ? { mua: m[1], qua: m[2] } : { mua, qua };
}

/** Sheet xếp nhiều sản phẩm cạnh nhau, mỗi khối có dòng tên, dòng tiêu đề cột rồi tới các mức mua. */
export function docBangGia(tab: TabSheet): { thongBao: string; bang: BangGia[] } {
  const hang = tab.hang;
  const rong = Math.max(0, ...hang.map(r => r.length));
  const laTieuDe = (r: string[]) => r.filter(c => loaiCot(c)).length >= 2;
  const dsTieuDe = hang.flatMap((r, i) => (i > 0 && laTieuDe(r) ? [i] : []));
  const thongBao = dsTieuDe.length > 0
    ? hang.slice(0, dsTieuDe[0] - 1).flat().map(c => c.trim()).filter(Boolean).join('\n') : '';

  let nhom = '';
  const bang: BangGia[] = [];
  for (const [thu, i] of dsTieuDe.entries()) {
    const dauBang = Array.from({ length: rong }, (_, c) => c).filter(c => o(hang[i - 1], c) && loaiCot(o(hang[i], c)));
    if (o(hang[i - 1], 0) && !loaiCot(o(hang[i], 0))) nhom = haChu(o(hang[i - 1], 0));
    const het = thu + 1 < dsTieuDe.length ? dsTieuDe[thu + 1] - 1 : hang.length;
    for (const [k, dau] of dauBang.entries()) {
      const cuoi = dauBang[k + 1] ?? rong;
      const cot = new Map<CotGia, number>();
      let quaChon = '';
      for (let c = dau; c < cuoi; c++) {
        const loai = loaiCot(o(hang[i], c));
        if (loai && !cot.has(loai)) cot.set(loai, c);
        const chon = loai === 'qua' ? /\((.+)\)/s.exec(o(hang[i], c)) : null;
        if (chon) quaChon = `Quà tặng chọn: ${gonDong(chon[1])}`;
      }
      const [ten, ...phu] = o(hang[i - 1], dau).split('\n').map(gonDong).filter(Boolean);
      if (HET_BAN.test(foldVi(o(hang[i - 1], dau)))) continue;
      const lay = (r: string[], loai: CotGia) => (cot.has(loai) ? o(r, cot.get(loai)!) : '');
      const dong: DongGia[] = [];
      for (const r of hang.slice(i + 1, het)) {
        if (r.every(c => !c.trim())) break;
        if (r.slice(dau, cuoi).every(c => !c.trim())) continue;
        const gia = chuanGia(lay(r, 'gia'));
        const tong = chuanGia(lay(r, 'tong'));
        dong.push({
          ...tachQua(gonDong(lay(r, 'mua')), gonDong(lay(r, 'qua'))),
          gia: tong || gia,
          ghiChu: [tong && gia && tong !== gia ? `Đơn giá ${gia}` : '', gonDong(lay(r, 'ghiChu'))].filter(Boolean).join(' · '),
        });
      }
      if (dong.length > 0) {
        bang.push({ nhom, ten, ghiChu: [...phu.map(p => p.replace(/^\(\s*|\s*\)$/g, '')), quaChon].filter(Boolean).join(' · '), dong });
      }
    }
  }
  return { thongBao, bang };
}

// ======================== LỊCH THEO NGÀY TUỔI ========================

export interface MocNgay {
  ngay: string;
  viec: { ten: string; chiTiet: string }[];
}

export interface PhanLich {
  ten: string;
  cot: string[];
  moc: MocNgay[];
  luuY: string[];
}

export function docLichVacXin(tab: TabSheet): MocNgay[] {
  return tab.hang.filter(r => o(r, 1) && /\d/.test(o(r, 0))).map(r => ({
    ngay: gonDong(o(r, 0).replace(/ngày tuổi/i, '')).replace(/\s*-\s*/, '–'),
    viec: tachDong(o(r, 1)).map(d => ({ ten: haChu(d.replace(/^-\s*/, '')), chiTiet: '' })),
  }));
}

/** Tab nhiều phần nối nhau: dòng tên phần, dòng tiêu đề cột, các dòng theo ngày tuổi rồi tới lưu ý. */
export function docPhanLich(tab: TabSheet): PhanLich[] {
  const phan: PhanLich[] = [];
  let ten = '';
  for (const r of tab.hang) {
    const co = r.map(c => c.trim());
    const so = co.filter(Boolean).length;
    if (so === 0) continue;
    const cuoi = phan.at(-1);
    if (foldVi(co[0]) === 'ngay tuoi') {
      phan.push({ ten, cot: co, moc: [], luuY: [] });
    } else if (so === 1 && co[0]) {
      if (/^-/.test(co[0])) cuoi?.luuY.push(co[0].replace(/^-\s*|\s*-\s*$/g, ''));
      else if (!foldVi(co[0]).startsWith('luu y')) ten = haChu(co[0]);
    } else if (cuoi) {
      const viec = { ten: tachDong(co[1] ?? '').join(' '), chiTiet: co.slice(2).filter(Boolean).join('\n') };
      if (co[0]) cuoi.moc.push({ ngay: co[0], viec: [viec] });
      else cuoi.moc.at(-1)?.viec.push(viec);
    }
  }
  return phan.filter((p, i) => p.moc.length > 0 && phan.findIndex(q => q.ten === p.ten) === i);
}

// ======================== PHÁC ĐỒ GÀ, CA BỆNH ========================

export interface NhomPhacDo {
  benh: { ten: string; trieuChung: string }[];
  phong: string;
  dieuTri: string;
}

/** Trong sheet nhiều bệnh dùng chung một ô phòng và điều trị (ô gộp): dòng trống ăn theo dòng trên. */
export function docPhacDo(tab: TabSheet): NhomPhacDo[] {
  const nhom: NhomPhacDo[] = [];
  for (const r of tab.hang.slice(1)) {
    if (!o(r, 0)) continue;
    if (o(r, 2) || o(r, 3) || nhom.length === 0) nhom.push({ benh: [], phong: o(r, 2), dieuTri: o(r, 3) });
    nhom.at(-1)!.benh.push({ ten: gonDong(o(r, 0)), trieuChung: o(r, 1) });
  }
  return nhom;
}

export interface CaBenh {
  so: string;
  hoi: string;
  tra: string;
  vat: 'lon' | 'ga' | 'khac';
}

export function docCaBenh(tab: TabSheet): CaBenh[] {
  return tab.hang.slice(1).filter(r => o(r, 1)).map(r => {
    const chu = ` ${foldVi(`${o(r, 1)} ${o(r, 2)}`)} `;
    return {
      so: o(r, 0), hoi: haChu(o(r, 1)), tra: o(r, 2),
      vat: /\b(heo|lon|nai|ta lon|chau phi|lien cau|tach me)\b/.test(chu) ? 'lon' : /\b(ga|vit)\b/.test(chu) ? 'ga' : 'khac',
    };
  });
}
