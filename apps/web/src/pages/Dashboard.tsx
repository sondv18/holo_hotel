// SPDX-License-Identifier: GPL-3.0-or-later
// Tổng quan hôm nay: công suất, khách đang ở, khách đến / đi, phòng chờ dọn, doanh thu, công nợ.
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ROLE_LABELS, type BookingListItemDto, type DashboardDto, type ShopDto } from '@hotel/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime, fmtNum, fmtVnd } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { Card, Empty, Loading, PageHeader } from '../components/ui.tsx';
import { OnboardingChecklist } from '../onboarding/index.ts';

export default function Dashboard() {
  const me = useApp((s) => s.me)!;
  const can = useApp((s) => s.can);
  const shop = useQuery({ queryKey: ['shop'], queryFn: () => api.get<ShopDto>('/shop') });
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<DashboardDto>('/dashboard'), refetchInterval: 30_000 });
  const d = q.data;
  return (
    <div className="space-y-4">
      <PageHeader title={shop.data?.name ?? 'HOLO Hotel'} subtitle={`${me.fullName} · ${t(ROLE_LABELS[me.role])}`} />
      <OnboardingChecklist />
      {!d ? (
        <Loading />
      ) : (
        <>
          <div data-tour="dash-stats" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t('Công suất hiện tại')} value={`${d.occupancyNow}%`} sub={t('{n}/{m} phòng có khách', { n: d.inHouse, m: d.roomsTotal })} tone="text-brand-700" />
            <Stat label={t('Khách đến hôm nay')} value={fmtNum(d.arrivals)} sub={d.holdsExpiring ? t('{n} giữ chỗ sắp hết hạn', { n: d.holdsExpiring }) : undefined} />
            <Stat label={t('Khách đi hôm nay')} value={fmtNum(d.departures)} sub={d.overdue ? t('{n} phòng quá giờ trả', { n: d.overdue }) : undefined} tone={d.overdue ? 'text-red-600' : undefined} />
            <Stat label={t('Phòng trống sạch')} value={fmtNum(d.free)} sub={t('{d} chờ dọn · {m} bảo trì', { d: d.dirty, m: d.maintenance })} tone="text-emerald-600" />
            {can('report.view') && (
              <>
                <Stat label={t('Doanh thu hôm nay')} value={fmtVnd(d.revenueToday)} sub={t('theo hóa đơn chốt')} />
                <Stat label={t('Thực thu hôm nay')} value={fmtVnd(d.collectedToday)} sub={t('cọc + thu − hoàn')} />
                <Stat label={t('Công nợ khách')} value={fmtVnd(d.debtTotal)} tone={d.debtTotal ? 'text-amber-700' : undefined} />
              </>
            )}
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <ListCard title={t('Khách sắp đến')} list={d.arrivalsList} time={(b) => b.checkInPlan} />
            <ListCard title={t('Khách trả phòng hôm nay')} list={d.departuresList} time={(b) => b.checkOutPlan} />
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-sm text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone ?? 'text-slate-900'}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

function ListCard({ title, list, time }: { title: string; list: BookingListItemDto[]; time: (b: BookingListItemDto) => number }) {
  return (
    <Card title={title}>
      {list.length === 0 ? (
        <Empty title={t('Không có')} />
      ) : (
        <div className="divide-y divide-slate-100 text-sm">
          {list.map((b) => (
            <Link key={b.id} to={`/bookings/${b.id}`} className="flex items-center justify-between gap-2 py-2 hover:bg-slate-50">
              <div>
                <div className="font-semibold">
                  {b.roomName || t('Chưa xếp')} · {b.guestName}
                </div>
                <div className="text-xs text-slate-500">
                  {b.code} · {fmtDateTime(time(b))}
                </div>
              </div>
              {b.balance > 0 && <span className="text-xs font-semibold text-amber-700 tabular-nums">{fmtVnd(b.balance)}</span>}
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
