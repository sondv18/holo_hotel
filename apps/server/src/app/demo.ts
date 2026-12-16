// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ liệu mẫu để dùng thử: 3 tầng, 4 loại phòng, 14 phòng, danh mục dịch vụ và vài đặt phòng.
// Chỉ chạy được khi chưa khai báo phòng nào (không ghi đè dữ liệu thật).
import { addDays, dayTimeToMs } from '@hotel/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { conflict } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { saveArea, saveRoom, saveType, tz } from './rooms.ts';
import { saveItem } from './catalog.ts';
import { cancel, checkin, createBooking } from './bookings.ts';
import { addCharges } from './bookings.ts';
import { shopDay } from './shop.ts';

export function seedDemo(ctx: AppContext, actor: Actor): { rooms: number; bookings: number } {
  requirePerm(actor, 'venue.manage');
  if (ctx.db.get('SELECT 1 FROM rooms LIMIT 1')) throw conflict('HAS_DATA', 'Đã có phòng, không tạo dữ liệu mẫu để tránh lẫn dữ liệu thật');
  const types = [
    saveType(ctx, actor, null, { name: 'Phòng đơn', capacity: 1, maxGuests: 2, hourFirst: 70000, hourNext: 20000, overnight: 200000, daily: 300000, extraGuestFee: 80000, note: '', sort: 1, active: true }),
    saveType(ctx, actor, null, { name: 'Phòng đôi', capacity: 2, maxGuests: 3, hourFirst: 90000, hourNext: 30000, overnight: 280000, daily: 450000, extraGuestFee: 100000, note: '', sort: 2, active: true }),
    saveType(ctx, actor, null, { name: 'Phòng gia đình', capacity: 4, maxGuests: 6, hourFirst: 150000, hourNext: 50000, overnight: 450000, daily: 700000, extraGuestFee: 120000, note: '', sort: 3, active: true }),
    saveType(ctx, actor, null, { name: 'VIP', capacity: 2, maxGuests: 3, hourFirst: 200000, hourNext: 70000, overnight: 600000, daily: 1000000, extraGuestFee: 150000, note: 'Bồn tắm, ban công', sort: 4, active: true }),
  ];
  const plan: [string, number[]][] = [
    ['Tầng 1', [0, 0, 1, 1, 1]],
    ['Tầng 2', [1, 1, 1, 2, 2]],
    ['Tầng 3', [2, 3, 3, 1]],
  ];
  const rooms: string[] = [];
  plan.forEach(([name, list], f) => {
    const a = saveArea(ctx, actor, null, { name, sort: f + 1, active: true });
    list.forEach((ti, k) => rooms.push(saveRoom(ctx, actor, null, { areaId: a.id, typeId: types[ti]!.id, name: `${f + 1}0${k + 1}`, note: '', sort: k, active: true }).id));
  });
  const items = [
    ['Nước suối', 'minibar', 'chai', 10000],
    ['Coca-Cola', 'minibar', 'lon', 15000],
    ['Bia lon', 'minibar', 'lon', 25000],
    ['Mì ly', 'minibar', 'ly', 15000],
    ['Giặt ủi', 'laundry', 'kg', 30000],
    ['Ăn sáng', 'food', 'suất', 50000],
    ['Thuê xe máy', 'service', 'ngày', 150000],
    ['Đưa đón sân bay', 'service', 'lượt', 250000],
  ] as const;
  const ids = items.map(([name, kind, unit, price], k) => saveItem(ctx, actor, null, { name, kind, unit, price, sort: k, active: true }).id);

  const zone = tz(ctx);
  const today = shopDay(ctx);
  const at = (d: number, hm: string) => dayTimeToMs(addDays(today, d), hm, zone);
  const now = ctx.now();
  const k = () => `demo-${uuidv7()}`;
  const g = (fullName: string, idNo: string) => ({ fullName, idNo, idType: 'cccd' as const, phone: '', dob: '', gender: '' as const, nationality: 'Việt Nam', address: '', primary: false });
  const base = { rateType: 'day' as const, adults: 2, children: 0, guestPhone: '0900000000', source: 'phone' as const, note: '', hold: false, deposit: null };
  let n = 0;
  // Khách đang ở (nhận từ hôm qua, trả ngày mai)
  const inHouse: [number, number, string][] = [
    [0, 2, 'Nguyễn Văn An'],
    [1, 5, 'Trần Thị Bình'],
    [2, 8, 'Lê Hoàng Cường'],
  ];
  for (const [ti, ri, name] of inHouse) {
    const b = createBooking(ctx, actor, { ...base, clientKey: k(), roomTypeId: types[ti === 0 ? 1 : ti === 1 ? 1 : 2]!.id, roomId: rooms[ri]!, checkInPlan: Math.min(now - 60_000, at(0, '00:00')), checkOutPlan: at(1, '12:00'), guestName: name });
    checkin(ctx, actor, b.id, { roomId: null, guests: [{ ...g(name, `0010900000${10 + n}`), primary: true }] });
    addCharges(ctx, actor, b.id, { clientKey: k(), lines: [{ itemId: ids[1]!, kind: 'minibar', name: '', qty: 2, note: '' }] });
    n++;
  }
  // Đặt phòng sắp đến hôm nay và ngày mai, một giữ chỗ, một đã hủy
  createBooking(ctx, actor, { ...base, clientKey: k(), roomTypeId: types[1]!.id, roomId: rooms[6]!, checkInPlan: Math.max(now + 3_600_000, at(0, '14:00')), checkOutPlan: at(2, '12:00'), guestName: 'Phạm Minh Đức', deposit: { method: 'transfer', amount: 300000 } });
  createBooking(ctx, actor, { ...base, clientKey: k(), roomTypeId: types[3]!.id, roomId: rooms[11]!, checkInPlan: at(1, '14:00'), checkOutPlan: at(3, '12:00'), guestName: 'Hoàng Thu Hà' });
  createBooking(ctx, actor, { ...base, clientKey: k(), roomTypeId: types[2]!.id, roomId: null, checkInPlan: at(2, '14:00'), checkOutPlan: at(4, '12:00'), guestName: 'Đoàn công ty Ánh Dương', adults: 4, hold: true, holdMinutes: 24 * 60 });
  const x = createBooking(ctx, actor, { ...base, clientKey: k(), roomTypeId: types[0]!.id, roomId: rooms[0]!, checkInPlan: at(3, '14:00'), checkOutPlan: at(4, '12:00'), guestName: 'Vũ Thanh Tâm' });
  cancel(ctx, actor, x.id, { reason: 'Khách đổi lịch', noShow: false, refundAmount: 0, refundMethod: 'cash' });
  // Một phòng chờ dọn, một phòng bảo trì
  ctx.db.run("UPDATE rooms SET housekeeping = 'dirty' WHERE id = ?", rooms[3]!);
  ctx.db.run("UPDATE rooms SET maintenance = 1, maintenance_note = 'Sửa vòi sen' WHERE id = ?", rooms[13]!);
  ctx.audit(actor, 'demo.seed', null, null, null);
  ctx.notify('rooms', 'bookings', 'catalog');
  return { rooms: rooms.length, bookings: n + 4 };
}
