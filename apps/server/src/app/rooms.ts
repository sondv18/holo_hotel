// SPDX-License-Identifier: GPL-3.0-or-later
// Tầng/khu, loại phòng & bảng giá, phòng, trạng thái dọn phòng / bảo trì, sơ đồ phòng, lịch đặt phòng,
// phòng trống theo khoảng thời gian.
import type { z } from 'zod';
import {
  addDays,
  dayTimeToMs,
  localDay,
  type AreaDto,
  type AreaInput,
  type AvailabilityDto,
  type CalendarDto,
  type HousekeepingInput,
  type MaintenanceInput,
  type MapRoomDto,
  type RoomDto,
  type RoomInput,
  type RoomMapDto,
  type RoomStatus,
  type RoomTypeDto,
  type RoomTypeInput,
} from '@hotel/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getShop, shopDay } from './shop.ts';
import { activeRoomCount, maxConcurrent, occupying } from './common.ts';
import { computeBill } from './bill.ts';

const areaDto = (r: Row): AreaDto => ({ id: r.id, name: r.name, sort: r.sort, active: !!r.active });
export const typeDto = (r: Row): RoomTypeDto => ({
  id: r.id,
  name: r.name,
  capacity: r.capacity,
  maxGuests: r.max_guests,
  hourFirst: r.hour_first,
  hourNext: r.hour_next,
  overnight: r.overnight,
  daily: r.daily,
  extraGuestFee: r.extra_guest_fee,
  note: r.note,
  sort: r.sort,
  active: !!r.active,
});
const roomDto = (r: Row): RoomDto => ({
  id: r.id,
  areaId: r.area_id,
  typeId: r.type_id,
  name: r.name,
  note: r.note,
  sort: r.sort,
  active: !!r.active,
  housekeeping: r.housekeeping,
  maintenance: !!r.maintenance,
  maintenanceNote: r.maintenance_note,
});

export const tz = (ctx: AppContext) => getShop(ctx).timezone || undefined;

// ---------- tầng / khu
export function listAreas(ctx: AppContext): AreaDto[] {
  return ctx.db.all<Row>('SELECT * FROM areas ORDER BY active DESC, sort, name COLLATE NOCASE').map(areaDto);
}

export function saveArea(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof AreaInput>): AreaDto {
  requirePerm(actor, 'venue.manage');
  const now = ctx.now();
  const aid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      if (!ctx.db.run('UPDATE areas SET name=?, sort=?, active=?, updated_at=? WHERE id=?', i.name, i.sort, i.active, now, id).changes) throw notFound('Khu vực');
    } else {
      ctx.db.run('INSERT INTO areas(id, name, sort, active, created_at, updated_at) VALUES (?,?,?,?,?,?)', aid, i.name, i.sort, i.active, now, now);
    }
    ctx.audit(actor, id ? 'area.update' : 'area.create', 'area', aid, i);
  });
  ctx.notify('rooms');
  return areaDto(ctx.db.get<Row>('SELECT * FROM areas WHERE id = ?', aid)!);
}

// ---------- loại phòng
export function listTypes(ctx: AppContext): RoomTypeDto[] {
  return ctx.db.all<Row>('SELECT * FROM room_types ORDER BY active DESC, sort, name COLLATE NOCASE').map(typeDto);
}

/** Đổi bảng giá chỉ áp dụng cho đặt phòng mới; đặt phòng đã có giữ giá đã chốt (BR-18). */
export function saveType(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof RoomTypeInput>): RoomTypeDto {
  requirePerm(actor, 'venue.manage');
  if (i.maxGuests < i.capacity) throw badRequest('Số khách tối đa phải lớn hơn hoặc bằng số khách tiêu chuẩn');
  const now = ctx.now();
  const tid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const r = ctx.db.run(
        'UPDATE room_types SET name=?, capacity=?, max_guests=?, hour_first=?, hour_next=?, overnight=?, daily=?, extra_guest_fee=?, note=?, sort=?, active=?, updated_at=? WHERE id=?',
        i.name, i.capacity, i.maxGuests, i.hourFirst, i.hourNext, i.overnight, i.daily, i.extraGuestFee, i.note, i.sort, i.active, now, id,
      );
      if (!r.changes) throw notFound('Loại phòng');
    } else {
      ctx.db.run(
        'INSERT INTO room_types(id, name, capacity, max_guests, hour_first, hour_next, overnight, daily, extra_guest_fee, note, sort, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        tid, i.name, i.capacity, i.maxGuests, i.hourFirst, i.hourNext, i.overnight, i.daily, i.extraGuestFee, i.note, i.sort, i.active, now, now,
      );
    }
    ctx.audit(actor, id ? 'room_type.update' : 'room_type.create', 'room_type', tid, i);
  });
  ctx.notify('rooms');
  return typeDto(ctx.db.get<Row>('SELECT * FROM room_types WHERE id = ?', tid)!);
}

// ---------- phòng
export function listRooms(ctx: AppContext): RoomDto[] {
  return ctx.db.all<Row>('SELECT * FROM rooms ORDER BY active DESC, sort, name COLLATE NOCASE').map(roomDto);
}

export function saveRoom(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof RoomInput>): RoomDto {
  requirePerm(actor, 'venue.manage');
  if (!ctx.db.get('SELECT 1 FROM areas WHERE id = ?', i.areaId)) throw badRequest('Khu vực không tồn tại');
  if (!ctx.db.get('SELECT 1 FROM room_types WHERE id = ?', i.typeId)) throw badRequest('Loại phòng không tồn tại');
  const now = ctx.now();
  const rid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const cur = ctx.db.get<Row>('SELECT * FROM rooms WHERE id = ?', id);
      if (!cur) throw notFound('Phòng');
      // Đổi loại / ngừng dùng phòng đang có đặt phòng sẽ làm sai lịch → chặn.
      if ((cur.type_id !== i.typeId || !i.active) && occupying(ctx, 'room', id, now, Number.MAX_SAFE_INTEGER, null).length) {
        throw conflict('ROOM_HAS_BOOKINGS', 'Phòng đang có khách hoặc đặt phòng, chưa đổi loại / ngừng dùng được');
      }
      ctx.db.run('UPDATE rooms SET area_id=?, type_id=?, name=?, note=?, sort=?, active=?, updated_at=? WHERE id=?', i.areaId, i.typeId, i.name, i.note, i.sort, i.active, now, id);
    } else {
      ctx.db.run('INSERT INTO rooms(id, area_id, type_id, name, note, sort, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)', rid, i.areaId, i.typeId, i.name, i.note, i.sort, i.active, now, now);
    }
    ctx.audit(actor, id ? 'room.update' : 'room.create', 'room', rid, i);
  });
  ctx.notify('rooms');
  return roomDto(ctx.db.get<Row>('SELECT * FROM rooms WHERE id = ?', rid)!);
}

const inHouseOf = (ctx: AppContext, roomId: string) => ctx.db.get<Row>("SELECT * FROM bookings WHERE room_id = ? AND status = 'checked_in' LIMIT 1", roomId);

/** Buồng phòng xác nhận sạch / bẩn (BR-12). Phòng đang có khách vẫn đánh dấu được (dọn hằng ngày). */
export function setHousekeeping(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof HousekeepingInput>): RoomDto {
  requirePerm(actor, 'housekeeping.update');
  ctx.db.tx(() => {
    const r = ctx.db.get<Row>('SELECT * FROM rooms WHERE id = ?', id);
    if (!r) throw notFound('Phòng');
    ctx.db.run('UPDATE rooms SET housekeeping = ?, updated_at = ? WHERE id = ?', i.status, ctx.now(), id);
    ctx.audit(actor, 'room.housekeeping', 'room', id, { from: r.housekeeping, to: i.status, note: i.note });
  });
  ctx.notify('rooms');
  return roomDto(ctx.db.get<Row>('SELECT * FROM rooms WHERE id = ?', id)!);
}

/** Bật/tắt bảo trì. Không bảo trì phòng đang có khách. */
export function setMaintenance(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof MaintenanceInput>): RoomDto {
  requirePerm(actor, 'housekeeping.update');
  ctx.db.tx(() => {
    const r = ctx.db.get<Row>('SELECT * FROM rooms WHERE id = ?', id);
    if (!r) throw notFound('Phòng');
    if (i.on && inHouseOf(ctx, id)) throw conflict('ROOM_OCCUPIED', 'Phòng đang có khách, chưa chuyển bảo trì được');
    if (i.on && !i.note) throw badRequest('Nhập lý do bảo trì');
    ctx.db.run('UPDATE rooms SET maintenance = ?, maintenance_note = ?, updated_at = ? WHERE id = ?', i.on, i.on ? i.note : '', ctx.now(), id);
    ctx.audit(actor, 'room.maintenance', 'room', id, i);
  });
  ctx.notify('rooms');
  return roomDto(ctx.db.get<Row>('SELECT * FROM rooms WHERE id = ?', id)!);
}

// ---------- sơ đồ phòng
export function roomMap(ctx: AppContext): RoomMapDto {
  const now = ctx.now();
  const zone = tz(ctx);
  const today = shopDay(ctx);
  const dayEnd = dayTimeToMs(addDays(today, 1), '00:00', zone);
  const areas = ctx.db.all<Row>('SELECT * FROM areas WHERE active = 1 ORDER BY sort, name COLLATE NOCASE');
  const rooms = ctx.db.all<Row>('SELECT r.*, t.name AS type_name, t.capacity FROM rooms r JOIN room_types t ON t.id = r.type_id WHERE r.active = 1 ORDER BY r.sort, r.name COLLATE NOCASE');
  const inHouse = new Map<string, Row>();
  for (const b of ctx.db.all<Row>("SELECT * FROM bookings WHERE status = 'checked_in' AND room_id IS NOT NULL")) inHouse.set(b.room_id, b);
  const arrivals = new Map<string, Row>();
  for (const b of ctx.db.all<Row>(
    "SELECT * FROM bookings WHERE room_id IS NOT NULL AND (status = 'confirmed' OR (status = 'hold' AND hold_until > ?)) AND check_in_plan < ? AND check_out_plan > ? ORDER BY check_in_plan",
    now,
    dayEnd,
    now,
  )) {
    if (!arrivals.has(b.room_id)) arrivals.set(b.room_id, b);
  }
  const counts: Record<RoomStatus, number> = { free: 0, arriving: 0, occupied: 0, due_out: 0, overdue: 0, dirty: 0, maintenance: 0 };
  const result = areas.map((a) => ({
    id: a.id,
    name: a.name,
    rooms: rooms
      .filter((r) => r.area_id === a.id)
      .map((r): MapRoomDto => {
        const b = inHouse.get(r.id);
        const arr = arrivals.get(r.id);
        let status: RoomStatus;
        if (b) status = b.check_out_plan < now ? 'overdue' : localDay(b.check_out_plan, zone) <= today ? 'due_out' : 'occupied';
        else if (r.maintenance) status = 'maintenance';
        else if (r.housekeeping === 'dirty') status = 'dirty';
        else if (arr) status = 'arriving';
        else status = 'free';
        counts[status]++;
        return {
          id: r.id,
          name: r.name,
          typeId: r.type_id,
          typeName: r.type_name,
          capacity: r.capacity,
          status,
          housekeeping: r.housekeeping,
          maintenance: !!r.maintenance,
          maintenanceNote: r.maintenance_note,
          stay: b
            ? { bookingId: b.id, code: b.code, guestName: b.guest_name, checkInAt: b.check_in_at, checkOutPlan: b.check_out_plan, rateType: b.rate_type, balance: computeBill(ctx, b).balance }
            : null,
          arrival: arr ? { bookingId: arr.id, code: arr.code, guestName: arr.guest_name, checkInPlan: arr.check_in_plan } : null,
        };
      }),
  }));
  return { areas: result, counts };
}

// ---------- lịch đặt phòng (timeline phòng × ngày)
export function calendar(ctx: AppContext, from: string, days: number): CalendarDto {
  const zone = tz(ctx);
  const start = dayTimeToMs(from, '00:00', zone);
  const end = dayTimeToMs(addDays(from, days), '00:00', zone);
  const now = ctx.now();
  const rooms = ctx.db.all<Row>(
    `SELECT r.id, r.name, r.type_id, r.maintenance, t.name AS type_name, a.name AS area_name FROM rooms r
     JOIN room_types t ON t.id = r.type_id JOIN areas a ON a.id = r.area_id
     WHERE r.active = 1 ORDER BY a.sort, a.name, r.sort, r.name COLLATE NOCASE`,
  );
  const bookings = ctx.db.all<Row>(
    `SELECT b.*, COALESCE(b.check_out_at, CASE WHEN b.status = 'checked_in' THEN MAX(b.check_out_plan, ?) ELSE b.check_out_plan END) AS e,
            COALESCE(b.check_in_at, b.check_in_plan) AS s
     FROM bookings b WHERE b.status NOT IN ('cancelled','no_show')
       AND COALESCE(b.check_in_at, b.check_in_plan) < ?
       AND COALESCE(b.check_out_at, CASE WHEN b.status = 'checked_in' THEN MAX(b.check_out_plan, ?) ELSE b.check_out_plan END) > ?
     ORDER BY s`,
    now,
    end,
    now,
    start,
  );
  return {
    from: start,
    to: end,
    days: Array.from({ length: days }, (_, k) => addDays(from, k)),
    rooms: rooms.map((r) => ({ id: r.id, name: r.name, typeId: r.type_id, typeName: r.type_name, areaName: r.area_name, maintenance: !!r.maintenance })),
    bookings: bookings.map((b) => ({
      id: b.id,
      code: b.code,
      roomId: b.room_id,
      roomTypeId: b.room_type_id,
      guestName: b.guest_name,
      status: b.status,
      holdExpired: b.status === 'hold' && (b.hold_until ?? 0) <= now,
      start: b.s,
      end: b.e,
    })),
  };
}

/** Phòng trống theo loại trong [s, e) (dùng ở form đặt phòng). */
export function availability(ctx: AppContext, s: number, e: number, excludeId: string | null): AvailabilityDto {
  if (e <= s) throw badRequest('Giờ trả phải sau giờ nhận');
  const types = ctx.db.all<Row>('SELECT * FROM room_types WHERE active = 1 ORDER BY sort, name COLLATE NOCASE');
  return {
    types: types.map((t) => {
      const total = activeRoomCount(ctx, t.id);
      const used = maxConcurrent(occupying(ctx, 'type', t.id, s, e, excludeId), s, e);
      const rooms = ctx.db.all<Row>('SELECT * FROM rooms WHERE type_id = ? AND active = 1 ORDER BY sort, name COLLATE NOCASE', t.id);
      const freeRooms = rooms
        .filter((r) => occupying(ctx, 'room', r.id, s, e, excludeId).length === 0)
        .map((r) => ({ id: r.id, name: r.name, housekeeping: r.housekeeping, maintenance: !!r.maintenance }));
      return { typeId: t.id, typeName: t.name, total, free: Math.max(0, total - used), freeRooms };
    }),
  };
}
