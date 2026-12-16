// SPDX-License-Identifier: GPL-3.0-or-later
// Tính tiền một lượt lưu trú: tiền phòng (theo bảng giá & chính sách đã chốt) + dịch vụ − giảm giá
// + điều chỉnh, đã thu (cọc + thu − hoàn), còn phải thu. Đã trả phòng thì dùng số đã chốt trên hóa đơn.
import { priceStay, type BillDto, type Policy, type PriceLine, type RateSnapshot, type RateType } from '@hotel/shared';
import type { AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { getShop } from './shop.ts';

export const rateOf = (b: Row) => JSON.parse(b.rate_json) as RateSnapshot;
export const policyOf = (b: Row) => JSON.parse(b.policy_json) as Policy;

export function paidOf(ctx: AppContext, bookingId: string): number {
  const r = ctx.db.get<Row>("SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END), 0) AS n FROM payments WHERE booking_id = ?", bookingId);
  return (r?.n as number) ?? 0;
}

export function servicesOf(ctx: AppContext, bookingId: string): number {
  const r = ctx.db.get<Row>('SELECT COALESCE(SUM(unit_price * qty), 0) AS n FROM booking_charges WHERE booking_id = ? AND voided = 0', bookingId);
  return (r?.n as number) ?? 0;
}

export function adjustmentsOf(ctx: AppContext, invoiceId: string): number {
  const r = ctx.db.get<Row>('SELECT COALESCE(SUM(amount), 0) AS n FROM invoice_adjustments WHERE invoice_id = ?', invoiceId);
  return (r?.n as number) ?? 0;
}

/** Tiền phòng cho khoảng ở (đang ở: tính tới `asOf`; chưa nhận: theo kế hoạch). */
export function roomPrice(ctx: AppContext, b: Row, asOf: number): { rateType: RateType; lines: PriceLine[]; total: number; nights: number } {
  const start = b.check_in_at ?? b.check_in_plan;
  const end = b.check_out_at ?? (b.status === 'checked_in' ? asOf : b.check_out_plan);
  return priceStay(b.rate_type, rateOf(b), policyOf(b), start, end, b.adults, getShop(ctx).timezone || undefined);
}

export function computeBill(ctx: AppContext, b: Row, asOf = ctx.now()): BillDto {
  const paid = paidOf(ctx, b.id);
  const inv = ctx.db.get<Row>('SELECT * FROM invoices WHERE booking_id = ?', b.id);
  if (inv) {
    const adjustments = adjustmentsOf(ctx, inv.id);
    const total = inv.total + adjustments;
    return {
      asOf: inv.created_at,
      rateType: b.rate_type,
      nights: inv.nights,
      roomLines: JSON.parse(inv.lines_json) as PriceLine[],
      roomTotal: inv.room_amount,
      serviceTotal: inv.service_amount,
      discount: inv.discount,
      adjustments,
      total,
      paid,
      balance: total - paid,
    };
  }
  if (b.status === 'cancelled' || b.status === 'no_show') {
    return { asOf, rateType: b.rate_type, nights: 0, roomLines: [], roomTotal: 0, serviceTotal: 0, discount: 0, adjustments: 0, total: 0, paid, balance: -paid };
  }
  const room = roomPrice(ctx, b, asOf);
  const serviceTotal = servicesOf(ctx, b.id);
  const total = Math.max(0, room.total + serviceTotal - b.discount);
  return {
    asOf,
    rateType: room.rateType,
    nights: room.nights,
    roomLines: room.lines,
    roomTotal: room.total,
    serviceTotal,
    discount: b.discount,
    adjustments: 0,
    total,
    paid,
    balance: total - paid,
  };
}
