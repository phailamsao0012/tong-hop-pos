// Ký hiệu và tên ngắn của POS (anh Vũ 12/11/2026 duyệt: SVG, APEX, TS, BN, ROOT, OXY; 01/12/2026 thêm HH2).
// Dùng cho chip cạnh tên nhân viên và cột POS trong bảng gọn. POS lạ thì trả lại mã / tên gốc.
export const POS_SHORT: Record<string, { code: string; name: string }> = {
  // 07/12/2026: tên ngắn theo tên cửa hàng mới trên Pancake (anh Vũ "cho tên giống hệt"), ký hiệu GENTA, MYCOS, DOXY (mã POS giữ nguyên).
  'sieu-vo-gao': { code: 'GENTA', name: 'Gentadox' },
  'mgt-apex': { code: 'APEX', name: 'Apex' },
  'thuy-san': { code: 'TS', name: 'Thuỷ sản' },
  'bio-nano': { code: 'DOXY', name: 'Doxy Tylo' },
  megaroot: { code: 'ROOT', name: 'Megaroot' },
  oxytetra: { code: 'MYCOS', name: 'Mycos Suis' },
  // 01/12/2026: POS mới HÔ HẤP - COMBO 2.
  'ho-hap-combo-2': { code: 'HH2', name: 'Hô hấp 2' },
};
export const posCode = (posId: string) => POS_SHORT[posId]?.code ?? posId.toUpperCase().slice(0, 4);
export const posShortName = (posId: string, fallback?: string) => POS_SHORT[posId]?.name ?? fallback ?? posId;
