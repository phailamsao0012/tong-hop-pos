import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_BOT_LINK, normalizeBotLink } from '../lib/zalo/bot-link';

void test('normalizeBotLink nhận link Zalo, thêm https khi thiếu', () => {
  assert.equal(normalizeBotLink('https://zalo.me/1234567890'), 'https://zalo.me/1234567890');
  assert.equal(normalizeBotLink('  zalo.me/1234567890 '), 'https://zalo.me/1234567890');
  assert.equal(normalizeBotLink('http://zalo.me/abc'), 'https://zalo.me/abc');
  assert.equal(normalizeBotLink('https://bot.zapps.me/x?y=1'), 'https://bot.zapps.me/x?y=1');
});

void test('normalizeBotLink xoá khi để trống, từ chối link lạ', () => {
  assert.equal(normalizeBotLink(''), '');
  assert.equal(normalizeBotLink('   '), '');
  assert.equal(normalizeBotLink('https://evil.example/zalo.me'), null);
  assert.equal(normalizeBotLink('https://zalo.me.evil.example/x'), null);
  assert.equal(normalizeBotLink('javascript:alert(1)'), null);
  assert.equal(normalizeBotLink('https://user:pw@zalo.me/x'), null);
  assert.equal(normalizeBotLink(123), null);
  assert.equal(normalizeBotLink(`https://zalo.me/${'a'.repeat(400)}`), null);
});

void test('normalizeBotLink đổi link trang quản trị bot sang link mở chat', () => {
  assert.equal(normalizeBotLink('https://bot.zaloplatforms.com/bots/1234567890123'), 'https://zalo.me/1234567890123');
  assert.equal(normalizeBotLink('https://bot.zaloplatforms.com/settings'), null);
  assert.equal(normalizeBotLink(DEFAULT_BOT_LINK), DEFAULT_BOT_LINK);
});
