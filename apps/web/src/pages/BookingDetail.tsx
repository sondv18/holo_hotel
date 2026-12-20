// SPDX-License-Identifier: GPL-3.0-or-later
// Chi tiết một đặt phòng / lượt ở: nhận phòng, gia hạn, đổi phòng, thêm khách, dịch vụ phát sinh, thu cọc /
// thu tiền / hoàn tiền, giảm giá, giá thỏa thuận, trả phòng, hủy / không đến, điều chỉnh hóa đơn đã chốt.
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CalendarRange, LogIn, LogOut, Plus, Printer, Receipt, UserPlus, X } from 'lucide-react';
import {
  BOOKING_STATUS_LABELS,
  CHARGE_KIND_LABELS,
  RATE_LABELS,
  RATE_TYPES,
  type AuditDto,
  type AvailabilityDto,
  type BookingDto,
  type CatalogItemDto,
  type PayMethod,
  type RateType,
} from '@hotel/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime, fmtVnd } from '../lib/format.ts';
import { newKey } from '../lib/live.ts';
import { toast, useApp } from '../lib/store.ts';
import { fromLocalInput, METHOD_LABELS, SOURCE_LABELS, STATUS_COLOR, toLocalInput } from '../lib/hotel.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Select, Textarea, cx } from '../components/ui.tsx';
import { LocalDateTimeInput } from '../components/TimeInput.tsx';
import { emptyGuest, GuestFields, type GuestForm } from '../components/GuestFields.tsx';

type Dialog = 'checkin' | 'dates' | 'move' | 'charge' | 'pay' | 'refund' | 'checkout' | 'cancel' | 'noshow' | 'discount' | 'rate' | 'adjust' | 'guest' | null;

export default function BookingDetail() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const q = useQuery({ queryKey: ['booking', id], queryFn: () => api.get<BookingDto>(`/bookings/${id}`), refetchInterval: 60_000 });
  const [dlg, setDlg] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const b = q.data;
  if (!b) return <Loading />;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ['booking', id] });
      toast(ok);
      setDlg(null);
      return true;
    } catch (e) {
      toast(errMsg(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const P = (path: string, body: unknown, ok: string) => run(() => api.post(path, body), ok);

  const open = b.status === 'hold' || b.status === 'confirmed';
  const inHouse = b.status === 'checked_in';
  const bill = b.bill;
  const props = { b, busy, close: () => setDlg(null), P };

  return (
    <div className="space-y-4">
      <PageHeader
        back={
          <Link to="/bookings" className="text-brand-700 hover:underline">
            ← {t('Đặt phòng')}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-2">
            {b.roomName ? t('Phòng {name}', { name: b.roomName }) : t('Chưa xếp phòng')} · {b.guestName}
            <Badge color={STATUS_COLOR[b.status]}>{t(BOOKING_STATUS_LABELS[b.status])}</Badge>
            {b.holdExpired && <Badge color="red">{t('Hết hạn giữ chỗ')}</Badge>}
          </span>
        }
        subtitle={`${b.code} · ${b.roomTypeName} · ${t(RATE_LABELS[b.rateType])} · ${t(SOURCE_LABELS[b.source] ?? b.source)}`}
        actions={
          <div data-tour="bk-actions" className="flex flex-wrap gap-2 print:hidden">
            {b.status === 'hold' && can('booking.edit') && (
              <Button variant="outline" onClick={() => void P(`/bookings/${id}/confirm`, {}, t('Đã xác nhận'))} loading={busy}>
                {t('Xác nhận')}
              </Button>
            )}
            {open && can('stay.checkin') && (
              <Button onClick={() => setDlg('checkin')}>
                <LogIn size={16} /> {t('Nhận phòng')}
              </Button>
            )}
            {(open || inHouse) && can('booking.edit') && (
              <>
                <Button variant="outline" onClick={() => setDlg('dates')}>
                  <CalendarRange size={16} /> {inHouse ? t('Gia hạn / đổi giờ trả') : t('Đổi ngày')}
                </Button>
                <Button variant="outline" onClick={() => setDlg('move')}>
                  <ArrowRightLeft size={16} /> {t('Đổi phòng')}
                </Button>
              </>
            )}
            {inHouse && can('charge.add') && (
              <Button variant="outline" onClick={() => setDlg('charge')}>
                <Plus size={16} /> {t('Dịch vụ')}
              </Button>
            )}
            {b.status !== 'cancelled' && b.status !== 'no_show' && can('payment.collect') && (b.status !== 'checked_out' || bill.balance > 0) && (
              <Button variant="outline" onClick={() => setDlg('pay')}>
                <Receipt size={16} /> {b.status === 'checked_out' ? t('Thu nợ') : open ? t('Thu cọc') : t('Thu tiền')}
              </Button>
            )}
            {inHouse && can('stay.checkout') && (
              <Button onClick={() => setDlg('checkout')}>
                <LogOut size={16} /> {t('Trả phòng')}
              </Button>
            )}
            {open && can('booking.cancel') && (
              <>
                {Date.now() >= b.checkInPlan && (
                  <Button variant="outline" onClick={() => setDlg('noshow')}>
                    {t('Không đến')}
                  </Button>
                )}
                <Button variant="danger" onClick={() => setDlg('cancel')}>
                  <X size={16} /> {t('Hủy đặt phòng')}
                </Button>
              </>
            )}
            <Button variant="ghost" onClick={() => window.print()}>
              <Printer size={16} /> {t('In')}
            </Button>
          </div>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div data-tour="bk-stay">
          <Card title={t('Thời gian lưu trú')}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Info label={t('Nhận phòng dự kiến')}>{fmtDateTime(b.checkInPlan)}</Info>
              <Info label={t('Trả phòng dự kiến')}>{fmtDateTime(b.checkOutPlan)}</Info>
              <Info label={t('Nhận phòng thực tế')}>{fmtDateTime(b.checkInAt) || '—'}</Info>
              <Info label={t('Trả phòng thực tế')}>{fmtDateTime(b.checkOutAt) || '—'}</Info>
              <Info label={t('Số khách')}>
                {t('{a} người lớn, {c} trẻ em', { a: b.adults, c: b.children })}
              </Info>
              <Info label={t('Điện thoại')}>{b.guestPhone || '—'}</Info>
              {b.status === 'hold' && b.holdUntil && <Info label={t('Giữ chỗ đến')}>{fmtDateTime(b.holdUntil)}</Info>}
              {b.cancelReason && <Info label={t('Lý do hủy')}>{b.cancelReason}</Info>}
              {b.note && <Info label={t('Ghi chú')}>{b.note}</Info>}
              <Info label={t('Người tạo')}>
                {b.createdByName} · {fmtDateTime(b.createdAt)}
              </Info>
            </dl>
          </Card>
          </div>

          <div data-tour="bk-guests">
          <Card
            title={t('Khách lưu trú')}
            actions={
              (open || inHouse) &&
              can('booking.edit') && (
                <Button size="sm" variant="outline" onClick={() => setDlg('guest')}>
                  <UserPlus size={14} /> {t('Thêm khách')}
                </Button>
              )
            }
          >
            {b.guests.length === 0 ? (
              <div className="text-sm text-slate-500">{t('Chưa khai báo khách (khai khi nhận phòng).')}</div>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {b.guests.map((g) => (
                  <div key={g.id} className="py-2">
                    <div className="font-semibold">
                      {g.fullName} {g.primary && <Badge color="brand">{t('Khách chính')}</Badge>}
                    </div>
                    <div className="text-slate-500">
                      {[g.idNo && `${g.idType === 'passport' ? t('Hộ chiếu') : t('Giấy tờ')} ${g.idNo}`, g.dob, g.nationality, g.phone, g.address].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          </div>

          {b.roomHistory.length > 0 && (
            <Card title={t('Lịch sử phòng')}>
              <div className="space-y-1 text-sm">
                {b.roomHistory.map((h, k) => (
                  <div key={k} className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold">{h.roomName}</span>
                    <span className="text-slate-500">
                      {fmtDateTime(h.fromAt)} → {h.toAt ? fmtDateTime(h.toAt) : t('nay')} {h.reason && `· ${h.reason}`}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
          {can('audit.view') && <AuditCard id={b.id} />}
        </div>

        <div className="space-y-4">
          <div data-tour="bk-bill">
          <Card
            title={b.invoice ? t('Hóa đơn {code}', { code: b.invoice.code }) : inHouse ? t('Tạm tính đến hiện tại') : t('Tạm tính theo kế hoạch')}
            actions={
              <div className="flex gap-1 print:hidden">
                {(open || inHouse) && can('price.override') && (
                  <>
                    <Button size="xs" variant="outline" onClick={() => setDlg('rate')}>
                      {t('Giá thỏa thuận')}
                    </Button>
                    <Button size="xs" variant="outline" onClick={() => setDlg('discount')}>
                      {t('Giảm giá')}
                    </Button>
                  </>
                )}
                {(open || inHouse) && !can('price.override') && can('booking.edit') && (
                  <Button size="xs" variant="outline" onClick={() => setDlg('rate')}>
                    {t('Cách tính giá')}
                  </Button>
                )}
                {b.invoice && can('price.override') && (
                  <Button size="xs" variant="outline" onClick={() => setDlg('adjust')}>
                    {t('Điều chỉnh')}
                  </Button>
                )}
              </div>
            }
          >
            <div className="space-y-1 text-sm">
              {bill.roomLines.map((l, k) => (
                <Line key={k} label={`${t(l.label, l.params)}${l.qty > 1 ? ` × ${l.qty}` : ''}`} value={l.amount} />
              ))}
              <Line label={t('Dịch vụ phát sinh')} value={bill.serviceTotal} />
              {bill.discount > 0 && <Line label={`${t('Giảm giá')}${b.discountReason ? ` (${b.discountReason})` : ''}`} value={-bill.discount} />}
              {bill.adjustments !== 0 && <Line label={t('Điều chỉnh sau chốt')} value={bill.adjustments} />}
              <div className="border-t border-slate-200 pt-1">
                <Line label={t('Tổng cộng')} value={bill.total} bold />
                <Line label={t('Đã thu (cọc + thu − hoàn)')} value={bill.paid} />
                <Line label={bill.balance >= 0 ? t('Còn phải thu') : t('Khách trả thừa')} value={Math.abs(bill.balance)} bold tone={bill.balance > 0 ? 'text-amber-700' : bill.balance < 0 ? 'text-red-600' : 'text-emerald-700'} />
              </div>
              <div className="pt-1 text-xs text-slate-500">
                {t('Bảng giá')}: {t('giờ đầu')} {fmtVnd(b.rate.hourFirst)} · {t('giờ tiếp')} {fmtVnd(b.rate.hourNext)} · {t('qua đêm')} {fmtVnd(b.rate.overnight)} · {t('ngày')} {fmtVnd(b.rate.daily)}
              </div>
              {b.invoice?.adjustments.map((a) => (
                <div key={a.id} className="text-xs text-slate-500">
                  {fmtDateTime(a.createdAt)} · {a.userName}: {fmtVnd(a.amount)} — {a.reason}
                </div>
              ))}
            </div>
          </Card>
          </div>

          <div data-tour="bk-charges">
          <Card title={t('Dịch vụ phát sinh')}>
            {b.charges.length === 0 ? (
              <div className="text-sm text-slate-500">{t('Chưa có dịch vụ.')}</div>
            ) : (
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  {b.charges.map((c) => (
                    <tr key={c.id} className={cx(c.voided && 'text-slate-400 line-through')}>
                      <td className="py-1.5">
                        <div>
                          {c.name} <span className="text-xs text-slate-400">{t(CHARGE_KIND_LABELS[c.kind])}</span>
                        </div>
                        <div className="text-xs text-slate-400 no-underline">
                          {fmtDateTime(c.createdAt)} · {c.userName}
                          {c.voided && ` · ${t('Đã hủy')}: ${c.voidReason}`}
                        </div>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {c.qty} × {fmtVnd(c.unitPrice)}
                      </td>
                      <td className="w-28 py-1.5 text-right font-semibold tabular-nums">{fmtVnd(c.amount)}</td>
                      <td className="w-10 text-right print:hidden">
                        {!c.voided && inHouse && can('charge.void') && <VoidButton chargeId={c.id} P={P} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          </div>

          <div data-tour="bk-payments">
          <Card
            title={t('Thu / hoàn tiền')}
            actions={
              bill.paid > 0 &&
              can('payment.refund') && (
                <Button size="xs" variant="outline" onClick={() => setDlg('refund')}>
                  {t('Hoàn tiền')}
                </Button>
              )
            }
          >
            {b.payments.length === 0 ? (
              <div className="text-sm text-slate-500">{t('Chưa thu tiền.')}</div>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {b.payments.map((p) => (
                  <div key={p.id} className="flex justify-between gap-2 py-1.5">
                    <div>
                      <div>
                        {p.kind === 'deposit' ? t('Cọc') : p.kind === 'refund' ? t('Hoàn tiền') : t('Thu tiền')} · {t(METHOD_LABELS[p.method])}
                      </div>
                      <div className="text-xs text-slate-400">
                        {fmtDateTime(p.createdAt)} · {p.userName} {p.note && `· ${p.note}`}
                      </div>
                    </div>
                    <div className={cx('font-semibold tabular-nums', p.kind === 'refund' && 'text-red-600')}>{fmtVnd(p.kind === 'refund' ? -p.amount : p.amount)}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          </div>
        </div>
      </div>

      {dlg === 'checkin' && <CheckinDialog {...props} />}
      {dlg === 'dates' && <DatesDialog {...props} />}
      {dlg === 'move' && <MoveDialog {...props} />}
      {dlg === 'charge' && <ChargeDialog {...props} />}
      {dlg === 'pay' && <PayDialog {...props} />}
      {dlg === 'refund' && <RefundDialog {...props} />}
      {dlg === 'checkout' && <CheckoutDialog {...props} />}
      {(dlg === 'cancel' || dlg === 'noshow') && <CancelDialog {...props} noShow={dlg === 'noshow'} />}
      {dlg === 'discount' && <DiscountDialog {...props} />}
      {dlg === 'rate' && <RateDialog {...props} />}
      {dlg === 'adjust' && <AdjustDialog {...props} />}
      {dlg === 'guest' && <GuestDialog {...props} />}
    </div>
  );
}

type DProps = { b: BookingDto; busy: boolean; close: () => void; P: (path: string, body: unknown, ok: string) => Promise<boolean> };

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function Line({ label, value, bold, tone }: { label: string; value: number; bold?: boolean; tone?: string }) {
  return (
    <div className={cx('flex justify-between gap-3', bold && 'font-semibold', tone)}>
      <span>{label}</span>
      <span className="tabular-nums">{fmtVnd(value)}</span>
    </div>
  );
}

function Footer({ close, busy, onOk, label, danger, disabled }: { close: () => void; busy: boolean; onOk: () => void; label: string; danger?: boolean; disabled?: boolean }) {
  return (
    <>
      <Button variant="ghost" onClick={close}>
        {t('Đóng')}
      </Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={onOk} loading={busy} disabled={disabled}>
        {label}
      </Button>
    </>
  );
}

function MethodSelect({ value, onChange }: { value: PayMethod; onChange: (m: PayMethod) => void }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value as PayMethod)}>
      {(Object.keys(METHOD_LABELS) as PayMethod[]).map((m) => (
        <option key={m} value={m}>
          {t(METHOD_LABELS[m])}
        </option>
      ))}
    </Select>
  );
}

const money = (v: string) => Math.max(0, Math.round(Number(v) || 0));

function VoidButton({ chargeId, P }: { chargeId: string; P: DProps['P'] }) {
  return (
    <button
      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
      title={t('Hủy dòng')}
      onClick={() => {
        const reason = prompt(t('Lý do hủy dòng dịch vụ'));
        if (reason) void P(`/charges/${chargeId}/void`, { reason }, t('Đã hủy dòng'));
      }}
    >
      <X size={14} />
    </button>
  );
}

function useFreeRooms(b: BookingDto, start: number, end: number) {
  return useQuery({
    queryKey: ['availability', start, end, b.id],
    queryFn: () => api.get<AvailabilityDto>(`/availability?start=${start}&end=${end}&exclude=${b.id}`),
    enabled: end > start,
  });
}

function CheckinDialog({ b, busy, close, P }: DProps) {
  const now = Date.now();
  const avail = useFreeRooms(b, Math.min(now, b.checkInPlan), Math.max(b.checkOutPlan, now + 60_000));
  const [roomId, setRoomId] = useState(b.roomId ?? '');
  const [guests, setGuests] = useState<GuestForm[]>(b.guests.length ? b.guests.map((g) => ({ ...g })) : [{ ...emptyGuest(true), fullName: b.guestName, phone: b.guestPhone }]);
  const rooms = avail.data?.types.find((x) => x.typeId === b.roomTypeId)?.freeRooms ?? [];
  return (
    <Modal open wide onClose={close} title={t('Nhận phòng')} footer={<Footer close={close} busy={busy} label={t('Nhận phòng')} onOk={() => void P(`/bookings/${b.id}/checkin`, { roomId: roomId || null, guests }, t('Đã nhận phòng'))} />}>
      <div className="space-y-4">
        <Field label={t('Phòng')}>
          <Select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            {!b.roomId && <option value="">{t('Chọn phòng')}</option>}
            {b.roomId && <option value={b.roomId}>{b.roomName}</option>}
            {rooms
              .filter((r) => r.id !== b.roomId)
              .map((r) => (
                <option key={r.id} value={r.id} disabled={r.maintenance || r.housekeeping !== 'clean'}>
                  {r.name}
                  {r.maintenance ? ` (${t('Bảo trì')})` : r.housekeeping !== 'clean' ? ` (${t('Chờ dọn')})` : ''}
                </option>
              ))}
          </Select>
        </Field>
        {guests.map((g, k) => (
          <div key={k} className="rounded-lg border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold">
              {k === 0 ? t('Khách chính') : t('Khách {n}', { n: k + 1 })}
              {k > 0 && (
                <Button size="xs" variant="ghost" onClick={() => setGuests(guests.filter((_, j) => j !== k))}>
                  {t('Xóa')}
                </Button>
              )}
            </div>
            <GuestFields value={g} onChange={(v) => setGuests(guests.map((x, j) => (j === k ? { ...v, primary: j === 0 } : x)))} />
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => setGuests([...guests, emptyGuest()])}>
          <UserPlus size={14} /> {t('Thêm khách')}
        </Button>
      </div>
    </Modal>
  );
}

function DatesDialog({ b, busy, close, P }: DProps) {
  const inHouse = b.status === 'checked_in';
  const [start, setStart] = useState(b.checkInPlan);
  const [end, setEnd] = useState(b.checkOutPlan);
  const [reason, setReason] = useState('');
  return (
    <Modal
      open
      onClose={close}
      title={inHouse ? t('Gia hạn / đổi giờ trả') : t('Đổi ngày')}
      footer={<Footer close={close} busy={busy} label={t('Lưu')} onOk={() => void P(`/bookings/${b.id}/dates`, { checkInPlan: inHouse ? undefined : start, checkOutPlan: end, reason }, t('Đã cập nhật'))} />}
    >
      <div className="space-y-3">
        {!inHouse && (
          <Field label={t('Nhận phòng')}>
            <LocalDateTimeInput value={toLocalInput(start)} onChange={(v) => setStart(fromLocalInput(v))} />
          </Field>
        )}
        <Field label={t('Trả phòng dự kiến')}>
          <LocalDateTimeInput value={toLocalInput(end)} onChange={(v) => setEnd(fromLocalInput(v))} />
        </Field>
        <Field label={t('Lý do')}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <p className="text-xs text-slate-500">{t('Máy chủ kiểm tra trùng với đặt phòng khác của cùng phòng và cùng loại phòng.')}</p>
      </div>
    </Modal>
  );
}

function MoveDialog({ b, busy, close, P }: DProps) {
  const now = Date.now();
  const inHouse = b.status === 'checked_in';
  const avail = useFreeRooms(b, inHouse ? now : b.checkInPlan, inHouse ? Math.max(b.checkOutPlan, now + 60_000) : b.checkOutPlan);
  const [roomId, setRoomId] = useState('');
  const [reason, setReason] = useState('');
  const [applyNewRate, setApply] = useState(false);
  return (
    <Modal open onClose={close} title={t('Đổi phòng')} footer={<Footer close={close} busy={busy} label={t('Đổi phòng')} disabled={!roomId} onOk={() => void P(`/bookings/${b.id}/move`, { roomId, reason, applyNewRate }, t('Đã đổi phòng'))} />}>
      <div className="space-y-3">
        <Field label={t('Phòng mới')}>
          <Select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">{t('Chọn phòng')}</option>
            {(avail.data?.types ?? []).map((ty) => (
              <optgroup key={ty.typeId} label={ty.typeName}>
                {ty.freeRooms
                  .filter((r) => r.id !== b.roomId)
                  .map((r) => (
                    <option key={r.id} value={r.id} disabled={r.maintenance || (inHouse && r.housekeeping !== 'clean')}>
                      {r.name}
                      {r.maintenance ? ` (${t('Bảo trì')})` : r.housekeeping !== 'clean' ? ` (${t('Chờ dọn')})` : ''}
                    </option>
                  ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label={t('Lý do')}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={applyNewRate} onChange={(e) => setApply(e.target.checked)} /> {t('Áp giá của loại phòng mới (bỏ chọn: giữ giá đã chốt)')}
        </label>
        {inHouse && <p className="text-xs text-slate-500">{t('Phòng cũ sẽ chuyển sang chờ dọn.')}</p>}
      </div>
    </Modal>
  );
}

function ChargeDialog({ b, busy, close, P }: DProps) {
  const can = useApp((s) => s.can);
  const items = useQuery({ queryKey: ['catalog'], queryFn: () => api.get<CatalogItemDto[]>('/catalog') });
  const [key] = useState(newKey);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [custom, setCustom] = useState({ kind: 'damage', name: '', unitPrice: 0, qty: 1, note: '' });
  const lines = [
    ...Object.entries(qty)
      .filter(([, n]) => n > 0)
      .map(([itemId, n]) => ({ itemId, qty: n })),
    ...(custom.name && custom.unitPrice > 0 ? [{ itemId: null, kind: custom.kind, name: custom.name, unitPrice: custom.unitPrice, qty: custom.qty, note: custom.note }] : []),
  ];
  const list = (items.data ?? []).filter((i) => i.active);
  return (
    <Modal open wide onClose={close} title={t('Ghi dịch vụ phát sinh')} footer={<Footer close={close} busy={busy} label={t('Ghi {n} dòng', { n: lines.length })} disabled={!lines.length} onOk={() => void P(`/bookings/${b.id}/charges`, { clientKey: key, lines }, t('Đã ghi dịch vụ'))} />}>
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((i) => (
            <div key={i.id} className={cx('flex items-center gap-2 rounded-lg border p-2', (qty[i.id] ?? 0) > 0 ? 'border-brand-400 bg-brand-50' : 'border-slate-200')}>
              <div className="min-w-0 flex-1 text-sm">
                <div className="truncate font-semibold">{i.name}</div>
                <div className="text-xs text-slate-500">
                  {fmtVnd(i.price)} {i.unit && `/ ${i.unit}`}
                </div>
              </div>
              <Button size="xs" variant="outline" onClick={() => setQty({ ...qty, [i.id]: Math.max(0, (qty[i.id] ?? 0) - 1) })}>
                −
              </Button>
              <span className="w-6 text-center tabular-nums">{qty[i.id] ?? 0}</span>
              <Button size="xs" variant="outline" onClick={() => setQty({ ...qty, [i.id]: (qty[i.id] ?? 0) + 1 })}>
                +
              </Button>
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-dashed border-slate-300 p-3">
          <div className="mb-2 text-sm font-semibold">{t('Dòng tự nhập (hư hỏng, mất đồ…)')}</div>
          <div className="grid gap-2 sm:grid-cols-4">
            <Select value={custom.kind} onChange={(e) => setCustom({ ...custom, kind: e.target.value })}>
              {(can('price.override') ? Object.keys(CHARGE_KIND_LABELS) : ['damage']).map((k) => (
                <option key={k} value={k}>
                  {t(CHARGE_KIND_LABELS[k as keyof typeof CHARGE_KIND_LABELS])}
                </option>
              ))}
            </Select>
            <Input placeholder={t('Tên')} value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
            <Input type="number" placeholder={t('Đơn giá')} value={custom.unitPrice || ''} onChange={(e) => setCustom({ ...custom, unitPrice: money(e.target.value) })} />
            <Input type="number" min={1} value={custom.qty} onChange={(e) => setCustom({ ...custom, qty: Math.max(1, Number(e.target.value)) })} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function PayDialog({ b, busy, close, P }: DProps) {
  const [key] = useState(newKey);
  const [amount, setAmount] = useState(Math.max(0, b.bill.balance));
  const [method, setMethod] = useState<PayMethod>('cash');
  const [note, setNote] = useState('');
  const deposit = b.status === 'hold' || b.status === 'confirmed';
  return (
    <Modal
      open
      onClose={close}
      title={deposit ? t('Thu cọc') : t('Thu tiền')}
      footer={<Footer close={close} busy={busy} label={t('Thu {n}', { n: fmtVnd(amount) })} disabled={amount <= 0} onOk={() => void P(`/bookings/${b.id}/payments`, { clientKey: key, method, amount, note }, t('Đã thu tiền'))} />}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Số tiền')}>
          <Input type="number" min={0} step={10000} value={amount || ''} onChange={(e) => setAmount(money(e.target.value))} autoFocus />
        </Field>
        <Field label={t('Hình thức')}>
          <MethodSelect value={method} onChange={setMethod} />
        </Field>
        <Field label={t('Ghi chú')} className="sm:col-span-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function RefundDialog({ b, busy, close, P }: DProps) {
  const [key] = useState(newKey);
  const [amount, setAmount] = useState(Math.max(0, -b.bill.balance));
  const [method, setMethod] = useState<PayMethod>('cash');
  const [reason, setReason] = useState('');
  return (
    <Modal open onClose={close} title={t('Hoàn tiền')} footer={<Footer close={close} busy={busy} danger label={t('Hoàn {n}', { n: fmtVnd(amount) })} disabled={amount <= 0 || reason.length < 2} onOk={() => void P(`/bookings/${b.id}/refunds`, { clientKey: key, method, amount, reason }, t('Đã hoàn tiền'))} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Số tiền')} hint={t('Tối đa {n}', { n: fmtVnd(b.bill.paid) })}>
          <Input type="number" min={0} value={amount || ''} onChange={(e) => setAmount(money(e.target.value))} />
        </Field>
        <Field label={t('Hình thức')}>
          <MethodSelect value={method} onChange={setMethod} />
        </Field>
        <Field label={t('Lý do')} className="sm:col-span-2">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function CheckoutDialog({ b, busy, close, P }: DProps) {
  const can = useApp((s) => s.can);
  const [key] = useState(newKey);
  const due = Math.max(0, b.bill.balance);
  const [pays, setPays] = useState<{ method: PayMethod; amount: number }[]>(due > 0 ? [{ method: 'cash', amount: due }] : []);
  const [allowDebt, setAllowDebt] = useState(false);
  const [debtReason, setDebtReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<PayMethod>('cash');
  const [note, setNote] = useState('');
  const given = pays.reduce((n, p) => n + p.amount, 0);
  const change = Math.max(0, given - due);
  const short = Math.max(0, due - given);
  return (
    <Modal
      open
      onClose={close}
      title={t('Trả phòng {room}', { room: b.roomName })}
      footer={
        <Footer
          close={close}
          busy={busy}
          label={t('Trả phòng & chốt hóa đơn')}
          disabled={short > 0 && !allowDebt}
          onOk={() => void P(`/bookings/${b.id}/checkout`, { clientKey: key, payments: pays.filter((p) => p.amount > 0), allowDebt, debtReason, refundMethod, note }, t('Đã trả phòng'))}
        />
      }
    >
      <div className="space-y-3 text-sm">
        <div className="rounded-lg bg-slate-50 p-3">
          <Line label={t('Tổng tiền tính đến bây giờ')} value={b.bill.total} bold />
          <Line label={t('Đã thu')} value={b.bill.paid} />
          <Line label={b.bill.balance >= 0 ? t('Còn phải thu') : t('Khách trả thừa (sẽ hoàn)')} value={Math.abs(b.bill.balance)} bold />
          <p className="mt-1 text-xs text-slate-500">{t('Kiểm tra phòng, minibar, hư hỏng và ghi dịch vụ trước khi trả phòng.')}</p>
        </div>
        {due > 0 &&
          pays.map((p, k) => (
            <div key={k} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <MethodSelect value={p.method} onChange={(m) => setPays(pays.map((x, j) => (j === k ? { ...x, method: m } : x)))} />
              <Input type="number" min={0} value={p.amount || ''} onChange={(e) => setPays(pays.map((x, j) => (j === k ? { ...x, amount: money(e.target.value) } : x)))} />
              <Button variant="ghost" size="sm" onClick={() => setPays(pays.filter((_, j) => j !== k))}>
                <X size={14} />
              </Button>
            </div>
          ))}
        {due > 0 && (
          <Button size="xs" variant="outline" onClick={() => setPays([...pays, { method: 'transfer', amount: short }])}>
            {t('Thêm hình thức')}
          </Button>
        )}
        {change > 0 && <Line label={t('Tiền thối')} value={change} bold tone="text-emerald-700" />}
        {b.bill.balance < 0 && (
          <Field label={t('Hoàn tiền thừa bằng')}>
            <MethodSelect value={refundMethod} onChange={setRefundMethod} />
          </Field>
        )}
        {short > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <div className="font-semibold text-amber-800">{t('Còn thiếu {n}', { n: fmtVnd(short) })}</div>
            {can('payment.debt') ? (
              <>
                <label className="mt-2 flex items-center gap-2">
                  <input type="checkbox" checked={allowDebt} onChange={(e) => setAllowDebt(e.target.checked)} /> {t('Ghi công nợ')}
                </label>
                {allowDebt && <Input className="mt-2" placeholder={t('Lý do ghi nợ')} value={debtReason} onChange={(e) => setDebtReason(e.target.value)} />}
              </>
            ) : (
              <div className="mt-1 text-xs">{t('Cần quản lý duyệt ghi nợ.')}</div>
            )}
          </div>
        )}
        <Field label={t('Ghi chú')}>
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function CancelDialog({ b, busy, close, P, noShow }: DProps & { noShow: boolean }) {
  const can = useApp((s) => s.can);
  const [reason, setReason] = useState('');
  const [refundAmount, setRefund] = useState(0);
  const [refundMethod, setMethod] = useState<PayMethod>('cash');
  return (
    <Modal
      open
      onClose={close}
      title={noShow ? t('Đánh dấu không đến') : t('Hủy đặt phòng')}
      footer={<Footer close={close} busy={busy} danger label={noShow ? t('Không đến') : t('Hủy đặt phòng')} disabled={reason.length < 2} onOk={() => void P(`/bookings/${b.id}/cancel`, { reason, noShow, refundAmount, refundMethod }, t('Đã cập nhật'))} />}
    >
      <div className="space-y-3 text-sm">
        <Field label={t('Lý do')}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
        {b.bill.paid > 0 && (
          <>
            <div>{t('Đã thu cọc {n}. Phần không hoàn sẽ ghi thành phí hủy.', { n: fmtVnd(b.bill.paid) })}</div>
            {can('payment.refund') ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('Hoàn lại khách')}>
                  <Input type="number" min={0} max={b.bill.paid} value={refundAmount || ''} onChange={(e) => setRefund(Math.min(b.bill.paid, money(e.target.value)))} />
                </Field>
                <Field label={t('Hình thức')}>
                  <MethodSelect value={refundMethod} onChange={setMethod} />
                </Field>
              </div>
            ) : (
              <div className="text-xs text-slate-500">{t('Hoàn cọc cần quyền của quản lý.')}</div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function DiscountDialog({ b, busy, close, P }: DProps) {
  const [amount, setAmount] = useState(b.discount);
  const [reason, setReason] = useState(b.discountReason);
  return (
    <Modal open onClose={close} title={t('Giảm giá')} footer={<Footer close={close} busy={busy} label={t('Lưu')} onOk={() => void P(`/bookings/${b.id}/discount`, { amount, reason }, t('Đã lưu'))} />}>
      <div className="grid gap-3">
        <Field label={t('Số tiền giảm')}>
          <Input type="number" min={0} value={amount || ''} onChange={(e) => setAmount(money(e.target.value))} />
        </Field>
        <Field label={t('Lý do')}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function RateDialog({ b, busy, close, P }: DProps) {
  const can = useApp((s) => s.can);
  const [f, setF] = useState({ rateType: b.rateType as RateType, hourFirst: b.rate.hourFirst, hourNext: b.rate.hourNext, overnight: b.rate.overnight, daily: b.rate.daily, extraGuestFee: b.rate.extraGuestFee, reason: '' });
  const priceField = (k: 'hourFirst' | 'hourNext' | 'overnight' | 'daily' | 'extraGuestFee', label: string) => (
    <Field label={label}>
      <Input type="number" min={0} disabled={!can('price.override')} value={f[k]} onChange={(e) => setF({ ...f, [k]: money(e.target.value) })} />
    </Field>
  );
  return (
    <Modal open onClose={close} title={t('Cách tính giá / giá thỏa thuận')} footer={<Footer close={close} busy={busy} label={t('Lưu')} disabled={f.reason.length < 2} onOk={() => void P(`/bookings/${b.id}/rate`, f, t('Đã lưu'))} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Cách tính giá')}>
          <Select value={f.rateType} onChange={(e) => setF({ ...f, rateType: e.target.value as RateType })}>
            {RATE_TYPES.map((r) => (
              <option key={r} value={r}>
                {t(RATE_LABELS[r])}
              </option>
            ))}
          </Select>
        </Field>
        {priceField('daily', t('Giá ngày'))}
        {priceField('overnight', t('Giá qua đêm'))}
        {priceField('hourFirst', t('Giá giờ đầu'))}
        {priceField('hourNext', t('Giá giờ tiếp theo'))}
        {priceField('extraGuestFee', t('Phụ thu thêm khách'))}
        <Field label={t('Lý do')} className="sm:col-span-2">
          <Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function AdjustDialog({ b, busy, close, P }: DProps) {
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('');
  return (
    <Modal
      open
      onClose={close}
      title={t('Điều chỉnh hóa đơn đã chốt')}
      footer={<Footer close={close} busy={busy} label={t('Ghi chứng từ điều chỉnh')} disabled={!amount || reason.length < 2} onOk={() => void P(`/invoices/${b.invoice!.id}/adjust`, { amount, reason }, t('Đã điều chỉnh'))} />}
    >
      <div className="grid gap-3">
        <p className="text-sm text-slate-500">{t('Hóa đơn đã chốt không sửa trực tiếp. Ghi số âm để giảm, số dương để tăng; chứng từ gắn với hóa đơn gốc.')}</p>
        <Field label={t('Số tiền điều chỉnh')}>
          <Input type="number" value={amount || ''} onChange={(e) => setAmount(Math.round(Number(e.target.value) || 0))} />
        </Field>
        <Field label={t('Lý do')}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function GuestDialog({ b, busy, close, P }: DProps) {
  const [g, setG] = useState<GuestForm>(emptyGuest());
  return (
    <Modal open wide onClose={close} title={t('Thêm khách')} footer={<Footer close={close} busy={busy} label={t('Thêm khách')} disabled={!g.fullName} onOk={() => void P(`/bookings/${b.id}/guests`, g, t('Đã thêm khách'))} />}>
      <GuestFields value={g} onChange={setG} />
    </Modal>
  );
}

const reasonOf = (m: unknown): string => (m && typeof m === 'object' && 'reason' in m ? String((m as { reason: unknown }).reason ?? '') : '');

function AuditCard({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['booking', id, 'audit'], queryFn: () => api.get<AuditDto[]>(`/audit?entityId=${id}&limit=50`) });
  if (!q.data?.length) return null;
  return (
    <Card title={t('Nhật ký thao tác')} className="print:hidden">
      <div className="max-h-72 space-y-1 overflow-y-auto text-xs">
        {q.data.map((a) => (
          <div key={a.id} className="flex gap-2">
            <span className="w-32 shrink-0 text-slate-400">{fmtDateTime(a.createdAt)}</span>
            <span className="font-semibold">{a.userName}</span>
            <span className="text-slate-600">{a.action}</span>
            {reasonOf(a.meta) && <span className="truncate text-slate-500">— {reasonOf(a.meta)}</span>}
          </div>
        ))}
      </div>
    </Card>
  );
}
