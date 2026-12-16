// SPDX-License-Identifier: GPL-3.0-or-later
// Hàm dùng chung cho nghiệp vụ lưu trú: sinh mã, chống trùng khoảng thời gian, chính sách giờ vào/ra.
import { DEFAULT_POLICY, type Policy } from '@hotel/shared';
import type { AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { conflict } from '../core/errors.ts';

/** Số thứ tự tăng dần theo ngày cho một loại mã. Nằm trong transaction gọi ngoài. */
export function nextDailySeq(ctx: AppContext, scope: string, day: string): number {
  const key = `seq:${scope}:${day}`;
  const cur = Number(ctx.getMeta(key) ?? '0') + 1;
  ctx.setMeta(key, String(cur));
  return cur;
}

/** Mã hiển thị: tiền tố + yyMMdd + 4 số, vd DP2612160007. */
export function genCode(prefix: string, day: string, seq: number): string {
  return `${prefix}${day.slice(2).replace(/-/g, '')}${String(seq).padStart(4, '0')}`;
}

export function getPolicy(ctx: AppContext): Policy {
  return { ...DEFAULT_POLICY, ...ctx.getSetting<Partial<Policy>>('policy', {}) };
}

// ---------- chống trùng (BR-01)
// Một đặt phòng "đang giữ phòng" khi: đã xác nhận, đang ở, hoặc giữ chỗ còn hạn.
// Khoảng chiếm phòng: từ giờ nhận thật (hoặc dự kiến) tới giờ trả dự kiến; khách đang ở quá giờ
// trả vẫn chiếm phòng, coi như còn ở thêm ít nhất OVERDUE_HOLD_MS kể từ hiện tại (BR-20).
export const OVERDUE_HOLD_MS = 3_600_000;
const ACTIVE = `(b.status IN ('confirmed','checked_in') OR (b.status = 'hold' AND b.hold_until > ?))`;
const START = 'COALESCE(b.check_in_at, b.check_in_plan)';
const END = "(CASE WHEN b.status = 'checked_in' THEN MAX(b.check_out_plan, ?) ELSE b.check_out_plan END)";

export interface Occupancy {
  id: string;
  code: string;
  roomId: string | null;
  s: number;
  e: number;
}

/** Các đặt phòng đang giữ phòng/loại phòng giao với khoảng [s, e). */
export function occupying(ctx: AppContext, by: 'room' | 'type', id: string, s: number, e: number, excludeId: string | null): Occupancy[] {
  const now = ctx.now();
  const until = now + OVERDUE_HOLD_MS;
  const rows = ctx.db.all<Row>(
    `SELECT b.id, b.code, b.room_id, ${START} AS s, ${END} AS e FROM bookings b
     WHERE ${by === 'room' ? 'b.room_id = ?' : 'b.room_type_id = ?'} AND b.id <> ? AND ${ACTIVE} AND ${START} < ? AND ${END} > ?`,
    until,
    id,
    excludeId ?? '',
    now,
    e,
    until,
    s,
  );
  return rows.map((r) => ({ id: r.id, code: r.code, roomId: r.room_id, s: r.s, e: r.e }));
}

/** Số đặt phòng tối đa cùng lúc trong [s, e) (tính cả các khoảng đưa vào). */
export function maxConcurrent(list: { s: number; e: number }[], s: number, e: number): number {
  const ev: [number, number][] = [];
  for (const x of list) {
    const a = Math.max(x.s, s);
    const b = Math.min(x.e, e);
    if (a < b) ev.push([a, 1], [b, -1]);
  }
  ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let cur = 0;
  let max = 0;
  for (const [, d] of ev) {
    cur += d;
    if (cur > max) max = cur;
  }
  return max;
}

export function activeRoomCount(ctx: AppContext, typeId: string): number {
  return (ctx.db.get<Row>('SELECT COUNT(*) AS n FROM rooms WHERE type_id = ? AND active = 1', typeId)?.n as number) ?? 0;
}

/** Phòng cụ thể không có đặt phòng khác trùng khoảng (BR-01). */
export function assertRoomFree(ctx: AppContext, roomId: string, s: number, e: number, excludeId: string | null): void {
  const hit = occupying(ctx, 'room', roomId, s, e, excludeId);
  if (hit.length) throw conflict('ROOM_BOOKED', `Phòng đã có đặt phòng trùng thời gian (${hit[0]!.code})`, { code: hit[0]!.code });
}

/** Loại phòng còn đủ phòng cho cả các đặt phòng chưa xếp phòng (BR-02). */
export function assertTypeCapacity(ctx: AppContext, typeId: string, s: number, e: number, excludeId: string | null): void {
  const total = activeRoomCount(ctx, typeId);
  const list = occupying(ctx, 'type', typeId, s, e, excludeId);
  if (maxConcurrent([...list, { s, e }], s, e) > total) throw conflict('NO_AVAILABILITY', 'Hết phòng loại này trong thời gian đã chọn');
}

/** Khóa chống gửi trùng cho thao tác một lần (trả phòng, hủy, nhận khách vãng lai). */
export function seenKey(ctx: AppContext, scope: string, key: string): string | null {
  return ctx.getMeta(`ck:${scope}:${key}`);
}
export function markKey(ctx: AppContext, scope: string, key: string, value: string): void {
  ctx.setMeta(`ck:${scope}:${key}`, value);
}
