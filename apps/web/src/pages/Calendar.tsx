// SPDX-License-Identifier: GPL-3.0-or-later
// Lịch đặt phòng trực quan: hàng = phòng, cột = ngày; thanh màu theo trạng thái. Bấm ô trống để đặt phòng,
// bấm thanh để mở đặt phòng. Đặt phòng chưa xếp phòng hiện riêng ở đầu.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, BOOKING_STATUS_LABELS, dayTimeToMs, type BookingStatus, type CalendarDto } from '@hotel/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { BAR_COLOR, isoDay } from '../lib/hotel.ts';
import { zone } from '../lib/zone.ts';
import { Button, Card, Loading, PageHeader, Select, cx } from '../components/ui.tsx';
import { BookingForm, type BookingPreset } from '../components/BookingForm.tsx';

export default function Calendar() {
  const nav = useNavigate();
  const can = useApp((s) => s.can);
  const [from, setFrom] = useState(() => addDays(isoDay(Date.now()), -1));
  const [days, setDays] = useState(14);
  const q = useQuery({ queryKey: ['calendar', from, days], queryFn: () => api.get<CalendarDto>(`/calendar?from=${from}&days=${days}`), refetchInterval: 60_000 });
  const [preset, setPreset] = useState<BookingPreset | null>(null);
  const d = q.data;
  const span = d ? d.to - d.from : 1;
  const pos = (ms: number) => Math.min(100, Math.max(0, ((ms - (d?.from ?? 0)) / span) * 100));
  const nowPct = d && Date.now() > d.from && Date.now() < d.to ? pos(Date.now()) : null;
  const today = isoDay(Date.now());
  const byRoom = useMemo(() => {
    const m = new Map<string, CalendarDto['bookings']>();
    for (const b of d?.bookings ?? []) if (b.roomId) m.set(b.roomId, [...(m.get(b.roomId) ?? []), b]);
    return m;
  }, [d]);
  const unassigned = (d?.bookings ?? []).filter((b) => !b.roomId);
  let lastArea = '';

  const cellClick = (roomId: string, typeId: string, day: string) => {
    if (!can('booking.create')) return;
    // giờ của cơ sở, không phải giờ của máy đang mở
    setPreset({ roomId, typeId, start: dayTimeToMs(day, '14:00', zone()), end: dayTimeToMs(addDays(day, 1), '12:00', zone()) });
  };

  const Bar = ({ b }: { b: CalendarDto['bookings'][number] }) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        nav(`/bookings/${b.id}`);
      }}
      title={`${b.code} · ${b.guestName} · ${t(BOOKING_STATUS_LABELS[b.status])}`}
      className={cx('absolute top-1 bottom-1 overflow-hidden rounded px-1.5 text-left text-xs font-semibold whitespace-nowrap shadow-sm', BAR_COLOR[b.status], b.holdExpired && 'opacity-40')}
      style={{ left: `${pos(b.start)}%`, width: `${Math.max(1.5, pos(b.end) - pos(b.start))}%` }}
    >
      {b.guestName}
    </button>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Lịch đặt phòng')}
        subtitle={
          <span className="flex flex-wrap gap-3 text-xs">
            {(['hold', 'confirmed', 'checked_in', 'checked_out'] as BookingStatus[]).map((s) => (
              <span key={s} className="flex items-center gap-1">
                <span className={cx('h-3 w-5 rounded', BAR_COLOR[s])} /> {t(BOOKING_STATUS_LABELS[s])}
              </span>
            ))}
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setFrom(addDays(from, -7))} aria-label={t('Lùi 7 ngày')}>
              <ChevronLeft size={16} />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFrom(addDays(today, -1))}>
              {t('Hôm nay')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFrom(addDays(from, 7))} aria-label={t('Tới 7 ngày')}>
              <ChevronRight size={16} />
            </Button>
            <Select data-tour="cal-range" className="h-8 w-32" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={7}>{t('7 ngày')}</option>
              <option value={14}>{t('14 ngày')}</option>
              <option value={31}>{t('31 ngày')}</option>
            </Select>
          </>
        }
      />
      {!d ? (
        <Loading />
      ) : (
        <>
          {unassigned.length > 0 && (
            <Card title={t('Chưa xếp phòng ({n})', { n: unassigned.length })}>
              <div className="relative h-auto space-y-1">
                {unassigned.map((b) => (
                  <div key={b.id} className="relative h-7 rounded bg-slate-50">
                    <Bar b={b} />
                  </div>
                ))}
              </div>
            </Card>
          )}
          <div data-tour="cal-grid" className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div style={{ minWidth: Math.max(720, days * 70 + 140) }}>
              <div className="sticky top-0 z-10 flex border-b border-slate-200 bg-slate-50 text-xs">
                <div className="w-32 shrink-0 px-2 py-2 font-semibold">{t('Phòng')}</div>
                <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}>
                  {d.days.map((day) => {
                    const wd = new Date(day + 'T00:00:00').getDay();
                    return (
                      <div key={day} className={cx('border-l border-slate-200 px-1 py-2 text-center', day === today && 'bg-brand-100 font-semibold', (wd === 0 || wd === 6) && day !== today && 'bg-slate-100')}>
                        {fmtDate(day).slice(0, 5)}
                      </div>
                    );
                  })}
                </div>
              </div>
              {d.rooms.map((r) => {
                const header = r.areaName !== lastArea;
                lastArea = r.areaName;
                return (
                  <div key={r.id}>
                    {header && <div className="border-b border-slate-100 bg-slate-50/60 px-2 py-1 text-xs font-semibold text-slate-500">{r.areaName}</div>}
                    <div className="flex border-b border-slate-100">
                      <div className="w-32 shrink-0 px-2 py-1.5 text-sm">
                        <div className="font-semibold">{r.name}</div>
                        <div className="truncate text-[11px] text-slate-400">
                          {r.typeName}
                          {r.maintenance && ` · ${t('Bảo trì')}`}
                        </div>
                      </div>
                      <div className="relative flex-1">
                        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}>
                          {d.days.map((day) => (
                            <div key={day} onClick={() => cellClick(r.id, r.typeId, day)} className={cx('border-l border-slate-100 hover:bg-brand-50', can('booking.create') && 'cursor-pointer', r.maintenance && 'bg-slate-100')} />
                          ))}
                        </div>
                        {nowPct !== null && <div className="pointer-events-none absolute top-0 bottom-0 z-[1] w-px bg-red-500" style={{ left: `${nowPct}%` }} />}
                        {(byRoom.get(r.id) ?? []).map((b) => (
                          <Bar key={b.id} b={b} />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
      {preset && <BookingForm walkin={false} preset={preset} onClose={() => setPreset(null)} />}
    </div>
  );
}
