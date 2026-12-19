// SPDX-License-Identifier: GPL-3.0-or-later
// Sơ đồ phòng theo tầng/khu: trạng thái suy ra (trống sạch, sắp đến, đang ở, trả hôm nay, quá giờ, chờ
// dọn, bảo trì), nhận khách vãng lai, đặt phòng, vào lượt ở, xác nhận dọn xong.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, Plus } from 'lucide-react';
import { RATE_LABELS, type MapRoomDto, type RoomMapDto, type RoomStatus } from '@hotel/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime, fmtVnd } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { ROOM_STATUS } from '../lib/hotel.ts';
import { Button, Empty, Loading, Modal, PageHeader, Tabs, cx } from '../components/ui.tsx';
import { BookingForm, type BookingPreset } from '../components/BookingForm.tsx';

export default function RoomMap() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const can = useApp((s) => s.can);
  const q = useQuery({ queryKey: ['map'], queryFn: () => api.get<RoomMapDto>('/map'), refetchInterval: 30_000 });
  const [area, setArea] = useState('all');
  const [filter, setFilter] = useState<RoomStatus | ''>('');
  const [picked, setPicked] = useState<MapRoomDto | null>(null);
  const [form, setForm] = useState<{ walkin: boolean; preset: BookingPreset } | null>(null);

  const clean = useMutation({
    mutationFn: (id: string) => api.post(`/rooms/${id}/housekeeping`, { status: 'clean' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['map'] });
      setPicked(null);
      toast(t('Đã xác nhận phòng sạch'));
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });

  const click = (r: MapRoomDto) => {
    if (r.stay) return nav(`/bookings/${r.stay.bookingId}`);
    setPicked(r);
  };

  const d = q.data;
  return (
    <div className="space-y-5">
      <PageHeader
        title={t('Sơ đồ phòng')}
        subtitle={d && <span data-tour="map-legend" className="block"><Legend counts={d.counts} value={filter} onChange={setFilter} /></span>}
        actions={
          can('booking.create') && (
            <>
              <Button data-tour="map-new-booking" variant="outline" onClick={() => setForm({ walkin: false, preset: {} })}>
                <Plus size={16} /> {t('Đặt phòng')}
              </Button>
              <Button data-tour="map-walkin" onClick={() => setForm({ walkin: true, preset: {} })}>
                <LogIn size={16} /> {t('Khách vãng lai')}
              </Button>
            </>
          )
        }
      />
      {!d ? (
        <Loading />
      ) : d.areas.length === 0 ? (
        <Empty title={t('Chưa có phòng')}>{t('Vào Phòng & giá để khai báo tầng, loại phòng và phòng, hoặc tạo dữ liệu mẫu ở Cài đặt.')}</Empty>
      ) : (
        <>
          {d.areas.length > 1 && (
            <Tabs
              value={d.areas.some((a) => a.id === area) ? area : 'all'}
              onChange={setArea}
              items={[{ id: 'all', label: t('Tất cả') }, ...d.areas.map((a) => ({ id: a.id, label: a.name }))]}
            />
          )}
          <div data-tour="map-rooms" className="space-y-5">
          {d.areas
            .filter((a) => area === 'all' || a.id === area)
            .map((a) => {
              const rooms = a.rooms.filter((r) => !filter || r.status === filter);
              if (!rooms.length) return null;
              return (
                <div key={a.id}>
                  <h3 className="mb-2 font-semibold text-slate-700">{a.name}</h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                    {rooms.map((r) => (
                      <RoomCard key={r.id} r={r} onClick={() => click(r)} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      {picked && (
        <Modal open onClose={() => setPicked(null)} title={t('Phòng {name}', { name: picked.name })}>
          <div className="space-y-3 text-sm">
            <div>
              {picked.typeName} · {t('{n} khách tiêu chuẩn', { n: picked.capacity })} · <b>{t(ROOM_STATUS[picked.status].label)}</b>
            </div>
            {picked.maintenance && <div className="rounded bg-slate-100 p-2">{t('Bảo trì')}: {picked.maintenanceNote}</div>}
            {picked.arrival && (
              <button className="w-full rounded-lg border border-sky-200 bg-sky-50 p-3 text-left hover:bg-sky-100" onClick={() => nav(`/bookings/${picked.arrival!.bookingId}`)}>
                <div className="font-semibold">
                  {t('Sắp đến')}: {picked.arrival.guestName}
                </div>
                <div className="text-slate-500">
                  {picked.arrival.code} · {fmtDateTime(picked.arrival.checkInPlan)}
                </div>
              </button>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {picked.status === 'dirty' && can('housekeeping.update') && (
                <Button onClick={() => clean.mutate(picked.id)} loading={clean.isPending}>
                  {t('Đã dọn xong')}
                </Button>
              )}
              {(picked.status === 'free' || picked.status === 'arriving') && can('booking.create') && can('stay.checkin') && (
                <Button
                  onClick={() => {
                    setForm({ walkin: true, preset: { roomId: picked.id, typeId: picked.typeId } });
                    setPicked(null);
                  }}
                >
                  <LogIn size={16} /> {t('Nhận khách vãng lai')}
                </Button>
              )}
              {!picked.maintenance && can('booking.create') && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setForm({ walkin: false, preset: { roomId: picked.id, typeId: picked.typeId } });
                    setPicked(null);
                  }}
                >
                  <Plus size={16} /> {t('Đặt phòng này')}
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
      {form && <BookingForm walkin={form.walkin} preset={form.preset} onClose={() => setForm(null)} />}
    </div>
  );
}

function RoomCard({ r, onClick }: { r: MapRoomDto; onClick: () => void }) {
  const s = ROOM_STATUS[r.status];
  return (
    <button onClick={onClick} className={cx('flex min-h-28 flex-col rounded-xl border-2 p-3 text-left transition-colors', s.box)}>
      <div className="flex items-center justify-between">
        <span className="text-lg font-bold text-slate-800">{r.name}</span>
        <span className={cx('h-2.5 w-2.5 rounded-full', s.dot)} />
      </div>
      <span className="text-xs text-slate-500">
        {r.typeName} · {t(s.label)}
      </span>
      {r.stay ? (
        <div className="mt-auto pt-2 text-sm">
          <div className="truncate font-semibold">{r.stay.guestName}</div>
          <div className="text-xs text-slate-500">
            {t(RATE_LABELS[r.stay.rateType])} · {t('trả')} {fmtDateTime(r.stay.checkOutPlan)}
          </div>
          {r.stay.balance > 0 && <div className="text-xs font-semibold text-amber-700 tabular-nums">{t('Còn thu')} {fmtVnd(r.stay.balance)}</div>}
        </div>
      ) : r.arrival ? (
        <div className="mt-auto pt-2 text-xs text-slate-600">
          <div className="truncate font-semibold">{r.arrival.guestName}</div>
          <div>{fmtDateTime(r.arrival.checkInPlan)}</div>
        </div>
      ) : r.maintenance ? (
        <div className="mt-auto truncate pt-2 text-xs text-slate-500">{r.maintenanceNote}</div>
      ) : null}
    </button>
  );
}

function Legend({ counts, value, onChange }: { counts: Record<RoomStatus, number>; value: RoomStatus | ''; onChange: (v: RoomStatus | '') => void }) {
  return (
    <span className="flex flex-wrap gap-2 text-xs">
      {(Object.keys(ROOM_STATUS) as RoomStatus[]).map((k) => (
        <button
          key={k}
          onClick={() => onChange(value === k ? '' : k)}
          className={cx('flex items-center gap-1 rounded-full border px-2 py-0.5', value === k ? 'border-brand-500 bg-brand-50' : 'border-transparent hover:border-slate-300')}
        >
          <span className={cx('h-2.5 w-2.5 rounded-full', ROOM_STATUS[k].dot)} /> {t(ROOM_STATUS[k].label)} <b>{counts[k]}</b>
        </button>
      ))}
    </span>
  );
}
