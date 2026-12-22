// JSON bài học được đóng gói bên Worker để giữ phần chấm điểm trên máy chủ.
import danhMuc from '../slide/du-lieu/danh-muc.json';
import lienKet from '../slide/du-lieu/lien-ket.json';
import anhDaiDien from '../slide/du-lieu/anh-dai-dien.json';
import G01 from '../slide/du-lieu/G01.json';
import G02 from '../slide/du-lieu/G02.json';
import G03 from '../slide/du-lieu/G03.json';
import G04 from '../slide/du-lieu/G04.json';
import G05 from '../slide/du-lieu/G05.json';
import G06 from '../slide/du-lieu/G06.json';
import G07 from '../slide/du-lieu/G07.json';
import G08 from '../slide/du-lieu/G08.json';
import G09 from '../slide/du-lieu/G09.json';
import G10 from '../slide/du-lieu/G10.json';
import G11 from '../slide/du-lieu/G11.json';
import G12 from '../slide/du-lieu/G12.json';
import K01 from '../slide/du-lieu/K01.json';
import K02 from '../slide/du-lieu/K02.json';
import K03 from '../slide/du-lieu/K03.json';
import K04 from '../slide/du-lieu/K04.json';
import L01 from '../slide/du-lieu/L01.json';
import L02 from '../slide/du-lieu/L02.json';
import L03 from '../slide/du-lieu/L03.json';
import L04 from '../slide/du-lieu/L04.json';
import L05 from '../slide/du-lieu/L05.json';
import L06 from '../slide/du-lieu/L06.json';
import L07 from '../slide/du-lieu/L07.json';
import L08 from '../slide/du-lieu/L08.json';
import L09 from '../slide/du-lieu/L09.json';
import L10 from '../slide/du-lieu/L10.json';
import L11 from '../slide/du-lieu/L11.json';
import L12 from '../slide/du-lieu/L12.json';
import L13 from '../slide/du-lieu/L13.json';
import L14 from '../slide/du-lieu/L14.json';
import L15 from '../slide/du-lieu/L15.json';
import L16 from '../slide/du-lieu/L16.json';
import KB01 from '../slide/du-lieu/KB01.json';
import KB02 from '../slide/du-lieu/KB02.json';
import KB03 from '../slide/du-lieu/KB03.json';
import KB04 from '../slide/du-lieu/KB04.json';
import KB05 from '../slide/du-lieu/KB05.json';
import SM01 from '../slide/du-lieu/SM01.json';
import SM02 from '../slide/du-lieu/SM02.json';
import SM03 from '../slide/du-lieu/SM03.json';
import CG01 from '../slide/du-lieu/CG01.json';
import N1 from '../slide/du-lieu/N1.json';
import N2 from '../slide/du-lieu/N2.json';
import N3 from '../slide/du-lieu/N3.json';
import N4 from '../slide/du-lieu/N4.json';
import SP01 from '../slide/du-lieu/SP01.json';
import SP02 from '../slide/du-lieu/SP02.json';
import SP03 from '../slide/du-lieu/SP03.json';
import SP04 from '../slide/du-lieu/SP04.json';
import SP05 from '../slide/du-lieu/SP05.json';
import SP06 from '../slide/du-lieu/SP06.json';
import SP07 from '../slide/du-lieu/SP07.json';
import SP08 from '../slide/du-lieu/SP08.json';
import SP09 from '../slide/du-lieu/SP09.json';
import SP10 from '../slide/du-lieu/SP10.json';
import SP11 from '../slide/du-lieu/SP11.json';
import SP12 from '../slide/du-lieu/SP12.json';
import SP13 from '../slide/du-lieu/SP13.json';
import SP14 from '../slide/du-lieu/SP14.json';
import SP15 from '../slide/du-lieu/SP15.json';
import SP16 from '../slide/du-lieu/SP16.json';
import SP17 from '../slide/du-lieu/SP17.json';
import SP18 from '../slide/du-lieu/SP18.json';
import SP19 from '../slide/du-lieu/SP19.json';
import PK01 from '../slide/du-lieu/PK01.json';
import PK02 from '../slide/du-lieu/PK02.json';
import PK03 from '../slide/du-lieu/PK03.json';
import PK04 from '../slide/du-lieu/PK04.json';
import PK05 from '../slide/du-lieu/PK05.json';
import PK06 from '../slide/du-lieu/PK06.json';
import PK07 from '../slide/du-lieu/PK07.json';
import PK08 from '../slide/du-lieu/PK08.json';
import PK09 from '../slide/du-lieu/PK09.json';
import PK10 from '../slide/du-lieu/PK10.json';
import PS01 from '../slide/du-lieu/PS01.json';
import PS02 from '../slide/du-lieu/PS02.json';
import PS03 from '../slide/du-lieu/PS03.json';
import PC01 from '../slide/du-lieu/PC01.json';
import PC02 from '../slide/du-lieu/PC02.json';
import PC03 from '../slide/du-lieu/PC03.json';
import PC04 from '../slide/du-lieu/PC04.json';

export interface CauBaiHoc {
  kieu: string;
  de: string;
  slide_lien_quan: number;
  cho_duyet?: boolean;
  on_tap?: boolean;
  lua_chon?: string[];
  dap_an?: (number | string)[];
  cap?: string[][];
  giai_thich?: string;
  nhieu?: boolean;
  con?: string;
  /** Ảnh chụp màn hình và các ô được bấm của câu "bấm đúng chỗ". */
  man?: Record<string, unknown>;
  truong?: string[];
  ngu_canh?: string;
  /** Lời câu hỏi khi đứng ngoài bài (ôn nhanh, bài thi). */
  de_rieng?: string;
  /** Các câu cùng nhóm hỏi cùng một ý. */
  nhom_cau?: string;
  /** Không đưa vào ôn nhanh và bài thi. */
  chi_trong_bai?: boolean;
}

export interface BaiHoc {
  ma: string;
  slide: Record<string, unknown>[];
  cau_hoi: CauBaiHoc[];
}

const bai: Readonly<Record<string, BaiHoc>> = {
  G01, G02, G03, G04, G05, G06, G07, G08,
  G09, G10, G11, G12, K01, K02, K03, K04,
  L01, L02, L03, L04, L05, L06, L07, L08,
  L09, L10, L11, L12, L13, L14, L15, L16,
  KB01, KB02, KB03, KB04, KB05, SM01, SM02, SM03, CG01,
  N1, N2, N3, N4, SP01, SP02, SP03, SP04,
  SP05, SP06, SP07, SP08, SP09, SP10, SP11, SP12,
  SP13, SP14, SP15, SP16, SP17, SP18, SP19,
  PK01, PK02, PK03, PK04, PK05, PK06, PK07, PK08, PK09, PK10,
  PS01, PS02, PS03, PC01, PC02, PC03, PC04,
};

export { danhMuc, anhDaiDien };

export function layBai(ma: string): BaiHoc | undefined {
  return Object.hasOwn(bai, ma) ? bai[ma] : undefined;
}

export function layDuLieuBai(ten: string) {
  if (ten === 'danh-muc') return danhMuc;
  if (ten === 'lien-ket') return lienKet;
  if (ten === 'anh-dai-dien') return anhDaiDien;
  const lesson = layBai(ten);
  if (!lesson) return undefined;
  return {
    ...lesson,
    cau_hoi: lesson.cau_hoi.map(({ kieu, de, slide_lien_quan, cho_duyet, on_tap }) => ({
      kieu, de, slide_lien_quan, cho_duyet, on_tap,
    })),
  };
}
