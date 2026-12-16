// SPDX-License-Identifier: GPL-3.0-or-later
// Nhãn, màu và tiện ích ngày giờ dùng chung cho các màn lưu trú.
import type { BookingStatus, PayMethod, RoomStatus } from '@hotel/shared';

export const ROOM_STATUS: Record<RoomStatus, { label: string; box: string; dot: string }> = {
  free: { label: 'Trống sạch', box: 'border-emerald-300 bg-emerald-50 hover:border-emerald-400', dot: 'bg-emerald-500' },
  arriving: { label: 'Sắp đến', box: 'border-sky-300 bg-sky-50 hover:border-sky-400', dot: 'bg-sky-500' },
  occupied: { label: 'Đang ở', box: 'border-brand-400 bg-brand-50 hover:border-brand-500', dot: 'bg-brand-500' },
  due_out: { label: 'Trả hôm nay', box: 'border-amber-400 bg-amber-50 hover:border-amber-500', dot: 'bg-amber-500' },
  overdue: { label: 'Quá giờ trả', box: 'border-red-400 bg-red-50 hover:border-red-500', dot: 'bg-red-500' },
  dirty: { label: 'Chờ dọn', box: 'border-violet-300 bg-violet-50 hover:border-violet-400', dot: 'bg-violet-500' },
  maintenance: { label: 'Bảo trì', box: 'border-slate-300 bg-slate-100 opacity-80', dot: 'bg-slate-400' },
};

export const STATUS_COLOR: Record<BookingStatus, string> = {
  hold: 'amber',
  confirmed: 'blue',
  checked_in: 'brand',
  checked_out: 'slate',
  cancelled: 'red',
  no_show: 'red',
};

/** Màu thanh đặt phòng trên lịch. */
export const BAR_COLOR: Record<BookingStatus, string> = {
  hold: 'bg-amber-400 text-amber-950',
  confirmed: 'bg-sky-500 text-white',
  checked_in: 'bg-brand-600 text-white',
  checked_out: 'bg-slate-300 text-slate-700',
  cancelled: 'bg-red-200 text-red-900',
  no_show: 'bg-red-200 text-red-900',
};

export const METHOD_LABELS: Record<PayMethod, string> = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' };
export const SOURCE_LABELS: Record<string, string> = { walkin: 'Vãng lai', phone: 'Điện thoại', online: 'Trực tuyến', ota: 'Kênh OTA', other: 'Khác' };

const p2 = (n: number) => String(n).padStart(2, '0');
/** ms → giá trị cho <input type="datetime-local"> (giờ của máy đang dùng). */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
export function fromLocalInput(s: string): number {
  return s ? new Date(s).getTime() : 0;
}
/** Hôm nay + n ngày, giờ hh:mm (giờ máy). */
export function dayAt(n: number, hm: string): number {
  const d = new Date();
  const [h, m] = hm.split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, h ?? 0, m ?? 0).getTime();
}
export function isoDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
