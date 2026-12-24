// Hàng đợi của ô "Bỏ voucher vào gói hàng" (lib/voucher/hang-phat.ts): mạng chậm, rớt, bị từ chối đều không ghép nhầm tờ với đơn. Mã giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NGHI_THU_LAI, taoHang, type Goi } from '../lib/voucher/hang-phat';

class Mang extends Error {}
const cap = (g: Goi) => `${g.ma}>${g.don}${g.pos ? `@${g.pos}` : ''}`;
/** Máy chủ giả: nhớ tờ nào ghi cho đơn nào, trả lời "đã ghi rồi" khi gửi lại đúng cặp cũ. */
function dung(kich: ((g: Goi, lan: number) => 'xong' | 'rot_truoc' | 'rot_sau' | 'tu_choi') = () => 'xong') {
  const ghi = new Map<string, string>(), nhat: string[] = [], doi: number[] = [], nghi: number[] = [], cho: (() => void)[] = [];
  let dang = 0, lan = 0;
  const hang = taoHang<string>({
    gui: async (g) => {
      assert.equal(++dang, 1, 'mỗi lúc chỉ gửi một cặp'); const k = kich(g, ++lan); nhat.push(`gửi ${cap(g)}`);
      try {
        await new Promise<void>((r) => { cho.push(r); });
        if (k === 'rot_truoc') throw new Mang('rớt mạng');
        if (k === 'tu_choi') throw new Error('không được');
        const co = ghi.get(g.ma); if (co !== undefined && co !== g.don) throw new Error(`ghép nhầm ${cap(g)}`);
        ghi.set(g.ma, g.don); if (k === 'rot_sau') throw new Mang('rớt mạng');
        return co === undefined ? 'ghi' : 'đã ghi rồi';
      } finally { dang--; }
    },
    thuLai: (e) => e instanceof Mang, xong: (g, r) => { nhat.push(`${r} ${cap(g)}`); }, hong: (g, e) => { nhat.push(`hỏng ${cap(g)}: ${(e as Error).message}`); }, doi: (n) => { doi.push(n); }, nghi: async (ms) => { nghi.push(ms); },
  });
  /** Để mọi việc đang chờ chạy tới khi không còn câu trả lời nào treo. */
  const chay = async () => { for (let i = 0; i < 60; i++) { cho.shift()?.(); await new Promise((r) => { setImmediate(r); }); } };
  return { hang, ghi, nhat, doi, nghi, chay };
}

void test('quét liền tay lúc máy chủ trả lời chậm: gửi lần lượt, đúng thứ tự, tờ nào vẫn của đơn nấy', async () => {
  const f = dung(); for (let i = 1; i <= 5; i++) f.hang.them({ ma: `TO${i}`, don: `${i}` });
  assert.deepEqual(f.nhat, ['gửi TO1>1'], 'cặp sau đợi cặp trước'); assert.deepEqual(f.doi, [1, 2, 3, 4, 5]);
  await f.chay(); assert.deepEqual([...f.ghi], [1, 2, 3, 4, 5].map((i) => [`TO${i}`, `${i}`])); assert.deepEqual(f.nhat, [1, 2, 3, 4, 5].flatMap((i) => [`gửi TO${i}>${i}`, `ghi TO${i}>${i}`])); assert.deepEqual(f.doi, [1, 2, 3, 4, 5, 4, 3, 2, 1, 0]);
  // Hàng đã cạn thì thêm cặp mới vẫn chạy.
  f.hang.them({ ma: 'TO6', don: '6', pos: 'p' }); await f.chay(); assert.deepEqual(f.nhat.slice(-2), ['gửi TO6>6@p', 'ghi TO6>6@p']); assert.equal(f.doi.at(-1), 0);
});

void test('rớt mạng trước hay sau khi máy chủ ghi: tự gửi lại đúng cặp đó, không ghi hai lần, gói sau vẫn chờ', async () => {
  for (const kieu of ['rot_truoc', 'rot_sau'] as const) {
    const f = dung((g, lan) => (g.ma === 'TO1' && lan <= 2 ? kieu : 'xong')); f.hang.them({ ma: 'TO1', don: '1' }); f.hang.them({ ma: 'TO2', don: '2' }); await f.chay();
    assert.deepEqual(f.nhat, ['gửi TO1>1', 'gửi TO1>1', 'gửi TO1>1', `${kieu === 'rot_sau' ? 'đã ghi rồi' : 'ghi'} TO1>1`, 'gửi TO2>2', 'ghi TO2>2'], kieu); assert.deepEqual(f.nghi, NGHI_THU_LAI); assert.deepEqual([...f.ghi], [['TO1', '1'], ['TO2', '2']]);
  }
});

void test('hết lượt gửi lại, hoặc máy chủ từ chối: báo hỏng đúng cặp đó rồi chạy tiếp, không kẹt cả hàng', async () => {
  const f = dung((g) => (g.ma === 'TO1' ? 'rot_truoc' : g.ma === 'TO2' ? 'tu_choi' : 'xong')); for (let i = 1; i <= 3; i++) f.hang.them({ ma: `TO${i}`, don: `${i}` }); await f.chay();
  assert.deepEqual(f.nhat, [...Array.from({ length: NGHI_THU_LAI.length + 1 }, () => 'gửi TO1>1'), 'hỏng TO1>1: rớt mạng', 'gửi TO2>2', 'hỏng TO2>2: không được', 'gửi TO3>3', 'ghi TO3>3'], 'bị từ chối thì không gửi lại');
  assert.deepEqual([...f.ghi], [['TO3', '3']]); assert.equal(f.doi.at(-1), 0);
});
