// SPDX-License-Identifier: GPL-3.0-or-later
// Múi giờ của cơ sở lưu trú cho giao diện. Máy chủ tính ngày / giờ nghiệp vụ (giờ nhận 14:00, trả 12:00, ngày
// báo cáo) theo múi giờ của cơ sở; giao diện phải dùng cùng múi giờ đó, không dùng múi giờ của máy đang mở
// (mở bản VPS từ máy ở múi giờ khác thì giờ đặt phòng, cột lịch không lệch).
import { localDay, zoned, zonedToMs } from '@hotel/shared';

let ZONE: string | undefined;

/** Đặt múi giờ (từ /setup/status). Trống = múi giờ của máy đang mở. */
export function setZone(tz: string | null | undefined) {
  ZONE = tz || undefined;
}
export const zone = () => ZONE;

const p2 = (n: number) => String(n).padStart(2, '0');

/** ms → 'yyyy-mm-ddTHH:mm' theo giờ cơ sở (giá trị cho <input type="datetime-local">). */
export function toZonedInput(ms: number): string {
  const p = zoned(ms, ZONE);
  return `${p.y}-${p2(p.m)}-${p2(p.d)}T${p2(p.h)}:${p2(p.mi)}`;
}

/** 'yyyy-mm-ddTHH:mm' (giờ cơ sở) → ms UTC. */
export function fromZonedInput(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
  if (!m) return 0;
  return zonedToMs(+m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!, ZONE);
}

/** Ngày yyyy-mm-dd theo giờ cơ sở. */
export const zonedDay = (ms: number) => localDay(ms, ZONE);
