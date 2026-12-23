// SPDX-License-Identifier: GPL-3.0-or-later
// Tiền: thu cọc / thu tiền / hoàn tiền (chống ghi trùng bằng clientKey), trả phòng & chốt hóa đơn
// (thiếu thì ghi công nợ có quyền, thừa cọc thì hoàn), điều chỉnh hóa đơn đã chốt bằng chứng từ liên kết,
// ca lễ tân và đối soát tiền mặt cuối ca.
import type { z } from 'zod';
import type { AdjustInput, BookingDto, CheckoutInput, InvoiceDto, PaymentInput, PayMethod, RefundInput, ShiftCloseInput, ShiftDto, ShiftOpenInput } from '@hotel/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { roleCan } from '@hotel/shared';
import { shopDay } from './shop.ts';
import { genCode, markKey, nextDailySeq, seenKey } from './common.ts';
import { adjustmentsOf, computeBill, paidOf } from './bill.ts';
import { getBooking, loadBooking } from './bookings.ts';

const openShiftOf = (ctx: AppContext, userId: string) => ctx.db.get<Row>('SELECT * FROM shifts WHERE user_id = ? AND closed_at IS NULL', userId);

/** Ghi một khoản tiền (trong transaction gọi ngoài). Trùng clientKey thì bỏ qua (BR-14). */
export function recordPayment(
  ctx: AppContext,
  actor: Actor,
  bookingId: string,
  p: { clientKey: string; kind: 'deposit' | 'payment' | 'refund'; method: PayMethod; amount: number; note: string },
): boolean {
  if (ctx.db.get('SELECT 1 FROM payments WHERE client_key = ?', p.clientKey)) return false;
  ctx.db.run(
    'INSERT INTO payments(id, booking_id, client_key, kind, method, amount, note, shift_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    uuidv7(), bookingId, p.clientKey, p.kind, p.method, p.amount, p.note, openShiftOf(ctx, actor.userId)?.id ?? null, actor.userId, ctx.now(),
  );
  ctx.audit(actor, `payment.${p.kind}`, 'booking', bookingId, { method: p.method, amount: p.amount, note: p.note });
  return true;
}

export function getInvoiceOfBooking(ctx: AppContext, bookingId: string): InvoiceDto | null {
  const inv = ctx.db.get<Row>('SELECT * FROM invoices WHERE booking_id = ?', bookingId);
  if (!inv) return null;
  const adjust = adjustmentsOf(ctx, inv.id);
  const paid = paidOf(ctx, bookingId);
  const total = inv.total + adjust;
  const debt = Math.max(0, total - paid);
  return {
    id: inv.id,
    code: inv.code,
    bookingId,
    kind: inv.kind,
    status: debt > 0 ? 'debt' : 'paid',
    total,
    paid,
    debt,
    createdAt: inv.created_at,
    adjustments: ctx.db
      .all<Row>('SELECT a.*, u.full_name FROM invoice_adjustments a LEFT JOIN users u ON u.id = a.created_by WHERE a.invoice_id = ? ORDER BY a.created_at', inv.id)
      .map((a) => ({ id: a.id, amount: a.amount, reason: a.reason, createdAt: a.created_at, userName: a.full_name ?? '' })),
  };
}

/** Thu cọc (trước khi nhận phòng) hoặc thu tiền (đang ở / thu nợ sau trả phòng). */
export function addPayment(ctx: AppContext, actor: Actor, bookingId: string, i: z.infer<typeof PaymentInput>): BookingDto {
  requirePerm(actor, 'payment.collect');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, bookingId);
    if (b.status === 'cancelled' || b.status === 'no_show') throw conflict('BAD_STATUS', 'Đặt phòng đã hủy');
    if (b.status === 'checked_out') {
      const bill = computeBill(ctx, b);
      if (!ctx.db.get('SELECT 1 FROM payments WHERE client_key = ?', i.clientKey) && i.amount > bill.balance) throw badRequest('Số thu vượt số còn nợ');
    }
    const kind = b.status === 'hold' || b.status === 'confirmed' ? 'deposit' : 'payment';
    const added = recordPayment(ctx, actor, bookingId, { clientKey: i.clientKey, kind, method: i.method, amount: i.amount, note: i.note });
    // Giữ chỗ còn hạn mà nhận cọc thì chuyển xác nhận (BR-03).
    if (added && b.status === 'hold' && (b.hold_until ?? 0) > ctx.now()) {
      ctx.db.run("UPDATE bookings SET status = 'confirmed', hold_until = NULL, updated_at = ? WHERE id = ?", ctx.now(), bookingId);
    }
  });
  ctx.notify('bookings', 'rooms', 'shifts');
  return getBooking(ctx, bookingId);
}

/** Hoàn tiền: cần quyền payment.refund, có lý do, không vượt số đã thu. */
export function refund(ctx: AppContext, actor: Actor, bookingId: string, i: z.infer<typeof RefundInput>): BookingDto {
  requirePerm(actor, 'payment.refund');
  ctx.db.tx(() => {
    loadBooking(ctx, bookingId);
    if (ctx.db.get('SELECT 1 FROM payments WHERE client_key = ?', i.clientKey)) return;
    if (i.amount > paidOf(ctx, bookingId)) throw badRequest('Số hoàn vượt số đã thu');
    recordPayment(ctx, actor, bookingId, { clientKey: i.clientKey, kind: 'refund', method: i.method, amount: i.amount, note: i.reason });
  });
  ctx.notify('bookings', 'shifts');
  return getBooking(ctx, bookingId);
}

/**
 * Trả phòng (BR-06/BR-16): tính tiền tới giờ trả thật, ghi các khoản khách trả (tiền mặt trả thừa thì
 * trừ tiền thối), thiếu thì chỉ cho ghi công nợ khi có quyền payment.debt + lý do, thừa cọc thì hoàn.
 * Chốt hóa đơn (không sửa được nữa), phòng chuyển "bẩn" chờ buồng phòng dọn.
 */
export function checkout(ctx: AppContext, actor: Actor, bookingId: string, i: z.infer<typeof CheckoutInput>): BookingDto {
  requirePerm(actor, 'stay.checkout');
  if (i.payments.length) requirePerm(actor, 'payment.collect');
  ctx.db.tx(() => {
    if (seenKey(ctx, 'checkout', i.clientKey)) return;
    const b = loadBooking(ctx, bookingId);
    if (b.status === 'checked_out') throw conflict('ALREADY_OUT', 'Khách đã trả phòng');
    if (b.status !== 'checked_in') throw conflict('BAD_STATUS', 'Khách chưa nhận phòng');
    const now = ctx.now();
    const bill = computeBill(ctx, b, now);
    const due = Math.max(0, bill.balance);
    // Tiền khách đưa: phần vượt số phải thu trừ vào tiền mặt (tiền thối).
    let over = i.payments.reduce((n, p) => n + p.amount, 0) - due;
    const pays = i.payments.map((p) => ({ ...p }));
    if (over > 0) {
      for (const p of pays) {
        if (p.method !== 'cash' || over <= 0) continue;
        const take = Math.min(p.amount, over);
        p.amount -= take;
        over -= take;
      }
      if (over > 0) throw badRequest('Số tiền chuyển khoản / thẻ vượt số còn phải trả');
    }
    pays.filter((p) => p.amount > 0).forEach((p, k) => recordPayment(ctx, actor, bookingId, { clientKey: `${i.clientKey}:p${k}`, kind: 'payment', method: p.method, amount: p.amount, note: '' }));
    const balance = bill.total - paidOf(ctx, bookingId);
    if (balance > 0) {
      if (!i.allowDebt) throw badRequest(`Khách còn thiếu ${balance.toLocaleString('vi-VN')}đ`);
      if (!roleCan(actor.role, 'payment.debt')) throw forbidden('Bạn không có quyền cho khách nợ');
      if (i.debtReason.length < 2) throw badRequest('Nhập lý do ghi nợ');
    } else if (balance < 0) {
      // Cọc dư: hoàn lại phần thừa khi trả phòng (nghiệp vụ lễ tân thường ngày, không cần quyền hoàn tiền riêng).
      recordPayment(ctx, actor, bookingId, { clientKey: `${i.clientKey}:r`, kind: 'refund', method: i.refundMethod, amount: -balance, note: 'Hoàn tiền cọc dư khi trả phòng' });
    }
    const day = shopDay(ctx);
    ctx.db.run(
      `INSERT INTO invoices(id, booking_id, code, kind, lines_json, room_amount, service_amount, discount, total, nights, note, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uuidv7(), bookingId, genCode('HD', day, nextDailySeq(ctx, 'invoice', day)), 'stay', JSON.stringify(bill.roomLines),
      bill.roomTotal, bill.serviceTotal, bill.discount, bill.total, bill.nights, [i.note, balance > 0 ? `Ghi nợ: ${i.debtReason}` : ''].filter(Boolean).join(' · '), actor.userId, now,
    );
    ctx.db.run("UPDATE bookings SET status = 'checked_out', check_out_at = ?, updated_at = ? WHERE id = ?", now, now, bookingId);
    ctx.db.run('UPDATE booking_rooms SET to_at = ? WHERE booking_id = ? AND to_at IS NULL', now, bookingId);
    ctx.db.run("UPDATE rooms SET housekeeping = 'dirty', updated_at = ? WHERE id = ?", now, b.room_id);
    markKey(ctx, 'checkout', i.clientKey, bookingId);
    ctx.audit(actor, 'stay.checkout', 'booking', bookingId, { total: bill.total, debt: Math.max(0, balance), debtReason: i.debtReason || undefined });
  });
  ctx.notify('bookings', 'rooms', 'shifts');
  return getBooking(ctx, bookingId);
}

/** Điều chỉnh hóa đơn đã chốt bằng chứng từ liên kết (không sửa hóa đơn gốc) (BR-17). */
export function adjustInvoice(ctx: AppContext, actor: Actor, invoiceId: string, i: z.infer<typeof AdjustInput>): BookingDto {
  requirePerm(actor, 'price.override');
  let bookingId = '';
  ctx.db.tx(() => {
    const inv = ctx.db.get<Row>('SELECT * FROM invoices WHERE id = ?', invoiceId);
    if (!inv) throw notFound('Hóa đơn');
    bookingId = inv.booking_id;
    if (inv.total + adjustmentsOf(ctx, invoiceId) + i.amount < 0) throw badRequest('Điều chỉnh làm hóa đơn âm');
    ctx.db.run('INSERT INTO invoice_adjustments(id, invoice_id, amount, reason, created_by, created_at) VALUES (?,?,?,?,?,?)', uuidv7(), invoiceId, i.amount, i.reason, actor.userId, ctx.now());
    ctx.audit(actor, 'invoice.adjust', 'invoice', invoiceId, i);
  });
  ctx.notify('bookings');
  return getBooking(ctx, bookingId);
}

// ---------- ca lễ tân
function shiftDto(ctx: AppContext, s: Row): ShiftDto {
  const pays = ctx.db.all<Row>('SELECT kind, method, amount FROM payments WHERE shift_id = ?', s.id);
  const byMethod: Record<string, number> = {};
  let cashIn = 0;
  let cashOut = 0;
  for (const p of pays) {
    const v = p.kind === 'refund' ? -p.amount : p.amount;
    byMethod[p.method] = (byMethod[p.method] ?? 0) + v;
    if (p.method === 'cash') {
      if (p.kind === 'refund') cashOut += p.amount;
      else cashIn += p.amount;
    }
  }
  const expected = s.expected_cash ?? s.opening_cash + cashIn - cashOut;
  return {
    id: s.id,
    userId: s.user_id,
    userName: (ctx.db.get<Row>('SELECT full_name FROM users WHERE id = ?', s.user_id)?.full_name as string) ?? '',
    openedAt: s.opened_at,
    closedAt: s.closed_at,
    openingCash: s.opening_cash,
    cashIn,
    cashOut,
    expectedCash: expected,
    countedCash: s.counted_cash,
    diff: s.counted_cash == null ? null : s.counted_cash - expected,
    note: s.note,
    byMethod,
  };
}

export function currentShift(ctx: AppContext, actor: Actor): ShiftDto | null {
  const s = openShiftOf(ctx, actor.userId);
  return s ? shiftDto(ctx, s) : null;
}

export function openShift(ctx: AppContext, actor: Actor, i: z.infer<typeof ShiftOpenInput>): ShiftDto {
  requirePerm(actor, 'shift.manage');
  let id = '';
  ctx.db.tx(() => {
    const cur = openShiftOf(ctx, actor.userId);
    if (cur) {
      id = cur.id;
      return;
    }
    id = uuidv7();
    ctx.db.run('INSERT INTO shifts(id, user_id, opened_at, opening_cash) VALUES (?,?,?,?)', id, actor.userId, ctx.now(), i.openingCash);
    ctx.audit(actor, 'shift.open', 'shift', id, i);
  });
  ctx.notify('shifts');
  return shiftDto(ctx, ctx.db.get<Row>('SELECT * FROM shifts WHERE id = ?', id)!);
}

/** Đóng ca: đếm tiền mặt thực tế, so với tiền đầu ca + thu − hoàn tiền mặt trong ca; lệch thì phải ghi lý do (BR-19). */
export function closeShift(ctx: AppContext, actor: Actor, i: z.infer<typeof ShiftCloseInput>): ShiftDto {
  requirePerm(actor, 'shift.manage');
  let id = '';
  ctx.db.tx(() => {
    const s = openShiftOf(ctx, actor.userId);
    if (!s) throw conflict('NO_SHIFT', 'Bạn chưa mở ca');
    id = s.id;
    const d = shiftDto(ctx, s);
    if (i.countedCash !== d.expectedCash && i.note.length < 2) throw badRequest('Tiền đếm lệch với sổ, nhập lý do chênh lệch');
    ctx.db.run('UPDATE shifts SET closed_at = ?, counted_cash = ?, expected_cash = ?, note = ? WHERE id = ?', ctx.now(), i.countedCash, d.expectedCash, i.note, id);
    ctx.audit(actor, 'shift.close', 'shift', id, { expected: d.expectedCash, counted: i.countedCash, note: i.note });
  });
  ctx.notify('shifts');
  return shiftDto(ctx, ctx.db.get<Row>('SELECT * FROM shifts WHERE id = ?', id)!);
}

export function listShifts(ctx: AppContext, actor: Actor): ShiftDto[] {
  const all = roleCan(actor.role, 'report.view');
  if (!all) requirePerm(actor, 'shift.manage');
  const rows = all
    ? ctx.db.all<Row>('SELECT * FROM shifts ORDER BY opened_at DESC LIMIT 100')
    : ctx.db.all<Row>('SELECT * FROM shifts WHERE user_id = ? ORDER BY opened_at DESC LIMIT 30', actor.userId);
  return rows.map((s) => shiftDto(ctx, s));
}
