'use client';

// Nút "Bộ lọc" ở hàng Đang xem (việc 3, plan 14 việc anh Vũ duyệt 09/12/2026): chọn Bao gồm / Loại trừ theo từng trường giống Pancake.
// Trang có nút: Đơn hàng, Tổng quan Sale, Tổng quan CSKH, Vận đơn (lib/shared/bo-loc-trang.ts, khoá 'loc'). Luật ghi ở lib/shared/loc-filter.ts.
import { useState } from 'react';
import { Filter, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { LOC_FIELDS, LOC_FIELD_NAMES, LOC_MAX_DAYS, LOC_MODE_NAMES, locFieldShort, locValueName, type LocField, type LocMode, type LocRule } from '@/lib/shared/loc-filter';
import type { LocOptions } from '@/lib/reports/loc-options';
import { SegmentedControl } from './ui-kit';
import { useApi } from './use-api';
import { usePosIds } from './pos-store';
import { locLabel, setLocField, setLocRules, useLocRules } from './loc-store';
import { SpBadge } from './sp-badge';

const valueName = (f: LocField, v: string) => locValueName(f, v, { [v]: locLabel(f, v) });

/** Gom lựa chọn theo nhóm lớn (sản phẩm theo bảng tên chung), giữ thứ tự xuất hiện. */
function groupOptions(opts: LocOptions[LocField]): [string, LocOptions[LocField]][] {
  const out = new Map<string, LocOptions[LocField]>();
  for (const o of opts) { const g = o.group ?? ''; out.set(g, [...(out.get(g) ?? []), o]); }
  return [...out];
}

function FieldRow({ f, rule, options }: { f: LocField; rule: LocRule | undefined; options: LocOptions | null }) {
  const [mode, setMode] = useState<LocMode>(rule?.m ?? 'in');
  const values = rule?.v ?? [];
  const opts = options?.[f] ?? [];
  const names = Object.fromEntries(opts.map((o) => [o.value, o.label]));
  const set = (m: LocMode, v: string[]) => setLocField(f, m, v, names);
  const free = opts.filter((o) => !values.includes(o.value));
  return (
    <div className="grid gap-1.5 border-b border-line py-2 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-28 text-[13px] font-semibold text-ink">{LOC_FIELD_NAMES[f]}</span>
        <SegmentedControl<LocMode> size="sm" ariaLabel={`${LOC_FIELD_NAMES[f]}: bao gồm hay loại trừ`} value={mode}
          onChange={(m) => { setMode(m); if (values.length) set(m, values); }}
          options={[{ value: 'in', label: LOC_MODE_NAMES.in }, { value: 'out', label: LOC_MODE_NAMES.out }]} />
        {values.length > 0 && <button type="button" className="link tap text-[12px]" onClick={() => set(mode, [])}>Bỏ</button>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {values.map((v) => (
          <span key={v} className={`loc-pill ${mode === 'out' ? 'is-out' : ''}`}>
            {f === 'product' && <SpBadge kh={v} />}<span className="max-w-52 truncate">{names[v] ?? valueName(f, v)}</span>
            <button type="button" className="tap" aria-label={`Bỏ ${names[v] ?? valueName(f, v)}`} onClick={() => set(mode, values.filter((x) => x !== v))}><X size={12} aria-hidden="true" /></button>
          </span>
        ))}
        <select className="loc-add" aria-label={`Thêm ${LOC_FIELD_NAMES[f].toLowerCase()}`} value="" disabled={!options}
          onChange={(e) => { if (e.target.value) set(mode, [...values, e.target.value]); }}>
          <option value="">{options ? (free.length ? '+ Thêm…' : 'Đã chọn hết') : 'Đang tải…'}</option>
          {groupOptions(free).map(([g, list]) => {
            const items = list.map((o) => <option key={o.value} value={o.value}>{o.label}{o.count ? ` · ${o.count} đơn` : ''}</option>);
            return g ? <optgroup key={g} label={g}>{items}</optgroup> : items;
          })}
        </select>
      </div>
    </div>
  );
}

function LocEditor() {
  const rules = useLocRules();
  const [posIds] = usePosIds();
  const api = useApi<LocOptions>(`/api/reports/loc-options?posIds=${posIds.join(',')}`, { keep: true });
  return (
    <div className="grid w-[min(560px,calc(100vw-40px))] gap-0 p-1.5">
      <div className="flex items-center gap-2 pb-1">
        <b className="text-[14px]">Bộ lọc bao gồm / loại trừ</b>
        {rules.length > 0 && <button type="button" className="link tap ml-auto text-[12.5px] font-semibold" onClick={() => setLocRules([])}>Xoá hết</button>}
      </div>
      {api.error && <p className="text-[12px] text-bad">{api.error}</p>}
      {LOC_FIELDS.map((f) => <FieldRow key={f} f={f} rule={rules.find((r) => r.f === f)} options={api.data} />)}
      <p className="pt-1.5 text-[11.5px] leading-snug text-ink-3">
        Nhiều trường thì đơn phải thoả tất cả. Bao gồm: đơn có ít nhất một giá trị đã chọn; Loại trừ: đơn không có giá trị nào.
        Sản phẩm theo tên chung (bảng sản phẩm anh duyệt 9/12): đơn có món bán thuộc tên đó, quà tặng không tính. Thẻ và marketer lấy từ đơn 60 ngày gần nhất.
        Áp cho: các ô số đơn, doanh thu, tỉ lệ chốt ở Tổng quan; danh sách Đơn nguồn; các bước Vận đơn, hãng vận chuyển, ô Hôm nay đã chuyển đi. Khối Xu hướng, Data mới, Dự đoán chưa theo bộ lọc.
        Có bộ lọc thì số tính lại từ đơn gốc (chậm hơn vài giây, kỳ tối đa {LOC_MAX_DAYS} ngày). Giữ nguyên khi sang trang khác có nút này.
      </p>
    </div>
  );
}

/** Nút Bộ lọc + viên tóm tắt từng luật (bấm ✕ bỏ luật). */
export function LocChip() {
  const rules = useLocRules();
  const count = rules.reduce((a, r) => a + r.v.length, 0);
  return (
    <>
      <Popover>
        <PopoverTrigger render={<button type="button" className={`btn sm ${rules.length ? 'is-warn' : ''}`} aria-label={`Bộ lọc bao gồm / loại trừ${count ? `: ${count} giá trị` : ''}`} title="Bộ lọc bao gồm / loại trừ" />}>
          <Filter size={14} aria-hidden="true" /><span>{count ? `Bộ lọc · ${count}` : 'Bộ lọc'}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto max-h-[75vh] overflow-y-auto p-0">
          <LocEditor />
        </PopoverContent>
      </Popover>
      {rules.map((r) => (
        <span key={r.f} className={`loc-pill ${r.m === 'out' ? 'is-out' : ''}`} title={`${LOC_FIELD_NAMES[r.f]} · ${LOC_MODE_NAMES[r.m]}: ${r.v.map((v) => valueName(r.f, v)).join(', ')}`}>
          <span className="max-w-64 truncate">{locFieldShort(r.f)} · {r.m === 'out' ? 'trừ' : 'gồm'} {r.v.map((v) => valueName(r.f, v)).join(', ')}</span>
          <button type="button" className="tap" aria-label={`Bỏ bộ lọc ${LOC_FIELD_NAMES[r.f]}`} onClick={() => setLocField(r.f, r.m, [])}><X size={12} aria-hidden="true" /></button>
        </span>
      ))}
    </>
  );
}
