// Ảnh ghép gửi Zalo: các ảnh báo cáo của một người ở cùng mốc xếp trong một khung (lib/zalo/gop.ts xếp chỗ).
// Vẽ từng phần bằng next/og đúng cỡ chỗ của nó (ảnh team thu nhỏ bằng transform nên chữ vẫn nét), rồi ghép điểm ảnh ở lib/zalo/png-ghep.ts.
import React from 'react';
import { ghepPng } from '@/lib/zalo/png-ghep';
import type { GopBox, xepGop } from '@/lib/zalo/gop';

export type GopPart = { node: React.ReactElement; width: number; height: number };
export const GOP_NEN: [number, number, number] = [213, 221, 216];

/** Một phần đúng cỡ chỗ đã xếp. scale 1 thì giữ nguyên khung gốc. */
export function phanVuaCho(p: GopPart, b: GopBox): GopPart {
  if (b.scale === 1) return p;
  return { width: b.w, height: b.h, node: (
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#ffffff' }}>
      <div style={{ display: 'flex', width: p.width, height: p.height, flexShrink: 0, transform: `scale(${b.scale})`, transformOrigin: 'top left' }}>{p.node}</div>
    </div>
  ) };
}

/** ve: vẽ một phần ra PNG (route giữ bản đã vẽ để nhiều người dùng chung). */
export async function veAnhGop(parts: GopPart[], at: ReturnType<typeof xepGop>, ve: (p: GopPart, i: number, scale: number) => Promise<ArrayBuffer>) {
  const con = [];
  for (const b of at.boxes) con.push({ png: new Uint8Array(await ve(phanVuaCho(parts[b.i], b), b.i, b.scale)), x: b.x, y: b.y });
  return ghepPng(at.width, at.height, con, GOP_NEN);
}
