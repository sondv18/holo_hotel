// SPDX-License-Identifier: GPL-3.0-or-later
// Báo cáo: tổng quan hôm nay; công suất phòng, giá phòng bình quân (ADR), RevPAR, doanh thu theo kỳ;
// xuất CSV (mở bằng Excel).
import { addDays, dayTimeToMs, daysBetween, localDay, type DashboardDto, type ReportDto } from '@hotel/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest } from '../core/errors.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { computeBill } from './bill.ts';
import { listItem } from './bookings.ts';
import { tz } from './rooms.ts';

export function dashboard(ctx: AppContext, actor: Actor): DashboardDto {
  requirePerm(actor, 'room.view');
  const now = ctx.now();
  const zone = tz(ctx);
  const today = shopDay(ctx);
  const start = dayTimeToMs(today, '00:00', zone);
  const end = dayTimeToMs(addDays(today, 1), '00:00', zone);
  const rooms = ctx.db.all<Row>('SELECT id, housekeeping, maintenance FROM rooms WHERE active = 1');
  const inHouse = ctx.db.all<Row>("SELECT b.*, r.name AS room_name FROM bookings b LEFT JOIN rooms r ON r.id = b.room_id WHERE b.status = 'checked_in' ORDER BY b.check_out_plan");
  const occupied = new Set(inHouse.map((b) => b.room_id));
  const arrivals = ctx.db.all<Row>(
    "SELECT b.*, r.name AS room_name FROM bookings b LEFT JOIN rooms r ON r.id = b.room_id WHERE (b.status = 'confirmed' OR (b.status = 'hold' AND b.hold_until > ?)) AND b.check_in_plan < ? AND b.check_out_plan > ? ORDER BY b.check_in_plan",
    now,
    end,
    now,
  );
  const departures = inHouse.filter((b) => b.check_out_plan < end);
  const invoices = ctx.db.all<Row>('SELECT id, total FROM invoices WHERE created_at >= ? AND created_at < ?', start, end);
  const revenueToday = invoices.reduce((n, r) => n + r.total, 0) + ((ctx.db.get<Row>('SELECT COALESCE(SUM(amount),0) AS n FROM invoice_adjustments WHERE created_at >= ? AND created_at < ?', start, end)!.n as number) ?? 0);
  const collectedToday = (ctx.db.get<Row>("SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END),0) AS n FROM payments WHERE created_at >= ? AND created_at < ?", start, end)!.n as number) ?? 0;
  const debts = ctx.db.all<Row>("SELECT * FROM bookings WHERE status = 'checked_out' AND id IN (SELECT booking_id FROM invoices)");
  const debtTotal = debts.reduce((n, b) => n + Math.max(0, computeBill(ctx, b).balance), 0);
  const holdsExpiring = (ctx.db.get<Row>("SELECT COUNT(*) AS n FROM bookings WHERE status = 'hold' AND hold_until > ? AND hold_until < ?", now, now + 3_600_000)!.n as number) ?? 0;
  const free = rooms.filter((r) => !occupied.has(r.id) && !r.maintenance && r.housekeeping === 'clean').length;
  return {
    today,
    roomsTotal: rooms.length,
    inHouse: inHouse.length,
    arrivals: arrivals.length,
    departures: departures.length,
    overdue: inHouse.filter((b) => b.check_out_plan < now).length,
    dirty: rooms.filter((r) => !occupied.has(r.id) && r.housekeeping === 'dirty').length,
    maintenance: rooms.filter((r) => r.maintenance).length,
    free,
    occupancyNow: rooms.length ? Math.round((inHouse.length / rooms.length) * 1000) / 10 : 0,
    revenueToday,
    collectedToday,
    holdsExpiring,
    debtTotal,
    arrivalsList: arrivals.slice(0, 20).map((b) => listItem(ctx, b)),
    departuresList: departures.slice(0, 20).map((b) => listItem(ctx, b)),
  };
}

/**
 * Báo cáo kỳ [from, to] (ngày địa phương, gồm cả hai đầu).
 * - Đêm phòng đã bán: mỗi phòng có khách ở qua mốc nửa đêm cuối ngày d tính 1 đêm cho ngày d.
 * - Công suất = đêm đã bán / (số phòng hoạt động × số ngày). ADR = doanh thu tiền phòng / đêm đã bán.
 * - Doanh thu ghi nhận theo hóa đơn chốt trong kỳ (trả phòng, phí hủy) + điều chỉnh trong kỳ.
 */
export function summary(ctx: AppContext, actor: Actor, from: string, to: string): ReportDto {
  requirePerm(actor, 'report.view');
  const n = daysBetween(from, to) + 1;
  if (n < 1 || n > 400) throw badRequest('Khoảng ngày không hợp lệ (tối đa 400 ngày)');
  const zone = tz(ctx);
  const now = ctx.now();
  const start = dayTimeToMs(from, '00:00', zone);
  const end = dayTimeToMs(addDays(to, 1), '00:00', zone);
  const roomsCount = (ctx.db.get<Row>('SELECT COUNT(*) AS n FROM rooms WHERE active = 1')!.n as number) ?? 0;
  const stays = ctx.db.all<Row>(
    `SELECT b.id, b.rate_json, COALESCE(b.check_in_at, b.check_in_plan) AS s, COALESCE(b.check_out_at, MAX(b.check_out_plan, ?)) AS e
     FROM bookings b WHERE b.status IN ('checked_in','checked_out') AND COALESCE(b.check_in_at, b.check_in_plan) < ? AND COALESCE(b.check_out_at, MAX(b.check_out_plan, ?)) > ?`,
    now,
    end,
    now,
    start,
  );
  const days = Array.from({ length: n }, (_, k) => addDays(from, k));
  const midnights = days.map((d) => dayTimeToMs(addDays(d, 1), '00:00', zone));
  const soldByDay = days.map(() => 0);
  const nightsByType = new Map<string, number>();
  let dayUses = 0;
  for (const st of stays) {
    let nights = 0;
    midnights.forEach((m, k) => {
      if (st.s < m && st.e > m) {
        soldByDay[k]!++;
        nights++;
      }
    });
    if (nights === 0 && st.s >= start && st.s < end) dayUses++;
    const tn = JSON.parse(st.rate_json).typeName as string;
    nightsByType.set(tn, (nightsByType.get(tn) ?? 0) + nights);
  }
  const invoices = ctx.db.all<Row>('SELECT i.*, b.rate_json FROM invoices i JOIN bookings b ON b.id = i.booking_id WHERE i.created_at >= ? AND i.created_at < ?', start, end);
  const adjust = ctx.db.all<Row>('SELECT amount, created_at FROM invoice_adjustments WHERE created_at >= ? AND created_at < ?', start, end);
  const pays = ctx.db.all<Row>('SELECT kind, method, amount, created_at FROM payments WHERE created_at >= ? AND created_at < ?', start, end);
  let roomRevenue = 0;
  let serviceRevenue = 0;
  let otherRevenue = 0;
  let discount = 0;
  const revByType = new Map<string, number>();
  const revByDay = days.map(() => 0);
  const colByDay = days.map(() => 0);
  const dayIndex = (ms: number) => days.indexOf(localDay(ms, zone));
  for (const inv of invoices) {
    if (inv.kind === 'forfeit') otherRevenue += inv.total;
    else {
      roomRevenue += inv.room_amount;
      serviceRevenue += inv.service_amount;
      discount += inv.discount;
      const tn = JSON.parse(inv.rate_json).typeName as string;
      revByType.set(tn, (revByType.get(tn) ?? 0) + inv.room_amount);
    }
    const k = dayIndex(inv.created_at);
    if (k >= 0) revByDay[k]! += inv.total;
  }
  for (const a of adjust) {
    otherRevenue += a.amount;
    const k = dayIndex(a.created_at);
    if (k >= 0) revByDay[k]! += a.amount;
  }
  const byMethod: Record<string, number> = {};
  let collected = 0;
  let refunded = 0;
  for (const p of pays) {
    const v = p.kind === 'refund' ? -p.amount : p.amount;
    byMethod[p.method] = (byMethod[p.method] ?? 0) + v;
    if (p.kind === 'refund') refunded += p.amount;
    else collected += p.amount;
    const k = dayIndex(p.created_at);
    if (k >= 0) colByDay[k]! += v;
  }
  const sold = soldByDay.reduce((a, b) => a + b, 0);
  const available = roomsCount * n;
  const revenue = roomRevenue + serviceRevenue + otherRevenue - discount;
  const count = (status: string) =>
    (ctx.db.get<Row>('SELECT COUNT(*) AS n FROM bookings WHERE status = ? AND updated_at >= ? AND updated_at < ?', status, start, end)!.n as number) ?? 0;
  return {
    from,
    to,
    roomNightsAvailable: available,
    roomNightsSold: sold,
    dayUses,
    occupancy: available ? Math.round((sold / available) * 1000) / 10 : 0,
    adr: sold ? Math.round(roomRevenue / sold) : 0,
    revpar: available ? Math.round(roomRevenue / available) : 0,
    roomRevenue,
    serviceRevenue,
    otherRevenue,
    discount,
    revenue,
    collected,
    refunded,
    byMethod,
    cancelled: count('cancelled'),
    noShow: count('no_show'),
    byDay: days.map((day, k) => ({
      day,
      sold: soldByDay[k]!,
      occupancy: roomsCount ? Math.round((soldByDay[k]! / roomsCount) * 1000) / 10 : 0,
      revenue: revByDay[k]!,
      collected: colByDay[k]!,
    })),
    byType: [...new Set([...nightsByType.keys(), ...revByType.keys()])].map((typeName) => ({ typeName, nights: nightsByType.get(typeName) ?? 0, revenue: revByType.get(typeName) ?? 0 })),
  };
}

// ---------- CSV (Excel mở được, có BOM cho tiếng Việt)
const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  // Chống chèn công thức khi mở bằng Excel.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function toCsv(header: string[], rows: unknown[][]): string {
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

export function paymentsCsv(ctx: AppContext, actor: Actor, from: string, to: string): string {
  requirePerm(actor, 'report.view');
  const zone = tz(ctx);
  const rows = ctx.db.all<Row>(
    `SELECT p.*, b.code, b.guest_name, u.full_name FROM payments p JOIN bookings b ON b.id = p.booking_id LEFT JOIN users u ON u.id = p.created_by
     WHERE p.created_at >= ? AND p.created_at < ? ORDER BY p.created_at`,
    dayTimeToMs(from, '00:00', zone),
    dayTimeToMs(addDays(to, 1), '00:00', zone),
  );
  const fmt = new Intl.DateTimeFormat('vi-VN', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
  return toCsv(
    ['Thời gian', 'Mã đặt phòng', 'Khách', 'Loại', 'Hình thức', 'Số tiền', 'Ghi chú', 'Người thu'],
    rows.map((p) => [fmt.format(p.created_at), p.code, p.guest_name, p.kind, p.method, p.kind === 'refund' ? -p.amount : p.amount, p.note, p.full_name ?? '']),
  );
}
