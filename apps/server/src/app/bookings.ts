// SPDX-License-Identifier: GPL-3.0-or-later
// Lõi ĐẶT PHÒNG + LƯU TRÚ: đặt phòng theo khoảng thời gian (giữ chỗ có hạn / xác nhận, cọc, chống trùng),
// nhận khách vãng lai, nhận phòng (ghi thông tin khách, phân phòng), gia hạn / đổi ngày, đổi phòng,
// thêm khách, giá thỏa thuận, giảm giá, dịch vụ phát sinh, hủy / không đến (no-show) và hoàn cọc.
// Khuôn cho nhóm lưu trú (Motel, Petcare) và lịch đặt sân (Sport). Xem docs/02-dac-ta.md.
import type { z } from 'zod';
import {
  normalizeSearch,
  type AddGuestInput,
  type BookingDto,
  type BookingInput,
  type BookingListItemDto,
  type BookingQuery,
  type CancelInput,
  type ChargeInput,
  type CheckinInput,
  type DatesInput,
  type DiscountInput,
  type GuestInput,
  type MoveInput,
  type RateInput,
  type RateSnapshot,
  type VoidInput,
  type WalkinInput,
} from '@hotel/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { assertRoomFree, assertTypeCapacity, genCode, getPolicy, nextDailySeq } from './common.ts';
import { computeBill, paidOf, rateOf } from './bill.ts';
import { getInvoiceOfBooking, recordPayment } from './money.ts';
import { dayTimeToMs, addDays } from '@hotel/shared';
import { tz } from './rooms.ts';

const userName = (ctx: AppContext, id: string | null) => (id ? ((ctx.db.get<Row>('SELECT full_name FROM users WHERE id = ?', id)?.full_name as string) ?? '') : '');

export function loadBooking(ctx: AppContext, id: string): Row {
  const b = ctx.db.get<Row>('SELECT * FROM bookings WHERE id = ?', id);
  if (!b) throw notFound('Đặt phòng');
  return b;
}

const isHoldExpired = (ctx: AppContext, b: Row) => b.status === 'hold' && (b.hold_until ?? 0) <= ctx.now();

function rateFromType(t: Row): RateSnapshot {
  return {
    typeId: t.id,
    typeName: t.name,
    capacity: t.capacity,
    hourFirst: t.hour_first,
    hourNext: t.hour_next,
    overnight: t.overnight,
    daily: t.daily,
    extraGuestFee: t.extra_guest_fee,
  };
}

function loadType(ctx: AppContext, id: string): Row {
  const t = ctx.db.get<Row>('SELECT * FROM room_types WHERE id = ? AND active = 1', id);
  if (!t) throw badRequest('Loại phòng không tồn tại');
  return t;
}

function loadRoom(ctx: AppContext, id: string): Row {
  const r = ctx.db.get<Row>('SELECT * FROM rooms WHERE id = ? AND active = 1', id);
  if (!r) throw badRequest('Phòng không tồn tại');
  return r;
}

/** Phòng đã sẵn sàng đón khách: không bảo trì, đã dọn sạch (BR-12). */
function assertRoomReady(r: Row): void {
  if (r.maintenance) throw conflict('ROOM_MAINTENANCE', 'Phòng đang bảo trì');
  if (r.housekeeping !== 'clean') throw conflict('ROOM_DIRTY', 'Phòng chưa dọn sạch, cần buồng phòng xác nhận sạch trước');
}

function searchText(b: { code: string; guestName: string; guestPhone: string }): string {
  return normalizeSearch(`${b.code} ${b.guestName} ${b.guestPhone}`);
}

function refreshSearch(ctx: AppContext, id: string): void {
  const b = loadBooking(ctx, id);
  const room = b.room_id ? ((ctx.db.get<Row>('SELECT name FROM rooms WHERE id = ?', b.room_id)?.name as string) ?? '') : '';
  const guests = ctx.db.all<Row>('SELECT full_name, phone, id_no FROM booking_guests WHERE booking_id = ?', id).map((g) => `${g.full_name} ${g.phone} ${g.id_no}`);
  ctx.db.run('UPDATE bookings SET search_text = ? WHERE id = ?', normalizeSearch(`${searchText({ code: b.code, guestName: b.guest_name, guestPhone: b.guest_phone })} ${room} ${guests.join(' ')}`), id);
}

// ---------- đọc
export function getBooking(ctx: AppContext, id: string): BookingDto {
  const b = loadBooking(ctx, id);
  const room = b.room_id ? ctx.db.get<Row>('SELECT name FROM rooms WHERE id = ?', b.room_id) : null;
  const rate = rateOf(b);
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    holdExpired: isHoldExpired(ctx, b),
    holdUntil: b.hold_until,
    source: b.source,
    roomTypeId: b.room_type_id,
    roomTypeName: rate.typeName,
    roomId: b.room_id,
    roomName: (room?.name as string) ?? '',
    rateType: b.rate_type,
    rate,
    policy: JSON.parse(b.policy_json),
    checkInPlan: b.check_in_plan,
    checkOutPlan: b.check_out_plan,
    checkInAt: b.check_in_at,
    checkOutAt: b.check_out_at,
    adults: b.adults,
    children: b.children,
    guestName: b.guest_name,
    guestPhone: b.guest_phone,
    note: b.note,
    discount: b.discount,
    discountReason: b.discount_reason,
    cancelReason: b.cancel_reason,
    guests: ctx.db.all<Row>('SELECT * FROM booking_guests WHERE booking_id = ? ORDER BY is_primary DESC, created_at', id).map((g) => ({
      id: g.id,
      fullName: g.full_name,
      phone: g.phone,
      idType: g.id_type,
      idNo: g.id_no,
      dob: g.dob,
      gender: g.gender,
      nationality: g.nationality,
      address: g.address,
      primary: !!g.is_primary,
    })),
    charges: ctx.db.all<Row>('SELECT c.*, u.full_name AS user_name FROM booking_charges c LEFT JOIN users u ON u.id = c.created_by WHERE c.booking_id = ? ORDER BY c.created_at', id).map((c) => ({
      id: c.id,
      kind: c.kind,
      name: c.name,
      unitPrice: c.unit_price,
      qty: c.qty,
      amount: c.unit_price * c.qty,
      note: c.note,
      voided: !!c.voided,
      voidReason: c.void_reason,
      createdAt: c.created_at,
      userName: c.user_name ?? '',
    })),
    payments: ctx.db.all<Row>('SELECT p.*, u.full_name AS user_name FROM payments p LEFT JOIN users u ON u.id = p.created_by WHERE p.booking_id = ? ORDER BY p.created_at', id).map((p) => ({
      id: p.id,
      kind: p.kind,
      method: p.method,
      amount: p.amount,
      note: p.note,
      createdAt: p.created_at,
      userName: p.user_name ?? '',
    })),
    roomHistory: ctx.db.all<Row>('SELECT br.*, r.name FROM booking_rooms br JOIN rooms r ON r.id = br.room_id WHERE br.booking_id = ? ORDER BY br.from_at', id).map((h) => ({
      roomName: h.name,
      fromAt: h.from_at,
      toAt: h.to_at,
      reason: h.reason,
    })),
    bill: computeBill(ctx, b),
    invoice: getInvoiceOfBooking(ctx, id),
    createdAt: b.created_at,
    createdByName: userName(ctx, b.created_by),
  };
}

export function listItem(ctx: AppContext, b: Row): BookingListItemDto {
  const bill = computeBill(ctx, b);
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    holdExpired: isHoldExpired(ctx, b),
    guestName: b.guest_name,
    guestPhone: b.guest_phone,
    roomName: b.room_name ?? '',
    roomTypeName: rateOf(b).typeName,
    rateType: b.rate_type,
    checkInPlan: b.check_in_plan,
    checkOutPlan: b.check_out_plan,
    checkInAt: b.check_in_at,
    checkOutAt: b.check_out_at,
    total: bill.total,
    paid: bill.paid,
    balance: bill.balance,
    source: b.source,
  };
}

/** Tìm kiếm, lọc theo trạng thái và khoảng ngày lưu trú. */
export function listBookings(ctx: AppContext, actor: Actor, q: z.infer<typeof BookingQuery>): BookingListItemDto[] {
  requirePerm(actor, 'room.view');
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q.q) {
    where.push('b.search_text LIKE ?');
    params.push(`%${normalizeSearch(q.q)}%`);
  }
  if (q.status === 'active') where.push("b.status IN ('hold','confirmed','checked_in')");
  else if (q.status && q.status !== 'debt') {
    where.push('b.status = ?');
    params.push(q.status);
  }
  const zone = tz(ctx);
  if (q.from) {
    where.push('COALESCE(b.check_out_at, b.check_out_plan) > ?');
    params.push(dayTimeToMs(q.from, '00:00', zone));
  }
  if (q.to) {
    where.push('COALESCE(b.check_in_at, b.check_in_plan) < ?');
    params.push(dayTimeToMs(addDays(q.to, 1), '00:00', zone));
  }
  const rows = ctx.db.all<Row>(
    `SELECT b.*, r.name AS room_name FROM bookings b LEFT JOIN rooms r ON r.id = b.room_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY COALESCE(b.check_in_at, b.check_in_plan) DESC LIMIT ?`,
    ...params,
    q.status === 'debt' ? 5000 : q.limit,
  );
  const items = rows.map((b) => listItem(ctx, b));
  return q.status === 'debt' ? items.filter((i) => i.status === 'checked_out' && i.balance > 0).slice(0, q.limit) : items;
}

// ---------- tạo đặt phòng
function insertBooking(
  ctx: AppContext,
  actor: Actor,
  i: z.infer<typeof BookingInput>,
  status: 'hold' | 'confirmed',
): string {
  const now = ctx.now();
  if (i.checkOutPlan <= i.checkInPlan) throw badRequest('Giờ trả phải sau giờ nhận');
  if (i.checkOutPlan <= now) throw badRequest('Giờ trả phòng đã qua');
  const t = loadType(ctx, i.roomTypeId);
  if (i.adults + i.children > t.max_guests) throw badRequest(`Loại phòng này tối đa ${t.max_guests} khách`);
  if (i.roomId) {
    const r = loadRoom(ctx, i.roomId);
    if (r.type_id !== t.id) throw badRequest('Phòng không thuộc loại phòng đã chọn');
    assertRoomFree(ctx, r.id, i.checkInPlan, i.checkOutPlan, null);
  }
  assertTypeCapacity(ctx, t.id, i.checkInPlan, i.checkOutPlan, null);
  const policy = getPolicy(ctx);
  const day = shopDay(ctx);
  const id = uuidv7();
  const code = genCode('DP', day, nextDailySeq(ctx, 'booking', day));
  const holdUntil = status === 'hold' ? now + (i.holdMinutes ?? policy.holdMinutes) * 60_000 : null;
  ctx.db.run(
    `INSERT INTO bookings(id, code, client_key, status, hold_until, source, room_type_id, room_id, rate_type, rate_json, policy_json,
       check_in_plan, check_out_plan, adults, children, guest_name, guest_phone, search_text, note, created_by, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, code, i.clientKey, status, holdUntil, i.source, t.id, i.roomId, i.rateType, JSON.stringify(rateFromType(t)), JSON.stringify(policy),
    i.checkInPlan, i.checkOutPlan, i.adults, i.children, i.guestName, i.guestPhone, searchText({ code, guestName: i.guestName, guestPhone: i.guestPhone }), i.note, actor.userId, now, now,
  );
  ctx.audit(actor, 'booking.create', 'booking', id, { code, status, roomId: i.roomId, typeId: t.id, checkInPlan: i.checkInPlan, checkOutPlan: i.checkOutPlan, rateType: i.rateType });
  refreshSearch(ctx, id);
  return id;
}

/** Đặt phòng: giữ chỗ có hạn (hold) hoặc xác nhận; có cọc thì tự xác nhận (BR-03). Gửi lại cùng clientKey không tạo trùng (BR-14). */
export function createBooking(ctx: AppContext, actor: Actor, i: z.infer<typeof BookingInput>): BookingDto {
  requirePerm(actor, 'booking.create');
  if (i.deposit) requirePerm(actor, 'payment.collect');
  const existing = ctx.db.get<Row>('SELECT id FROM bookings WHERE client_key = ?', i.clientKey);
  if (existing) return getBooking(ctx, existing.id);
  let id = '';
  ctx.db.tx(() => {
    id = insertBooking(ctx, actor, i, i.hold && !i.deposit ? 'hold' : 'confirmed');
    if (i.deposit) recordPayment(ctx, actor, id, { clientKey: `${i.clientKey}:dep`, kind: 'deposit', method: i.deposit.method, amount: i.deposit.amount, note: '' });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

function replaceGuests(ctx: AppContext, actor: Actor, bookingId: string, guests: z.infer<typeof GuestInput>[]): void {
  ctx.db.run('DELETE FROM booking_guests WHERE booking_id = ?', bookingId);
  const hasPrimary = guests.some((g) => g.primary);
  guests.forEach((g, k) => insertGuest(ctx, actor, bookingId, { ...g, primary: hasPrimary ? g.primary : k === 0 }));
}

function insertGuest(ctx: AppContext, actor: Actor, bookingId: string, g: z.infer<typeof GuestInput>): void {
  ctx.db.run(
    'INSERT INTO booking_guests(id, booking_id, full_name, phone, id_type, id_no, dob, gender, nationality, address, is_primary, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    uuidv7(), bookingId, g.fullName, g.phone, g.idType, g.idNo, g.dob, g.gender, g.nationality, g.address, g.primary, actor.userId, ctx.now(),
  );
}

/** Nhận phòng: phân phòng (nếu chưa), ghi thông tin khách theo quy định, phòng phải sạch & trống (BR-05/BR-12). */
function doCheckin(ctx: AppContext, actor: Actor, id: string, roomId: string | null, guests: z.infer<typeof GuestInput>[]): void {
  const now = ctx.now();
  const b = loadBooking(ctx, id);
  if (b.status === 'checked_in') throw conflict('ALREADY_IN', 'Khách đã nhận phòng');
  if (b.status !== 'confirmed' && b.status !== 'hold') throw conflict('BAD_STATUS', 'Đặt phòng không ở trạng thái chờ nhận phòng');
  const rid = roomId ?? b.room_id;
  if (!rid) throw badRequest('Chọn phòng để nhận khách');
  const room = loadRoom(ctx, rid);
  const t = rateOf(b);
  if (room.type_id !== b.room_type_id && rid !== b.room_id) throw badRequest('Phòng không thuộc loại phòng đã đặt (dùng Đổi phòng nếu muốn đổi loại)');
  assertRoomReady(room);
  const policy = getPolicy(ctx);
  if (b.adults + b.children > (ctx.db.get<Row>('SELECT max_guests FROM room_types WHERE id = ?', b.room_type_id)?.max_guests ?? 99)) throw badRequest('Vượt số khách tối đa của loại phòng');
  if (policy.requireIdAtCheckin) {
    const p = guests.find((g) => g.primary) ?? guests[0]!;
    if (!p.idNo) throw badRequest('Nhập số giấy tờ của khách chính (theo quy định lưu trú)');
  }
  // Nhận sớm hơn kế hoạch: khoảng chiếm phòng bắt đầu từ bây giờ → kiểm tra lại trùng.
  const end = Math.max(b.check_out_plan, now + 60_000);
  assertRoomFree(ctx, rid, Math.min(now, b.check_in_plan), end, id);
  if (now < b.check_in_plan) assertTypeCapacity(ctx, b.room_type_id, now, end, id);
  ctx.db.run(
    "UPDATE bookings SET status = 'checked_in', room_id = ?, check_in_at = ?, check_out_plan = ?, hold_until = NULL, updated_at = ? WHERE id = ?",
    rid, now, end, now, id,
  );
  replaceGuests(ctx, actor, id, guests);
  ctx.db.run('INSERT INTO booking_rooms(id, booking_id, room_id, from_at, reason, user_id) VALUES (?,?,?,?,?,?)', uuidv7(), id, rid, now, '', actor.userId);
  refreshSearch(ctx, id);
  ctx.audit(actor, 'stay.checkin', 'booking', id, { roomId: rid, guests: guests.length, typeName: t.typeName });
}

export function checkin(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CheckinInput>): BookingDto {
  requirePerm(actor, 'stay.checkin');
  ctx.db.tx(() => doCheckin(ctx, actor, id, i.roomId, i.guests));
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

/** Khách vãng lai: tạo đặt phòng từ bây giờ và nhận phòng ngay trong một thao tác (BR-05). */
export function walkin(ctx: AppContext, actor: Actor, i: z.infer<typeof WalkinInput>): BookingDto {
  requirePerm(actor, 'booking.create');
  requirePerm(actor, 'stay.checkin');
  if (i.deposit) requirePerm(actor, 'payment.collect');
  const existing = ctx.db.get<Row>('SELECT id FROM bookings WHERE client_key = ?', i.clientKey);
  if (existing) return getBooking(ctx, existing.id);
  let id = '';
  ctx.db.tx(() => {
    const room = loadRoom(ctx, i.roomId);
    assertRoomReady(room);
    id = insertBooking(ctx, actor, { ...i, checkInPlan: ctx.now(), source: 'walkin', hold: false }, 'confirmed');
    doCheckin(ctx, actor, id, i.roomId, i.guests);
    if (i.deposit) recordPayment(ctx, actor, id, { clientKey: `${i.clientKey}:dep`, kind: 'deposit', method: i.deposit.method, amount: i.deposit.amount, note: '' });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

/** Xác nhận giữ chỗ (giữ chỗ đã hết hạn thì kiểm tra lại phòng trống). */
export function confirm(ctx: AppContext, actor: Actor, id: string): BookingDto {
  requirePerm(actor, 'booking.edit');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    if (b.status !== 'hold') throw conflict('BAD_STATUS', 'Chỉ xác nhận được đặt phòng đang giữ chỗ');
    if (b.room_id) assertRoomFree(ctx, b.room_id, b.check_in_plan, b.check_out_plan, id);
    assertTypeCapacity(ctx, b.room_type_id, b.check_in_plan, b.check_out_plan, id);
    ctx.db.run("UPDATE bookings SET status = 'confirmed', hold_until = NULL, updated_at = ? WHERE id = ?", ctx.now(), id);
    ctx.audit(actor, 'booking.confirm', 'booking', id, null);
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

/** Đổi ngày / gia hạn: chống trùng với đặt phòng khác của cùng phòng và cùng loại (BR-09). */
export function changeDates(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof DatesInput>): BookingDto {
  requirePerm(actor, 'booking.edit');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    const now = ctx.now();
    let inPlan = b.check_in_plan;
    if (b.status === 'checked_in') {
      if (i.checkOutPlan <= now) throw badRequest('Giờ trả mới phải sau hiện tại');
    } else if (b.status === 'hold' || b.status === 'confirmed') {
      inPlan = i.checkInPlan ?? b.check_in_plan;
      if (i.checkOutPlan <= now) throw badRequest('Giờ trả phòng đã qua');
    } else throw conflict('BAD_STATUS', 'Đặt phòng đã kết thúc, không đổi ngày được');
    if (i.checkOutPlan <= inPlan) throw badRequest('Giờ trả phải sau giờ nhận');
    const s = b.check_in_at ?? inPlan;
    const e = b.status === 'checked_in' ? Math.max(i.checkOutPlan, now) : i.checkOutPlan;
    if (b.room_id) assertRoomFree(ctx, b.room_id, s, e, id);
    assertTypeCapacity(ctx, b.room_type_id, s, e, id);
    ctx.db.run('UPDATE bookings SET check_in_plan = ?, check_out_plan = ?, updated_at = ? WHERE id = ?', inPlan, i.checkOutPlan, now, id);
    ctx.audit(actor, b.status === 'checked_in' ? 'stay.extend' : 'booking.dates', 'booking', id, {
      from: { in: b.check_in_plan, out: b.check_out_plan },
      to: { in: inPlan, out: i.checkOutPlan },
      reason: i.reason,
    });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

/**
 * Đổi phòng (BR-10). Chưa nhận: xếp lại phòng. Đang ở: phòng mới phải sạch, trống tới giờ trả; phòng cũ
 * chuyển "bẩn"; lịch sử từng phòng giữ ở booking_rooms. applyNewRate: áp giá loại phòng mới cho cả lượt ở,
 * không thì giữ giá đã chốt (nâng hạng miễn phí / đổi do sự cố phòng).
 */
export function moveRoom(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof MoveInput>): BookingDto {
  requirePerm(actor, 'booking.edit');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    const now = ctx.now();
    if (!['hold', 'confirmed', 'checked_in'].includes(b.status)) throw conflict('BAD_STATUS', 'Đặt phòng đã kết thúc, không đổi phòng được');
    if (b.room_id === i.roomId) throw badRequest('Khách đang ở phòng này');
    const room = loadRoom(ctx, i.roomId);
    const inHouse = b.status === 'checked_in';
    const s = inHouse ? now : b.check_in_plan;
    const e = inHouse ? Math.max(b.check_out_plan, now + 60_000) : b.check_out_plan;
    if (inHouse) assertRoomReady(room);
    else if (room.maintenance) throw conflict('ROOM_MAINTENANCE', 'Phòng đang bảo trì');
    assertRoomFree(ctx, room.id, s, e, id);
    if (room.type_id !== b.room_type_id) assertTypeCapacity(ctx, room.type_id, s, e, id);
    const newType = loadType(ctx, room.type_id);
    const rateJson = i.applyNewRate ? JSON.stringify(rateFromType(newType)) : b.rate_json;
    ctx.db.run('UPDATE bookings SET room_id = ?, room_type_id = ?, rate_json = ?, updated_at = ? WHERE id = ?', room.id, room.type_id, rateJson, now, id);
    if (inHouse) {
      ctx.db.run('UPDATE booking_rooms SET to_at = ? WHERE booking_id = ? AND to_at IS NULL', now, id);
      ctx.db.run('INSERT INTO booking_rooms(id, booking_id, room_id, from_at, reason, user_id) VALUES (?,?,?,?,?,?)', uuidv7(), id, room.id, now, i.reason, actor.userId);
      ctx.db.run("UPDATE rooms SET housekeeping = 'dirty', updated_at = ? WHERE id = ?", now, b.room_id);
    }
    refreshSearch(ctx, id);
    ctx.audit(actor, 'booking.move', 'booking', id, { from: b.room_id, to: room.id, reason: i.reason, applyNewRate: i.applyNewRate });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

/** Giá thỏa thuận / đổi cách tính (giờ, qua đêm, ngày): cần quyền và lý do (BR-15). */
export function setRate(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof RateInput>): BookingDto {
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    if (!['hold', 'confirmed', 'checked_in'].includes(b.status)) throw conflict('BAD_STATUS', 'Đặt phòng đã kết thúc');
    const old = rateOf(b);
    const priceChanged = old.hourFirst !== i.hourFirst || old.hourNext !== i.hourNext || old.overnight !== i.overnight || old.daily !== i.daily || old.extraGuestFee !== i.extraGuestFee;
    if (priceChanged) requirePerm(actor, 'price.override');
    else requirePerm(actor, 'booking.edit');
    const rate: RateSnapshot = { ...old, hourFirst: i.hourFirst, hourNext: i.hourNext, overnight: i.overnight, daily: i.daily, extraGuestFee: i.extraGuestFee };
    ctx.db.run('UPDATE bookings SET rate_type = ?, rate_json = ?, updated_at = ? WHERE id = ?', i.rateType, JSON.stringify(rate), ctx.now(), id);
    ctx.audit(actor, 'booking.rate', 'booking', id, { from: { type: b.rate_type, ...old }, to: { type: i.rateType, ...rate }, reason: i.reason });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

/** Giảm giá cả lượt ở: cần quyền price.override, có lý do, không vượt tổng tiền (BR-15). */
export function setDiscount(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof DiscountInput>): BookingDto {
  requirePerm(actor, 'price.override');
  if (i.amount > 0 && i.reason.length < 2) throw badRequest('Nhập lý do giảm giá');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    if (!['hold', 'confirmed', 'checked_in'].includes(b.status)) throw conflict('BAD_STATUS', 'Đặt phòng đã kết thúc');
    const bill = computeBill(ctx, { ...b, discount: 0 });
    if (i.amount > bill.roomTotal + bill.serviceTotal) throw badRequest('Giảm giá vượt quá tổng tiền');
    ctx.db.run('UPDATE bookings SET discount = ?, discount_reason = ?, updated_at = ? WHERE id = ?', i.amount, i.reason, ctx.now(), id);
    ctx.audit(actor, 'booking.discount', 'booking', id, { from: b.discount, to: i.amount, reason: i.reason });
  });
  ctx.notify('bookings');
  return getBooking(ctx, id);
}

export function addGuest(ctx: AppContext, actor: Actor, id: string, g: z.infer<typeof AddGuestInput>): BookingDto {
  requirePerm(actor, 'booking.edit');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    if (!['hold', 'confirmed', 'checked_in'].includes(b.status)) throw conflict('BAD_STATUS', 'Đặt phòng đã kết thúc');
    const count = (ctx.db.get<Row>('SELECT COUNT(*) AS n FROM booking_guests WHERE booking_id = ?', id)!.n as number) + 1;
    const max = ctx.db.get<Row>('SELECT max_guests FROM room_types WHERE id = ?', b.room_type_id)?.max_guests ?? 99;
    if (count > max) throw badRequest(`Loại phòng này tối đa ${max} khách`);
    insertGuest(ctx, actor, id, { ...g, primary: count === 1 });
    // Số người lớn theo số khách đã khai (phụ thu thêm khách tính theo số này).
    if (count > b.adults + b.children) ctx.db.run('UPDATE bookings SET adults = adults + 1, updated_at = ? WHERE id = ?', ctx.now(), id);
    refreshSearch(ctx, id);
    ctx.audit(actor, 'stay.add_guest', 'booking', id, { fullName: g.fullName });
  });
  ctx.notify('bookings');
  return getBooking(ctx, id);
}

/** Dịch vụ phát sinh: minibar, giặt là, ăn uống, hư hỏng… giá chốt lúc ghi. Gửi lại cùng clientKey không ghi trùng (BR-11/BR-14). */
export function addCharges(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ChargeInput>): BookingDto {
  requirePerm(actor, 'charge.add');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    if (ctx.db.get('SELECT 1 FROM booking_charges WHERE booking_id = ? AND client_key = ?', id, i.clientKey)) return;
    if (b.status !== 'checked_in') throw conflict('BAD_STATUS', 'Chỉ ghi dịch vụ cho khách đang ở');
    const now = ctx.now();
    for (const l of i.lines) {
      let name = l.name;
      let price = l.unitPrice ?? 0;
      let kind = l.kind;
      if (l.itemId) {
        const it = ctx.db.get<Row>('SELECT * FROM catalog_items WHERE id = ? AND active = 1', l.itemId);
        if (!it) throw badRequest('Dịch vụ không tồn tại');
        name = it.name;
        kind = it.kind;
        if (l.unitPrice !== undefined && l.unitPrice !== it.price) requirePerm(actor, 'price.override');
        price = l.unitPrice ?? it.price;
      } else {
        if (!name) throw badRequest('Nhập tên dịch vụ');
        if (l.unitPrice === undefined) throw badRequest('Nhập đơn giá');
        // Dòng tự nhập giá: chỉ ghi hư hỏng / mất đồ không cần quyền sửa giá.
        if (kind !== 'damage') requirePerm(actor, 'price.override');
      }
      ctx.db.run(
        'INSERT INTO booking_charges(id, booking_id, client_key, item_id, kind, name, unit_price, qty, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        uuidv7(), id, i.clientKey, l.itemId, kind, name, price, l.qty, l.note, actor.userId, now,
      );
    }
    ctx.audit(actor, 'charge.add', 'booking', id, { lines: i.lines.length });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}

/** Hủy dòng dịch vụ: cần quyền và lý do, giữ lại dòng đã hủy để tra cứu (BR-11). */
export function voidCharge(ctx: AppContext, actor: Actor, chargeId: string, i: z.infer<typeof VoidInput>): BookingDto {
  requirePerm(actor, 'charge.void');
  let bookingId = '';
  ctx.db.tx(() => {
    const c = ctx.db.get<Row>('SELECT * FROM booking_charges WHERE id = ?', chargeId);
    if (!c) throw notFound('Dòng dịch vụ');
    bookingId = c.booking_id;
    if (c.voided) return;
    const b = loadBooking(ctx, c.booking_id);
    if (b.status !== 'checked_in') throw conflict('BAD_STATUS', 'Hóa đơn đã chốt, điều chỉnh bằng chứng từ điều chỉnh');
    ctx.db.run('UPDATE booking_charges SET voided = 1, void_reason = ?, voided_by = ?, voided_at = ? WHERE id = ?', i.reason, actor.userId, ctx.now(), chargeId);
    ctx.audit(actor, 'charge.void', 'booking', c.booking_id, { chargeId, name: c.name, amount: c.unit_price * c.qty, reason: i.reason });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, bookingId);
}

/**
 * Hủy đặt phòng hoặc đánh dấu không đến (no-show) (BR-13). Hoàn một phần / toàn bộ cọc cần quyền
 * payment.refund; phần cọc giữ lại thành hóa đơn phí hủy.
 */
export function cancel(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CancelInput>): BookingDto {
  requirePerm(actor, 'booking.cancel');
  if (i.refundAmount > 0) requirePerm(actor, 'payment.refund');
  ctx.db.tx(() => {
    const b = loadBooking(ctx, id);
    if (b.status === 'cancelled' || b.status === 'no_show') return;
    if (b.status !== 'hold' && b.status !== 'confirmed') throw conflict('BAD_STATUS', 'Khách đã nhận phòng, không hủy được (dùng trả phòng)');
    const now = ctx.now();
    if (i.noShow && now < b.check_in_plan) throw conflict('TOO_EARLY', 'Chưa tới giờ nhận phòng, chưa đánh dấu không đến được');
    const paid = paidOf(ctx, id);
    if (i.refundAmount > paid) throw badRequest('Số hoàn vượt số đã thu');
    if (i.refundAmount > 0) recordPayment(ctx, actor, id, { clientKey: `cancel:${id}`, kind: 'refund', method: i.refundMethod, amount: i.refundAmount, note: i.reason });
    const kept = paid - i.refundAmount;
    const status = i.noShow ? 'no_show' : 'cancelled';
    ctx.db.run('UPDATE bookings SET status = ?, cancel_reason = ?, hold_until = NULL, updated_at = ? WHERE id = ?', status, i.reason, now, id);
    if (kept > 0) {
      const day = shopDay(ctx);
      const label = i.noShow ? 'Phí không đến (giữ cọc)' : 'Phí hủy đặt phòng (giữ cọc)';
      ctx.db.run(
        'INSERT INTO invoices(id, booking_id, code, kind, lines_json, room_amount, total, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
        uuidv7(), id, genCode('HD', day, nextDailySeq(ctx, 'invoice', day)), 'forfeit',
        JSON.stringify([{ kind: 'room', label, qty: 1, unitPrice: kept, amount: kept }]), kept, kept, i.reason, actor.userId, now,
      );
    }
    ctx.audit(actor, i.noShow ? 'booking.no_show' : 'booking.cancel', 'booking', id, { reason: i.reason, refund: i.refundAmount, kept });
  });
  ctx.notify('bookings', 'rooms');
  return getBooking(ctx, id);
}
