'use client';

// Hàng "Đang xem" (khung mới G2, anh Vũ ok 06/12/2026): một hàng ngay dưới tên trang gom các bộ lọc chung
// Kỳ · POS · Bộ phận · Văn phòng · Team · Trạng thái đơn. Mỗi bộ lọc là một nút nhỏ ghi giá trị đang chọn, bấm mở ô chọn.
// Trang không dùng bộ lọc nào (lib/shared/bo-loc-trang.ts) thì nút đó mờ đi và cuối hàng ghi "Trang này không lọc theo …".
// Hàng chỉ đổi chỗ đặt nút: vẫn ghi vào đúng các kho bộ lọc cũ (period-store, pos-store, team-store, status-store) nên câu hỏi gửi máy chủ không đổi.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, Check, Building2, Filter, Layers, ListFilter, RotateCcw, Store, UsersRound } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { PRESETS, type PresetKey } from '@/lib/shared/periods';
import { BO_LOC_TEN, type BoLoc } from '@/lib/shared/bo-loc-trang';
import { DEFAULT_STATUS, parseStatus, type StatusPreset } from '@/lib/pancake/order-status';
import type { Branch } from '@/lib/teams/branch';
import { todayVn } from '@/lib/shared/report-time';
import { usePeriod } from './period-store';
import { usePosIds } from './pos-store';
import { scopedPos, useScope } from './access-store';
import { posVar } from './ui-kit';
import { TEAM_LABELS, setBranch, setHrUnit, setTeam, useBranch, useHrUnit, useMktPerson, setMktPerson, useTeamChoice } from './team-store';
import { setOrderStatus, useOrderStatus } from './status-store';
import { GlobalStatusFilter } from './status-filter';
import { HrTeamPicker } from './hr-team-picker';
import { BranchSwitch } from './branch-switch';
import { reloadAllApis, useApi, useRefreshStatus } from './use-api';
import { useMediaQuery } from './use-media';
import { PosVien } from './pos-vien';
import { LocChip } from './loc-filter';
import { setLocRules, useLocRules } from './loc-store';
import type { Team } from '@/lib/teams/team';
import { TOI_GIAN } from './tg/co';
import { Khe } from './tg/khe';

/** Các bộ lọc hàng "Đang xem" đang giữ cho trang này: ô chọn kỳ / POS trong trang tự ẩn để không vẽ hai lần (app/dang-xem-ctx.ts). */
export { DangXemOwner, useBarOwns } from './dang-xem-ctx';

/** Chạy fn khi key đổi (bỏ lần đầu): việc phụ trang tự làm khi đổi bộ lọc (về trang 1, bỏ dòng đang chọn) nay theo kho bộ lọc thay vì theo nút. */
export function useKhiDoi(key: string, fn: () => void) {
  const prev = useRef(key);
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  useEffect(() => {
    if (prev.current === key) return;
    prev.current = key;
    fnRef.current();
  }, [key]);
}

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const dmy = (d: string) => `${dm(d)}/${d.slice(0, 4)}`;
const ROW = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-2';

function DimChip({ icon: Icon, value, f }: { icon: typeof Store; value: string; f: BoLoc }) {
  return (
    <span className="btn sm is-dim" aria-disabled="true" title={`Trang này không lọc theo ${BO_LOC_TEN[f]}`}>
      <Icon size={14} aria-hidden="true" /><span className="max-w-36 truncate">{value}</span>
    </span>
  );
}

function Chip({ icon: Icon, value, warn, label, children, wide }: { icon: typeof Store; value: string; warn?: boolean; label: string; children: ReactNode; wide?: boolean }) {
  return (
    <Popover>
      <PopoverTrigger render={<button type="button" className={`btn sm ${warn ? 'is-warn' : ''}`} aria-label={`${label}: ${value}`} title={label} />}>
        <Icon size={14} aria-hidden="true" /><span className="max-w-72 truncate">{value}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className={`${wide ? 'w-auto max-w-[calc(100vw-24px)]' : 'w-72'} max-h-[70vh] gap-1 overflow-y-auto p-1.5`}>{children}</PopoverContent>
    </Popover>
  );
}

function KyChip() {
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const [custom, setCustom] = useState(preset === 'custom');
  const range = `${dm(start)}${end !== start ? ` – ${dmy(end)}` : `/${start.slice(0, 4)}`}`;
  // Giao diện tối giản: chỉ tên kỳ, khoảng ngày đã đứng cạnh tên trang.
  const value = preset !== 'custom' && preset in PRESETS ? TOI_GIAN ? PRESETS[preset as PresetKey] : `${PRESETS[preset as PresetKey]} · ${range}` : range;
  return (
    <Chip icon={CalendarDays} value={value} label="Kỳ báo cáo">
      {(Object.keys(PRESETS) as PresetKey[]).filter((k) => k !== 'custom').map((k) => (
        <button key={k} type="button" className={`${ROW} ${preset === k ? 'bg-tint font-semibold text-primary' : 'text-ink'}`} onClick={() => { setCustom(false); setPreset(k); }}>
          <Check size={14} className={preset === k ? '' : 'invisible'} aria-hidden="true" />{PRESETS[k]}
        </button>
      ))}
      <button type="button" className={`${ROW} ${preset === 'custom' ? 'bg-tint font-semibold text-primary' : 'text-ink'}`} onClick={() => { setCustom(true); setPreset('custom'); }}>
        <Check size={14} className={preset === 'custom' ? '' : 'invisible'} aria-hidden="true" />{PRESETS.custom}
      </button>
      {(custom || preset === 'custom') && (
        <div className="flex items-center gap-2 border-t px-2 pb-1 pt-2">
          <Input aria-label="Từ ngày" type="date" className="w-auto min-w-0 flex-1" value={start} max={end} onChange={(e) => setStart(e.target.value)} />
          <ArrowRight size={14} className="shrink-0 text-ink-4" aria-hidden="true" />
          <Input aria-label="Đến ngày" type="date" className="w-auto min-w-0 flex-1" value={end} min={start} max={todayVn()} onChange={(e) => setEnd(e.target.value)} />
        </div>
      )}
    </Chip>
  );
}

function PosChip() {
  const [posIds, setPosIds] = usePosIds();
  const visible = scopedPos(useScope());
  if (visible.length <= 1) return null;
  const on = visible.filter((p) => posIds.includes(p.id));
  const all = on.length === visible.length;
  return (
    <Chip icon={Store} value={all ? `${visible.length} POS` : on.length === 1 ? on[0].name : `${on.length}/${visible.length} POS`} warn={!all} label="POS">
      {visible.map((p) => {
        const sel = posIds.includes(p.id);
        return (
          <button key={p.id} type="button" aria-pressed={sel} className={`${ROW} text-ink`}
            onClick={() => setPosIds(sel ? (posIds.length > 1 ? posIds.filter((id) => id !== p.id) : posIds) : [...posIds, p.id])}>
            <span className="size-2 shrink-0 rounded-full" style={{ background: posVar(p.id), opacity: sel ? 1 : 0.45 }} aria-hidden="true" />
            <span className={`min-w-0 flex-1 truncate ${sel ? '' : 'text-ink-3'}`}>{p.name}</span>
            <Check size={14} className={sel ? 'text-primary' : 'invisible'} aria-hidden="true" />
          </button>
        );
      })}
      <div className="flex gap-1 border-t pt-1">
        <button type="button" className={`${ROW} justify-center font-medium text-primary`} onClick={() => setPosIds(visible.map((p) => p.id))}>Chọn tất cả</button>
      </div>
      <p className="px-2 pb-1 text-[11px] text-ink-3">Lựa chọn POS dùng chung mọi trang, giữ nguyên khi sang trang khác.</p>
    </Chip>
  );
}

function BoPhanChip() {
  const team = useTeamChoice();
  return (
    <Chip icon={Layers} value={team === 'all' ? 'Tất cả bộ phận' : TEAM_LABELS[team]} warn={team !== 'all'} label="Bộ phận">
      {(Object.keys(TEAM_LABELS) as Team[]).map((t) => (
        <button key={t} type="button" className={`${ROW} ${team === t ? 'bg-tint font-semibold text-primary' : 'text-ink'}`} onClick={() => setTeam(t)}>
          <Check size={14} className={team === t ? '' : 'invisible'} aria-hidden="true" />{t === 'all' ? 'Tất cả bộ phận' : TEAM_LABELS[t]}
        </button>
      ))}
    </Chip>
  );
}

function useBranchName(): string {
  const branch = useBranch();
  // Cùng địa chỉ BranchSwitch vẫn gọi (lưu sẵn), không thêm câu hỏi mới lên máy chủ.
  const api = useApi<{ offices: Branch[] }>('/api/reports/overview?branches=1');
  return branch ? api.data?.offices.find((o) => o.id === branch)?.name ?? 'Một văn phòng' : 'Tổng (mọi văn phòng)';
}
function VanPhongChip() {
  const branch = useBranch();
  return (
    <Chip icon={Building2} value={useBranchName()} warn={!!branch} label="Văn phòng" wide>
      <div className="flex flex-wrap items-center gap-2 p-1"><BranchSwitch /></div>
    </Chip>
  );
}

export function DangXemBar({ filters, deptLabel, canTeam, canBoPhan, section }: {
  /** Bộ lọc chung trang này dùng (bo-loc-trang). */ filters: readonly BoLoc[];
  /** Trang thuộc một bộ phận (Sale, CSKH...): bộ phận đã lọc sẵn theo trang. */ deptLabel?: string;
  /** Người này được chọn team. */ canTeam: boolean;
  /** Người này xem được mọi bộ phận (tài khoản riêng Sale / CSKH không đổi được). */ canBoPhan: boolean;
  /** Mục bộ phận đang mở ở thanh bên (lọc danh sách team). */
} & { section?: string }) {
  const team = useTeamChoice();
  const branch = useBranch();
  const unit = useHrUnit();
  const person = useMktPerson();
  const status = useOrderStatus();
  const locRules = useLocRules();
  const { busy, freshAt } = useRefreshStatus();
  const updatedText = freshAt ? new Date(freshAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }) : null;
  const branchName = useBranchName();
  const has = (f: BoLoc) => filters.includes(f);
  const dimmed: BoLoc[] = [];
  const dim = (f: BoLoc) => { dimmed.push(f); return true; };
  // Tài khoản khoá một bộ phận (Leader Sale...) không tính bộ phận là "đã đổi": Đặt lại không đụng tới bộ phận của họ.
  const changed = (canBoPhan && team !== 'all') || !!branch || !!unit || !!person || status !== DEFAULT_STATUS || (has('loc') && locRules.length > 0);
  const statusShort = parseStatus(status, DEFAULT_STATUS as StatusPreset).short;
  // Máy tính: POS là hàng viên bấm thẳng ngay dưới (anh Vũ 07/12/2026 "các pos cho về như cũ đi cho dễ bấm").
  // Điện thoại: giữ nút "POS" mở danh sách cho gọn, hàng viên dài sẽ tràn ngang.
  const desk = useMediaQuery('(min-width: 768px)');
  const [posIds, setPosIds] = usePosIds();
  const posRow = has('pos') && desk;
  if (TOI_GIAN) {
    // Giao diện tối giản: kỳ, bộ phận, một nút "Lọc" gom các bộ lọc ít đổi, rồi nút của trang; hàng cửa hàng ngay dưới. Vẫn ghi vào đúng các kho bộ lọc cũ.
    const boPhan = canBoPhan && has('bo-phan') && !deptLabel;
    const them = has('van-phong') || (canTeam && has('team')) || has('trang-thai') || has('loc') || (has('pos') && !desk);
    // Bộ lọc đang khác mặc định mà trang này không theo: nói thẳng ở cuối hàng cửa hàng, vì nút mờ không còn.
    const khongTheo = ([['bo-phan', canBoPhan && !deptLabel && team !== 'all'], ['van-phong', !!branch], ['team', !!unit], ['trang-thai', status !== DEFAULT_STATUS], ['loc', locRules.length > 0]] as [BoLoc, boolean][])
      .filter(([f, on]) => on && !has(f)).map(([f]) => BO_LOC_TEN[f]);
    const soLoc = [has('van-phong') && !!branch, canTeam && has('team') && (!!unit || !!person), has('trang-thai') && status !== DEFAULT_STATUS, has('loc') && locRules.length > 0].filter(Boolean).length;
    const datLai = () => { if (canBoPhan) setTeam('all'); setBranch(null); setHrUnit(null); setMktPerson(null); setOrderStatus(DEFAULT_STATUS); if (has('loc')) setLocRules([]); };
    return (
      <>
        <div className="tg-loc" aria-label="Bộ lọc đang xem">
          {has('ky') && <KyChip />}
          {has('pos') && !desk && <PosChip />}
          {boPhan && <BoPhanChip />}
          {them && <Chip icon={ListFilter} label="Lọc thêm" value={soLoc ? `Lọc · ${soLoc}` : 'Lọc'} warn={soLoc > 0} wide>
            <div className="tg-loc-them">
              {has('van-phong') && <div><span>Văn phòng</span><VanPhongChip /></div>}
              {canTeam && has('team') && <div><span>Team</span><HrTeamPicker section={section} /></div>}
              {has('trang-thai') && <div><span>Trạng thái đơn</span><GlobalStatusFilter /></div>}
              {has('loc') && <div><span>Bao gồm, loại trừ</span><LocChip /></div>}
              {changed && <button type="button" className="link tap" onClick={datLai}>Đặt lại bộ lọc</button>}
            </div>
          </Chip>}
          <Khe ten="hanh-dong" className="tg-khe" />
        </div>
        <div className="tg-cua">
          {posRow && <PosVien posIds={posIds} onChange={setPosIds} wrap />}
          <span className="tg-cua-cuoi">
            {khongTheo.length > 0 && <span>Trang này không lọc theo {khongTheo.join(', ')}</span>}
            <Khe ten="cuoi" className="tg-khe" />
            <button type="button" className="tg-tai" onClick={reloadAllApis} disabled={busy} aria-busy={busy || undefined} title="Tải lại số trên trang">{busy ? 'Đang tải…' : `Cập nhật ${updatedText ?? ''}`}<RotateCcw size={12} aria-hidden="true" className={busy ? 'animate-spin' : ''} /></button>
          </span>
        </div>
      </>
    );
  }
  const bar = (
    <div className={`dang-xem ${posRow ? '' : 'mb-4'}`} aria-label="Bộ lọc đang xem">
      <span className="dang-xem-label">Đang xem</span>
      {has('ky') && <KyChip />}
      {has('pos') && !desk && <PosChip />}
      {canBoPhan && (has('bo-phan') && !deptLabel ? <BoPhanChip /> : dim('bo-phan') && <DimChip icon={Layers} f="bo-phan" value={deptLabel ?? (team === 'all' ? 'Tất cả bộ phận' : TEAM_LABELS[team])} />)}
      {has('van-phong') ? <VanPhongChip /> : dim('van-phong') && <DimChip icon={Building2} f="van-phong" value={branchName} />}
      {canTeam && (has('team') ? <HrTeamPicker section={section} /> : dim('team') && <DimChip icon={UsersRound} f="team" value={unit && !unit.branchOnly ? unit.name.split(' · ').pop() ?? unit.name : 'Mọi team'} />)}
      {has('trang-thai') ? <GlobalStatusFilter /> : dim('trang-thai') && <DimChip icon={ListFilter} f="trang-thai" value={statusShort} />}
      {has('loc') ? <LocChip /> : locRules.length > 0 && dim('loc') && <DimChip icon={Filter} f="loc" value={`${locRules.length} điều kiện lọc · chưa theo`} />}
      {changed && <button type="button" className="link tap text-[12.5px] font-semibold" onClick={() => { if (canBoPhan) setTeam('all'); setBranch(null); setHrUnit(null); setMktPerson(null); setOrderStatus(DEFAULT_STATUS); if (has('loc')) setLocRules([]); }}>Đặt lại</button>}
      <span className="dang-xem-end">
        {dimmed.length > 0 && (() => {
          const other = dimmed.filter((f) => !(deptLabel && f === 'bo-phan')).map((f) => BO_LOC_TEN[f]);
          const dept = deptLabel && dimmed.includes('bo-phan') ? `Trang ${deptLabel} đã lọc sẵn theo bộ phận.` : '';
          return <span className="hidden text-[11.5px] text-ink-3 md:inline">{[dept, other.length ? `Trang này không lọc theo ${other.join(', ')}.` : ''].filter(Boolean).join(' ')}</span>;
        })()}
        {updatedText && <span className="num whitespace-nowrap text-[12px] text-ink-3">Cập nhật {updatedText}</span>}
        <button type="button" className="btn sm" onClick={reloadAllApis} disabled={busy} aria-busy={busy || undefined} title="Tải lại số trên trang">
          <RotateCcw size={14} aria-hidden="true" className={busy ? 'animate-spin' : ''} /><span className="hidden sm:inline">{busy ? 'Đang tải…' : 'Tải lại'}</span>
        </button>
      </span>
    </div>
  );
  if (!posRow) return bar;
  return (
    <div className="mb-4">
      {bar}
      <div className="dang-xem-pos mt-2"><PosVien posIds={posIds} onChange={setPosIds} wrap /></div>
    </div>
  );
}
