import test from 'node:test';
import assert from 'node:assert/strict';
import { matchShops, normalizeName } from '../lib/pancake/shop-map';
import { POS } from '../lib/shared/report-model';

test('normalizeName strips diacritics and punctuation', () => {
  assert.equal(normalizeName('Siêu vỏ gạo'), 'sieuvogao');
  assert.equal(normalizeName('MGT - APEX'), 'mgtapex');
  assert.equal(normalizeName('Oxytetra - Megatech'), 'oxytetramegatech');
});

void test('matchShops maps all 7 POS; shop MGT (tổng) is left out', () => {
  const shops = [
    { id: '1', name: 'Siêu Vô Gạo' },
    { id: '2', name: 'MGT-APEX' },
    { id: '3', name: 'Thủy sản Megatech' },
    { id: '4', name: 'BIO NANO' },
    { id: '5', name: 'MEGAROOT' },
    { id: '6', name: 'Oxytetra Megatech' },
    { id: '7', name: 'MGT' },
    { id: '8', name: 'HÔ HẤP - COMBO 2' },
  ];
  const result = matchShops(shops);
  assert.equal(result.size, POS.length);
  assert.equal(result.get('mgt-apex')?.id, '2');
  assert.equal(result.get('oxytetra')?.id, '6');
  assert.equal(result.get('ho-hap-combo-2')?.id, '8');
  assert.ok(![...result.values()].some((s) => s.id === '7'), 'cửa hàng tổng MGT không ghép vào POS nào');
});

void test('matchShops: cửa hàng tổng MGT (02/12/2026 bỏ khỏi web) không ghép vào MGT - APEX hay POS nào', () => {
  assert.equal(matchShops([{ id: '7', name: 'MGT' }]).size, 0);
  const loose = matchShops([{ id: '2', name: 'MGT - APEX (kho 1)' }, { id: '7', name: 'MGT' }]);
  assert.equal(loose.get('mgt-apex')?.id, '2');
  assert.equal(loose.size, 1);
});

void test('matchShops: HÔ HẤP - COMBO 2 khớp cả chữ không dấu, không khớp combo khác', () => {
  assert.equal(matchShops([{ id: '8', name: 'Ho hap - Combo 2' }]).get('ho-hap-combo-2')?.id, '8');
  assert.equal(matchShops([{ id: '9', name: 'HÔ HẤP - COMBO 1' }]).get('ho-hap-combo-2'), undefined);
});

test('matchShops leaves ambiguous names unmatched', () => {
  const result = matchShops([{ id: '1', name: 'BIO NANO 1' }, { id: '2', name: 'BIO NANO 2' }]);
  assert.equal(result.get('bio-nano'), undefined);
});
