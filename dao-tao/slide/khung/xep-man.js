// Gộp các slide ngắn của một bài thành vài màn đầy đặn. Dữ liệu và số thứ tự slide giữ nguyên để lưu tiến độ và chấm điểm.
const BENH = [
  ['Tình huống', /^(tình huống|tên |tác nhân|lứa tuổi|lây thế nào|vì sao (?:quan trọng|con vật))/i],
  ['Nghe khách kể', /^(khách nói|dấu hiệu khách|4 câu phải hỏi|bảng phân loại)/i],
  ['Triệu chứng', /^(triệu chứng|diễn tiến|dấu hiệu|bệnh tích|mẩn đỏ|bệnh ngoài da|mất nước|các độc tố|gan thận|tìm nguyên nhân|lợn cắn)/i],
  ['Dễ nhầm với', /^(dễ nhầm|chẩn đoán)/i],
  ['Xử lý', /^(hướng xử lý|hướng dẫn|3 việc|phác đồ|kháng sinh theo|hồi phục|việc ở chuồng|khi nào chuyển|đèn đỏ|thiệt hại)/i],
  ['Sản phẩm dùng kèm', /^(sản phẩm|liên kết|câu hay bị hỏi|tóm tắt)/i],
];
const SAN_PHAM = [
  ['Sản phẩm', /^(ảnh và quy cách|quy cách|dùng cho)/i],
  ['Thành phần', /^thành phần/i],
  ['Liều dùng', /^(liều|máy tính|thời gian|thông tin tạm)/i],
  ['An toàn và tư vấn', /./],
];
const NHOM = { benh: BENH, ga: BENH, 'san-pham': SAN_PHAM };

const nang = slide => JSON.stringify(slide.khoi ?? slide).length + (slide.anh?.length ? 900 : 0);

/** Trả về các màn {ten, muc: [chỉ số slide]} theo thứ tự học, màn kiểm tra luôn ở cuối. */
export function xepMan(bai) {
  const so = bai.slide.map((_, i) => i).filter(i => bai.slide[i].kieu !== 'kiem-tra');
  const thi = bai.slide.flatMap((slide, i) => (slide.kieu === 'kiem-tra' ? [{ ten: 'Kiểm tra', muc: [i], thi: true }] : []));
  return [...(NHOM[bai.loai] ? theoNhom(bai, so, NHOM[bai.loai]) : theoDoDay(bai, so)), ...thi];
}

/** Bệnh và sản phẩm: gom theo việc của người nghe điện thoại. Nhóm chỉ có một câu ngắn thì nhập vào nhóm sau. */
function theoNhom(bai, so, mau) {
  const nhom = mau.map(([ten, khuon]) => ({ ten, khuon, muc: [] }));
  for (const i of so) (nhom.find(n => n.khuon.test(bai.slide[i].tieu_de)) ?? nhom[2]).muc.push(i);
  const man = nhom.filter(n => n.muc.length);
  for (let k = man.length - 2; k > 0; k--) {
    if (man[k].muc.reduce((t, i) => t + nang(bai.slide[i]), 0) > 420 || man[k].muc.length + man[k + 1].muc.length > 5) continue;
    man[k + 1] = { ten: man[k].ten + ', ' + haDau(man[k + 1].ten), muc: [...man[k].muc, ...man[k + 1].muc], gop: true };
    man.splice(k, 1);
  }
  return man.map(({ ten, muc, gop }) => ({ ten: muc.length === 1 && !gop ? tenGon(bai.slide[muc[0]].tieu_de) : ten, muc }));
}

/** Bài khác: gom các mục liền nhau tới khi đủ một màn. */
function theoDoDay(bai, so) {
  const man = [];
  let dang;
  let tong = bai.loai === 'goi-dien' ? 450 : 0; // ảnh bìa bài gọi điện chiếm sẵn nửa màn đầu
  for (const i of so) {
    const slide = bai.slide[i];
    const rieng = /^(man-hinh|luyen-goi|hoi-thoai)$/.test(slide.khoi?.[0]?.kieu ?? slide.kieu);
    if (!dang || rieng || dang.rieng || tong + nang(slide) > (slide.kieu === 'den-do' ? 1800 : 1500) || dang.muc.length === 4) {
      if (dang) tong = 0;
      dang = { ten: tenGon(slide.tieu_de), muc: [], rieng };
      man.push(dang);
    }
    dang.muc.push(i);
    tong += nang(slide);
  }
  // Mục lẻ quá ngắn thì nhập vào màn trước, tránh màn chỉ có một dòng.
  for (let k = man.length - 1; k > 0; k--) {
    if (man[k].rieng || man[k - 1].rieng || man[k].muc.reduce((t, i) => t + nang(bai.slide[i]), 0) > 330) continue;
    man[k - 1].muc.push(...man[k].muc);
    man.splice(k, 1);
  }
  // Màn gồm vài mục ngắn thì gọi tên theo cả mấy mục: "Thở, da, dáng".
  for (const m of man.slice(1)) {
    const ten = [...new Set(m.muc.map(i => tenGon(bai.slide[i].tieu_de)))];
    const gop = ten.map((t, i) => (i ? haDau(t) : t)).join(', ');
    if (ten.length > 1 && gop.length <= 42) m.ten = gop;
  }
  if (/^tên quốc tế/i.test(man[0]?.ten)) man[0].ten = 'Mở đầu';
  return man;
}

const haDau = ten => ten.replace(/^\p{Lu}(?=\p{Ll}|$|[\s,])/u, chu => chu.toLocaleLowerCase('vi'));
/** "Ba điều nhân viên cần nhớ · 2" chỉ khác số ở đuôi. */
export const tenGon = ten => ten.replace(/ · \d+$/, '');
