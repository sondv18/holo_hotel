// SPDX-License-Identifier: GPL-3.0-or-later
// Báo cáo kỳ (công suất, ADR, RevPAR, doanh thu, thực thu theo hình thức), ca lễ tân & đối soát tiền mặt,
// nhật ký thao tác; xuất Excel.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import type { AuditDto, PayMethod, ReportDto, ShiftDto } from '@hotel/shared';
import { addDays } from '@hotel/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtDateTime, fmtNum, fmtVnd } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { isoDay, METHOD_LABELS } from '../lib/hotel.ts';
import { Button, Card, Field, Input, Loading, PageHeader, Tabs, cx } from '../components/ui.tsx';
import { reportsTabs, type ReportsTab as Tab } from '../lib/access.ts';

export default function Reports() {
  const can = useApp((s) => s.can);
  // Lễ tân (chỉ có shift.manage) vào thẳng tab Ca lễ tân; báo cáo kỳ cần report.view
  const tabs = reportsTabs(can);
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'shift');
  const label: Record<Tab, string> = { summary: t('Báo cáo kỳ'), shift: t('Ca lễ tân'), audit: t('Nhật ký thao tác') };
  return (
    <div>
      <PageHeader title={t('Báo cáo & ca')} />
      <div data-tour="reports-tabs">
      <Tabs
        value={tab}
        onChange={setTab}
        items={tabs.map((id) => ({ id, label: label[id] }))}
      />
      </div>
      {tab === 'summary' && tabs.includes('summary') && <Summary />}
      {tab === 'shift' && <Shifts />}
      {tab === 'audit' && <Audit />}
    </div>
  );
}

function Summary() {
  const today = isoDay(Date.now());
  const [from, setFrom] = useState(today.slice(0, 8) + '01');
  const [to, setTo] = useState(today);
  const q = useQuery({ queryKey: ['report', from, to], queryFn: () => api.get<ReportDto>(`/reports/summary?from=${from}&to=${to}`), enabled: !!from && !!to && from <= to });
  const r = q.data;
  const exportCsv = async () => {
    try {
      await download(`/reports/payments.csv?from=${from}&to=${to}`, `thu-chi-${from}-${to}.csv`);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const max = Math.max(1, ...(r?.byDay.map((d) => d.revenue) ?? [1]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <Field label={t('Từ ngày')}>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label={t('Đến ngày')}>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Button variant="outline" onClick={() => { setFrom(addDays(today, -6)); setTo(today); }}>
          {t('7 ngày qua')}
        </Button>
        <Button data-tour="reports-export" variant="outline" onClick={exportCsv}>
          <Download size={16} /> {t('Xuất Excel thu chi')}
        </Button>
      </div>
      {!r ? (
        <Loading />
      ) : (
        <>
          <div data-tour="reports-kpi" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t('Công suất phòng')} value={`${r.occupancy}%`} sub={t('{s}/{a} đêm phòng', { s: r.roomNightsSold, a: r.roomNightsAvailable })} />
            <Stat label={t('Giá phòng bình quân (ADR)')} value={fmtVnd(r.adr)} sub={`RevPAR ${fmtVnd(r.revpar)}`} />
            <Stat label={t('Doanh thu')} value={fmtVnd(r.revenue)} sub={t('Phòng {r} · Dịch vụ {s}', { r: fmtVnd(r.roomRevenue), s: fmtVnd(r.serviceRevenue) })} />
            <Stat label={t('Thực thu')} value={fmtVnd(r.collected - r.refunded)} sub={t('Hoàn {n}', { n: fmtVnd(r.refunded) })} />
            <Stat label={t('Lượt nghỉ giờ (trong ngày)')} value={fmtNum(r.dayUses)} />
            <Stat label={t('Giảm giá')} value={fmtVnd(r.discount)} />
            <Stat label={t('Phí hủy, điều chỉnh')} value={fmtVnd(r.otherRevenue)} />
            <Stat label={t('Hủy / không đến')} value={`${r.cancelled} / ${r.noShow}`} />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
            <Card title={t('Theo ngày')}>
              <div className="space-y-1 text-sm">
                {r.byDay.map((d) => (
                  <div key={d.day} className="flex items-center gap-2">
                    <span className="w-20 shrink-0 text-slate-500">{fmtDate(d.day).slice(0, 5)}</span>
                    <span className="w-14 shrink-0 text-right tabular-nums">{d.occupancy}%</span>
                    <div className="h-4 flex-1 rounded bg-slate-100">
                      <div className="h-4 rounded bg-brand-500" style={{ width: `${Math.round((d.revenue / max) * 100)}%` }} />
                    </div>
                    <span className="w-28 shrink-0 text-right tabular-nums">{fmtVnd(d.revenue)}</span>
                  </div>
                ))}
              </div>
            </Card>
            <div className="space-y-4">
              <Card title={t('Thực thu theo hình thức')}>
                {Object.entries(r.byMethod).map(([m, v]) => (
                  <div key={m} className="flex justify-between text-sm">
                    <span>{t(METHOD_LABELS[m as PayMethod] ?? m)}</span>
                    <span className="tabular-nums">{fmtVnd(v)}</span>
                  </div>
                ))}
              </Card>
              <Card title={t('Theo loại phòng')}>
                {r.byType.map((x) => (
                  <div key={x.typeName} className="flex justify-between text-sm">
                    <span>
                      {x.typeName} · {t('{n} đêm', { n: x.nights })}
                    </span>
                    <span className="tabular-nums">{fmtVnd(x.revenue)}</span>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

function Shifts() {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const cur = useQuery({ queryKey: ['shift'], queryFn: () => api.get<{ shift: ShiftDto | null }>('/shifts/current') });
  const list = useQuery({ queryKey: ['shifts'], queryFn: () => api.get<ShiftDto[]>('/shifts') });
  const [opening, setOpening] = useState(0);
  const [counted, setCounted] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (path: string, body: unknown, ok: string) => {
    setBusy(true);
    try {
      await api.post(path, body);
      await qc.invalidateQueries({ queryKey: ['shift'] });
      await qc.invalidateQueries({ queryKey: ['shifts'] });
      toast(ok);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const s = cur.data?.shift;
  return (
    <div className="space-y-4">
      {can('shift.manage') && (
        <Card title={s ? t('Ca đang mở từ {at}', { at: fmtDateTime(s.openedAt) }) : t('Chưa mở ca')}>
          {!s ? (
            <div className="flex flex-wrap items-end gap-2">
              <Field label={t('Tiền mặt đầu ca')}>
                <Input type="number" min={0} value={opening || ''} onChange={(e) => setOpening(Math.max(0, Math.round(Number(e.target.value))))} />
              </Field>
              <Button loading={busy} onClick={() => void run('/shifts/open', { openingCash: opening }, t('Đã mở ca'))}>
                {t('Mở ca')}
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1 text-sm">
                <Row label={t('Tiền mặt đầu ca')} value={s.openingCash} />
                <Row label={t('Thu tiền mặt')} value={s.cashIn} />
                <Row label={t('Hoàn tiền mặt')} value={-s.cashOut} />
                <Row label={t('Tiền mặt theo sổ')} value={s.expectedCash} bold />
                {Object.entries(s.byMethod).map(([m, v]) => (
                  <Row key={m} label={`${t('Ròng')} ${t(METHOD_LABELS[m as PayMethod] ?? m)}`} value={v} />
                ))}
              </div>
              <div className="space-y-2">
                <Field label={t('Tiền mặt đếm thực tế')}>
                  <Input type="number" min={0} value={counted || ''} onChange={(e) => setCounted(Math.max(0, Math.round(Number(e.target.value))))} />
                </Field>
                {counted > 0 && counted !== s.expectedCash && <div className="text-sm font-semibold text-red-600">{t('Chênh lệch {n}', { n: fmtVnd(counted - s.expectedCash) })}</div>}
                <Field label={t('Ghi chú / lý do chênh lệch')}>
                  <Input value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <Button loading={busy} onClick={() => void run('/shifts/close', { countedCash: counted, note }, t('Đã đóng ca'))}>
                  {t('Đóng ca & đối soát')}
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
      <Card title={t('Các ca gần đây')}>
        {!list.data ? (
          <Loading />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1">{t('Nhân viên')}</th>
                  <th>{t('Mở')}</th>
                  <th>{t('Đóng')}</th>
                  <th className="text-right">{t('Theo sổ')}</th>
                  <th className="text-right">{t('Đếm được')}</th>
                  <th className="text-right">{t('Chênh lệch')}</th>
                  <th className="pl-3">{t('Ghi chú')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {list.data.map((x) => (
                  <tr key={x.id}>
                    <td className="py-1.5">{x.userName}</td>
                    <td>{fmtDateTime(x.openedAt)}</td>
                    <td>{x.closedAt ? fmtDateTime(x.closedAt) : t('Đang mở')}</td>
                    <td className="text-right">{fmtVnd(x.expectedCash)}</td>
                    <td className="text-right">{x.countedCash == null ? '' : fmtVnd(x.countedCash)}</td>
                    <td className={cx('text-right', x.diff ? 'font-semibold text-red-600' : '')}>{x.diff == null ? '' : fmtVnd(x.diff)}</td>
                    <td className="pl-3">{x.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={cx('flex justify-between', bold && 'font-semibold')}>
      <span>{label}</span>
      <span>{fmtVnd(value)}</span>
    </div>
  );
}

function Audit() {
  const q = useQuery({ queryKey: ['audit'], queryFn: () => api.get<AuditDto[]>('/audit?limit=300') });
  if (!q.data) return <Loading />;
  return (
    <Card>
      <div className="space-y-1 text-xs">
        {q.data.map((a) => (
          <div key={a.id} className="flex flex-wrap gap-2 border-b border-slate-50 py-1">
            <span className="w-32 shrink-0 text-slate-400">{fmtDateTime(a.createdAt)}</span>
            <span className="w-32 shrink-0 font-semibold">{a.userName}</span>
            <span className="w-40 shrink-0">{a.action}</span>
            <span className="min-w-0 flex-1 truncate text-slate-500">{a.meta ? JSON.stringify(a.meta) : ''}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
