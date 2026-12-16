// SPDX-License-Identifier: GPL-3.0-or-later
// Tính tiền phòng theo giờ / qua đêm / theo ngày, phụ thu nhận sớm – trả muộn – thêm khách.
// Hàm thuần (không đọc CSDL) để máy chủ, giao diện và test dùng chung (docs/02-dac-ta.md mục 5).
import { addDays, dayTimeToMs, daysBetween, hmToMin, localDay, localMinutes } from './time.ts';

export type RateType = 'hour' | 'overnight' | 'day';
export const RATE_TYPES: RateType[] = ['hour', 'overnight', 'day'];
export const RATE_LABELS: Record<RateType, string> = { hour: 'Theo giờ', overnight: 'Qua đêm', day: 'Theo ngày' };

/** Bảng giá chốt vào đặt phòng lúc tạo (đổi bảng giá sau không ảnh hưởng — BR-18). */
export interface RateSnapshot {
  typeId: string;
  typeName: string;
  /** Số khách tiêu chuẩn, vượt thì phụ thu thêm khách. */
  capacity: number;
  hourFirst: number;
  hourNext: number;
  overnight: number;
  daily: number;
  extraGuestFee: number;
}

export interface Tier {
  at: string;
  percent: number;
}

/** Chính sách giờ vào/ra, chốt vào đặt phòng lúc tạo. */
export interface Policy {
  checkinTime: string;
  checkoutTime: string;
  overnightStart: string;
  overnightEnd: string;
  /** Số phút cho phép trễ/sớm trước khi tính thêm. */
  graceMinutes: number;
  /** Độ dài "giờ đầu" (phút). */
  hourFirstMinutes: number;
  /** Nhận phòng sớm (giá ngày): giờ nhận trước mốc `at` → phụ thu `percent`% giá ngày. Sắp tăng dần. */
  early: Tier[];
  /** Trả phòng muộn (giá ngày): giờ trả tới mốc `at` → phụ thu `percent`% giá ngày. Sắp tăng dần. */
  late: Tier[];
  /** Thời hạn giữ chỗ mặc định (phút) khi chưa cọc. */
  holdMinutes: number;
  /** Bắt buộc số giấy tờ của khách chính khi nhận phòng. */
  requireIdAtCheckin: boolean;
}

export const DEFAULT_POLICY: Policy = {
  checkinTime: '14:00',
  checkoutTime: '12:00',
  overnightStart: '20:00',
  overnightEnd: '12:00',
  graceMinutes: 15,
  hourFirstMinutes: 60,
  early: [
    { at: '05:00', percent: 100 },
    { at: '09:00', percent: 50 },
    { at: '14:00', percent: 30 },
  ],
  late: [
    { at: '15:00', percent: 30 },
    { at: '18:00', percent: 50 },
    { at: '24:00', percent: 100 },
  ],
  holdMinutes: 120,
  requireIdAtCheckin: true,
};

export type PriceLineKind = 'room' | 'early' | 'late' | 'extra_guest';
export interface PriceLine {
  kind: PriceLineKind;
  /** Câu gốc tiếng Việt (giao diện dịch bằng t(label, params)). */
  label: string;
  params?: Record<string, string | number>;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface PriceResult {
  /** Cách tính thực tế (giờ quá 24 tiếng tự chuyển sang theo ngày). */
  rateType: RateType;
  lines: PriceLine[];
  total: number;
  /** Số đêm (theo ngày) — dùng cho báo cáo; giờ / qua đêm = 0 hoặc 1. */
  nights: number;
}

const MIN = 60_000;
const DAY = 86_400_000;

/** Số giờ tính thêm cho một khoảng ms, có phút ân hạn. */
export function chargeableHours(ms: number, grace: number): number {
  const mins = Math.ceil(Math.max(0, ms) / MIN);
  if (mins <= grace) return 0;
  return Math.ceil((mins - grace) / 60);
}

const line = (kind: PriceLineKind, label: string, qty: number, unitPrice: number, params?: PriceLine['params']): PriceLine => ({
  kind,
  label,
  params,
  qty,
  unitPrice,
  amount: Math.round(qty * unitPrice),
});

function sum(lines: PriceLine[]): number {
  return lines.reduce((n, l) => n + l.amount, 0);
}

/** Ngắn hơn 24 giờ mà tiền giờ / qua đêm vượt giá ngày thì chỉ thu bằng giá ngày (BR-07). */
function capToDaily(lines: PriceLine[], rate: RateSnapshot): PriceLine[] {
  const room = lines.filter((l) => l.kind !== 'extra_guest');
  if (rate.daily > 0 && sum(room) > rate.daily) {
    return [line('room', 'Tiền phòng (tối đa bằng giá ngày)', 1, rate.daily), ...lines.filter((l) => l.kind === 'extra_guest')];
  }
  return lines;
}

function extraGuests(rate: RateSnapshot, guests: number, units: number): PriceLine[] {
  const extra = Math.max(0, guests - rate.capacity);
  if (!extra || !rate.extraGuestFee || units <= 0) return [];
  return [line('extra_guest', 'Phụ thu thêm {n} khách', extra * units, rate.extraGuestFee, { n: extra })];
}

function priceDay(rate: RateSnapshot, p: Policy, start: number, end: number, guests: number, tz?: string): PriceResult {
  const d1 = localDay(start, tz);
  const d2 = localDay(end, tz);
  const nights = Math.max(1, daysBetween(d1, d2));
  const lines: PriceLine[] = [line('room', 'Tiền phòng {n} ngày', nights, rate.daily, { n: nights })];
  if (d2 > d1) {
    const inMin = localMinutes(start, tz);
    if (inMin < hmToMin(p.checkinTime) - p.graceMinutes) {
      const tier = p.early.find((x) => inMin < hmToMin(x.at));
      if (tier && tier.percent > 0) lines.push(line('early', 'Phụ thu nhận phòng sớm ({p}%)', 1, (rate.daily * tier.percent) / 100, { p: tier.percent }));
    }
    const outMin = localMinutes(end, tz);
    if (outMin > hmToMin(p.checkoutTime) + p.graceMinutes) {
      const tier = p.late.find((x) => outMin <= hmToMin(x.at)) ?? p.late[p.late.length - 1];
      if (tier && tier.percent > 0) lines.push(line('late', 'Phụ thu trả phòng muộn ({p}%)', 1, (rate.daily * tier.percent) / 100, { p: tier.percent }));
    }
  }
  lines.push(...extraGuests(rate, guests, nights));
  return { rateType: 'day', lines, total: sum(lines), nights };
}

function priceHour(rate: RateSnapshot, p: Policy, start: number, end: number, guests: number): PriceResult {
  const firstMs = p.hourFirstMinutes * MIN;
  const lines: PriceLine[] = [line('room', 'Giờ đầu', 1, rate.hourFirst)];
  const extra = end - start > firstMs ? chargeableHours(end - start - firstMs, p.graceMinutes) : 0;
  if (extra > 0) lines.push(line('room', 'Giờ tiếp theo', extra, rate.hourNext));
  const all = capToDaily([...lines, ...extraGuests(rate, guests, 1)], rate);
  return { rateType: 'hour', lines: all, total: sum(all), nights: 0 };
}

function priceOvernight(rate: RateSnapshot, p: Policy, start: number, end: number, guests: number, tz?: string): PriceResult {
  const day = localDay(start, tz);
  const inMin = localMinutes(start, tz);
  // Nhận sau nửa đêm (trước giờ kết thúc qua đêm) thì thuộc đêm hôm trước.
  const anchor = inMin < hmToMin(p.overnightEnd) ? addDays(day, -1) : day;
  const winStart = dayTimeToMs(anchor, p.overnightStart, tz);
  const winEnd = dayTimeToMs(addDays(anchor, 1), p.overnightEnd, tz);
  const lines: PriceLine[] = [line('room', 'Giá qua đêm', 1, rate.overnight)];
  const early = start < winStart ? chargeableHours(winStart - start, p.graceMinutes) : 0;
  if (early > 0) lines.push(line('early', 'Nhận sớm {n} giờ', early, rate.hourNext, { n: early }));
  const late = end > winEnd ? chargeableHours(end - winEnd, p.graceMinutes) : 0;
  if (late > 0) lines.push(line('late', 'Trả muộn {n} giờ', late, rate.hourNext, { n: late }));
  const all = capToDaily([...lines, ...extraGuests(rate, guests, 1)], rate);
  return { rateType: 'overnight', lines: all, total: sum(all), nights: 1 };
}

/**
 * Tiền phòng cho một lượt lưu trú [start, end).
 * - Theo giờ: giờ đầu + mỗi giờ tiếp (quá phút ân hạn mới tính), tối đa bằng giá ngày.
 * - Qua đêm: một giá cho khung đêm; nhận trước / trả sau khung tính thêm theo giờ.
 * - Theo ngày: số đêm theo ngày lịch (tối thiểu 1), phụ thu nhận sớm / trả muộn theo bậc %.
 * Giờ / qua đêm kéo dài quá 24 giờ thì tự chuyển sang theo ngày (BR-08).
 */
export function priceStay(rateType: RateType, rate: RateSnapshot, policy: Policy, start: number, end: number, guests: number, tz?: string): PriceResult {
  const e = Math.max(end, start + MIN);
  if (rateType !== 'day' && e - start > DAY) return priceDay(rate, policy, start, e, guests, tz);
  if (rateType === 'hour') return priceHour(rate, policy, start, e, guests);
  if (rateType === 'overnight') return priceOvernight(rate, policy, start, e, guests, tz);
  return priceDay(rate, policy, start, e, guests, tz);
}
