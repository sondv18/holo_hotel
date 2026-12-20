// SPDX-License-Identifier: GPL-3.0-or-later
// Form đặt phòng (giữ chỗ / xác nhận, cọc) và nhận khách vãng lai. Chọn loại phòng & phòng theo phòng
// trống thực tế (máy chủ vẫn kiểm chống trùng), tạm tính tiền phòng theo bảng giá và chính sách hiện hành.
import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { priceStay, RATE_LABELS, RATE_TYPES, type AvailabilityDto, type BookingDto, type PayMethod, type Policy, type RateType, type RoomTypeDto } from '@hotel/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { newKey } from '../lib/live.ts';
import { toast, useApp } from '../lib/store.ts';
import { dayAt, fromLocalInput, METHOD_LABELS, SOURCE_LABELS, toLocalInput } from '../lib/hotel.ts';
import { Button, Field, Input, Modal, Select, Textarea } from './ui.tsx';
import { LocalDateTimeInput } from './TimeInput.tsx';
import { emptyGuest, GuestFields, type GuestForm } from './GuestFields.tsx';

export interface BookingPreset {
  roomId?: string;
  typeId?: string;
  start?: number;
  end?: number;
}

const DEFAULT_END: Record<RateType, (s: number) => number> = {
  hour: (s) => s + 2 * 3_600_000,
  overnight: () => dayAt(1, '12:00'),
  day: () => dayAt(1, '12:00'),
};

export function BookingForm({ walkin, preset, onClose }: { walkin: boolean; preset: BookingPreset; onClose: () => void }) {
  const nav = useNavigate();
  const can = useApp((s) => s.can);
  const types = useQuery({ queryKey: ['room-types'], queryFn: () => api.get<RoomTypeDto[]>('/room-types') });
  const policy = useQuery({ queryKey: ['policy'], queryFn: () => api.get<Policy>('/policy') });
  const [key] = useState(newKey);
  const [rateType, setRateType] = useState<RateType>(walkin ? 'hour' : 'day');
  const [start, setStart] = useState(preset.start ?? (walkin ? Date.now() : dayAt(0, '14:00')));
  const [end, setEnd] = useState(preset.end ?? DEFAULT_END[walkin ? 'hour' : 'day'](Date.now()));
  const [typeId, setTypeId] = useState(preset.typeId ?? '');
  const [roomId, setRoomId] = useState(preset.roomId ?? '');
  const [f, setF] = useState({ guestName: '', guestPhone: '', adults: 2, children: 0, source: 'phone', note: '', hold: false, depositAmount: 0, depositMethod: 'cash' as PayMethod });
  const [guest, setGuest] = useState<GuestForm>(emptyGuest(true));
  const [busy, setBusy] = useState(false);

  // Khách vãng lai: giờ nhận = lúc mở form, giữ cố định để truy vấn phòng trống không chạy lại mỗi lần vẽ
  const [openedAt] = useState(Date.now);
  const s = walkin ? openedAt : start;
  const avail = useQuery({
    queryKey: ['availability', s, end],
    queryFn: () => api.get<AvailabilityDto>(`/availability?start=${s}&end=${end}`),
    enabled: end > s,
  });
  const typeList = (types.data ?? []).filter((x) => x.active);
  const effType = typeId || preset.typeId || typeList[0]?.id || '';
  const at = avail.data?.types.find((x) => x.typeId === effType);
  const type = typeList.find((x) => x.id === effType);
  const typeCap = type?.capacity;
  useEffect(() => {
    if (typeCap) setF((prev) => ({ ...prev, adults: Math.min(2, typeCap) }));
  }, [typeCap]);

  const estimate = useMemo(() => {
    if (!type || !policy.data || end <= s) return null;
    const rate = { typeId: type.id, typeName: type.name, capacity: type.capacity, hourFirst: type.hourFirst, hourNext: type.hourNext, overnight: type.overnight, daily: type.daily, extraGuestFee: type.extraGuestFee };
    return priceStay(rateType, rate, policy.data, s, end, f.adults);
  }, [type, policy.data, rateType, s, end, f.adults]);

  const changeRate = (r: RateType) => {
    setRateType(r);
    setEnd(DEFAULT_END[r](s));
  };

  const submit = async () => {
    if (!effType) return toast(t('Chọn loại phòng'), 'error');
    if (walkin && !roomId) return toast(t('Chọn phòng'), 'error');
    setBusy(true);
    const name = walkin ? guest.fullName : f.guestName;
    const body = {
      clientKey: key,
      roomTypeId: effType,
      roomId: roomId || null,
      rateType,
      checkOutPlan: end,
      adults: f.adults,
      children: f.children,
      guestName: name,
      guestPhone: walkin ? guest.phone : f.guestPhone,
      note: f.note,
      deposit: f.depositAmount > 0 ? { method: f.depositMethod, amount: f.depositAmount } : null,
    };
    try {
      const b = walkin
        ? await api.post<BookingDto>('/walkin', { ...body, guests: [guest] })
        : await api.post<BookingDto>('/bookings', { ...body, checkInPlan: start, source: f.source, hold: f.hold });
      toast(walkin ? t('Đã nhận phòng {room}', { room: b.roomName }) : t('Đã tạo đặt phòng {code}', { code: b.code }));
      onClose();
      nav(`/bookings/${b.id}`);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={walkin ? t('Nhận khách vãng lai') : t('Đặt phòng mới')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button onClick={submit} loading={busy} disabled={end <= s}>
            {walkin ? t('Nhận phòng') : f.hold && !f.depositAmount ? t('Giữ chỗ') : t('Xác nhận đặt phòng')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('Cách tính giá')}>
              <Select value={rateType} onChange={(e) => changeRate(e.target.value as RateType)}>
                {RATE_TYPES.map((r) => (
                  <option key={r} value={r}>
                    {t(RATE_LABELS[r])}
                  </option>
                ))}
              </Select>
            </Field>
            {!walkin && (
              <Field label={t('Nhận phòng')}>
                <LocalDateTimeInput value={toLocalInput(start)} onChange={(v) => setStart(fromLocalInput(v))} />
              </Field>
            )}
            <Field label={t('Trả phòng dự kiến')}>
              <LocalDateTimeInput value={toLocalInput(end)} onChange={(v) => setEnd(fromLocalInput(v))} />
            </Field>
          </div>
          {end <= s && <div className="text-sm text-red-600">{t('Giờ trả phải sau giờ nhận')}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Loại phòng')}>
              <Select
                value={effType}
                onChange={(e) => {
                  setTypeId(e.target.value);
                  setRoomId('');
                }}
              >
                {typeList.map((x) => {
                  const a = avail.data?.types.find((y) => y.typeId === x.id);
                  return (
                    <option key={x.id} value={x.id}>
                      {x.name} {a ? `· ${t('còn {n}/{m}', { n: a.free, m: a.total })}` : ''}
                    </option>
                  );
                })}
              </Select>
            </Field>
            <Field label={t('Phòng')} hint={walkin ? undefined : t('Để trống: xếp phòng khi nhận khách.')}>
              <Select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                <option value="">{walkin ? t('Chọn phòng') : t('Chưa xếp phòng')}</option>
                {(at?.freeRooms ?? []).map((r) => (
                  <option key={r.id} value={r.id} disabled={walkin && (r.maintenance || r.housekeeping !== 'clean')}>
                    {r.name}
                    {r.maintenance ? ` (${t('Bảo trì')})` : r.housekeeping !== 'clean' ? ` (${t('Chờ dọn')})` : ''}
                  </option>
                ))}
                {preset.roomId && roomId === preset.roomId && !at?.freeRooms.some((r) => r.id === roomId) && <option value={roomId}>{t('Phòng đã chọn (đang bận)')}</option>}
              </Select>
            </Field>
            <Field label={t('Người lớn')}>
              <Input type="number" min={1} value={f.adults} onChange={(e) => setF({ ...f, adults: Math.max(1, Number(e.target.value)) })} />
            </Field>
            <Field label={t('Trẻ em')}>
              <Input type="number" min={0} value={f.children} onChange={(e) => setF({ ...f, children: Math.max(0, Number(e.target.value)) })} />
            </Field>
          </div>
          {estimate && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="mb-1 font-semibold">{t('Tạm tính tiền phòng')}</div>
              {estimate.lines.map((l, k) => (
                <div key={k} className="flex justify-between">
                  <span>
                    {t(l.label, l.params)} {l.qty > 1 && `× ${l.qty}`}
                  </span>
                  <span className="tabular-nums">{fmtVnd(l.amount)}</span>
                </div>
              ))}
              <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 font-semibold">
                <span>{t('Tổng')}</span>
                <span className="tabular-nums">{fmtVnd(estimate.total)}</span>
              </div>
            </div>
          )}
        </div>
        <div className="space-y-3">
          {walkin ? (
            <GuestFields value={guest} onChange={setGuest} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Tên khách đặt')}>
                <Input value={f.guestName} onChange={(e) => setF({ ...f, guestName: e.target.value })} autoFocus />
              </Field>
              <Field label={t('Số điện thoại')}>
                <Input value={f.guestPhone} onChange={(e) => setF({ ...f, guestPhone: e.target.value })} />
              </Field>
              <Field label={t('Nguồn đặt')}>
                <Select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
                  {['phone', 'online', 'ota', 'walkin', 'other'].map((x) => (
                    <option key={x} value={x}>
                      {t(SOURCE_LABELS[x]!)}
                    </option>
                  ))}
                </Select>
              </Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" checked={f.hold} onChange={(e) => setF({ ...f, hold: e.target.checked })} /> {t('Chỉ giữ chỗ (chưa cọc, có hạn)')}
              </label>
            </div>
          )}
          {can('payment.collect') && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={walkin ? t('Thu trước') : t('Tiền cọc')}>
                <Input type="number" min={0} step={10000} value={f.depositAmount || ''} onChange={(e) => setF({ ...f, depositAmount: Math.max(0, Math.round(Number(e.target.value))) })} />
              </Field>
              <Field label={t('Hình thức')}>
                <Select value={f.depositMethod} onChange={(e) => setF({ ...f, depositMethod: e.target.value as PayMethod })}>
                  {(Object.keys(METHOD_LABELS) as PayMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {t(METHOD_LABELS[m])}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          <Field label={t('Ghi chú')}>
            <Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
