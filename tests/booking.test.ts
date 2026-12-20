// SPDX-License-Identifier: GPL-3.0-or-later
// Lõi đặt phòng + lưu trú, test đặt tên theo mã quy tắc BR ở docs/02-dac-ta.md mục 14.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { BookingDto, DashboardDto, ReportDto, RoomMapDto, ShiftDto } from '../packages/shared/src/index.ts';
import { dayTimeToMs } from '../packages/shared/src/index.ts';
import { Client, makeApp, setupOwner } from './helpers.ts';

const TZ = 'Asia/Ho_Chi_Minh';
const at = (day: string, hm: string) => dayTimeToMs(day, hm, TZ);
const D0 = '2026-12-16';
const D1 = '2026-12-17';
const D2 = '2026-12-18';
const D3 = '2026-12-19';

let clock = 0;
let app: FastifyInstance;
let c: Client;
let typeId: string;
let vipId: string;
let r101: string;
let r102: string;
let r201: string;
let cokeId: string;
let keySeq = 0;
const key = () => `test-key-${++keySeq}-xxxxxxxx`;

const guest = (name = 'Nguyễn Văn An', idNo = '001090000001') => ({ fullName: name, idNo, idType: 'cccd', phone: '0900000001' });

beforeEach(async () => {
  clock = at(D0, '10:00');
  ({ app } = await makeApp(() => clock));
  c = await setupOwner(app);
  await c.ok('PUT', '/shop', { name: 'Khách sạn Thử', timezone: TZ });
  const area = await c.ok<{ id: string }>('POST', '/areas', { name: 'Tầng 1' });
  typeId = (await c.ok<{ id: string }>('POST', '/room-types', { name: 'Phòng đôi', capacity: 2, maxGuests: 3, hourFirst: 80000, hourNext: 30000, overnight: 250000, daily: 400000, extraGuestFee: 100000 })).id;
  vipId = (await c.ok<{ id: string }>('POST', '/room-types', { name: 'VIP', capacity: 2, maxGuests: 4, hourFirst: 150000, hourNext: 50000, overnight: 500000, daily: 800000 })).id;
  r101 = (await c.ok<{ id: string }>('POST', '/rooms', { areaId: area.id, typeId, name: '101' })).id;
  r102 = (await c.ok<{ id: string }>('POST', '/rooms', { areaId: area.id, typeId, name: '102' })).id;
  r201 = (await c.ok<{ id: string }>('POST', '/rooms', { areaId: area.id, typeId: vipId, name: '201' })).id;
  cokeId = (await c.ok<{ id: string }>('POST', '/catalog', { name: 'Coca', kind: 'minibar', price: 15000 })).id;
});
afterEach(() => app.close());

function book(extra: Record<string, unknown> = {}) {
  return c.req('POST', '/bookings', {
    clientKey: key(),
    roomTypeId: typeId,
    roomId: r101,
    rateType: 'day',
    checkInPlan: at(D0, '14:00'),
    checkOutPlan: at(D2, '12:00'),
    guestName: 'Nguyễn Văn An',
    guestPhone: '0900000001',
    ...extra,
  });
}
async function bookOk(extra: Record<string, unknown> = {}): Promise<BookingDto> {
  const r = await book(extra);
  if (r.statusCode !== 200) throw new Error(r.body);
  return r.json();
}
async function staff(username: string, role: string): Promise<Client> {
  await c.ok('POST', '/users', { username, fullName: username, role, password: 'matkhau123' });
  const s = new Client(app);
  await s.login(username, 'matkhau123');
  return s;
}

describe('đặt phòng & chống trùng', () => {
  it('BR-01 cùng phòng, khoảng thời gian giao nhau thì chặn (409); nối tiếp nhau thì được', async () => {
    await bookOk();
    const dup = await book({ checkInPlan: at(D1, '14:00'), checkOutPlan: at(D3, '12:00') });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().code).toBe('ROOM_BOOKED');
    // trả 12:00 ngày D2, khách sau nhận 14:00 cùng ngày: hợp lệ
    expect((await book({ checkInPlan: at(D2, '14:00'), checkOutPlan: at(D3, '12:00') })).statusCode).toBe(200);
  });

  it('BR-02 đặt theo loại chưa xếp phòng: không vượt số phòng của loại', async () => {
    await bookOk({ roomId: null });
    await bookOk({ roomId: null });
    const third = await book({ roomId: null });
    expect(third.statusCode).toBe(409);
    expect(third.json().code).toBe('NO_AVAILABILITY');
    // phòng cụ thể cũng không còn vì 2 đặt phòng chưa xếp đã giữ hết loại
    expect((await book({ roomId: r102 })).statusCode).toBe(409);
  });

  it('BR-03 giữ chỗ có hạn: hết hạn tự nhả phòng; nhận cọc thì tự xác nhận', async () => {
    const h = await bookOk({ hold: true, holdMinutes: 30 });
    expect(h.status).toBe('hold');
    expect((await book()).statusCode).toBe(409);
    clock += 31 * 60_000;
    const other = await bookOk();
    expect(other.status).toBe('confirmed');
    const h2 = await bookOk({ roomId: r102, hold: true });
    const after = await c.ok<BookingDto>('POST', `/bookings/${h2.id}/payments`, { clientKey: key(), method: 'transfer', amount: 200000 });
    expect(after.status).toBe('confirmed');
    expect(after.payments[0]!.kind).toBe('deposit');
  });

  it('BR-14 gửi lại cùng clientKey không tạo đặt phòng / khoản thu trùng', async () => {
    const k = key();
    const a = await bookOk({ clientKey: k, deposit: { method: 'cash', amount: 300000 } });
    const b = await bookOk({ clientKey: k, deposit: { method: 'cash', amount: 300000 } });
    expect(b.id).toBe(a.id);
    expect(b.payments).toHaveLength(1);
    const pk = key();
    await c.ok('POST', `/bookings/${a.id}/payments`, { clientKey: pk, method: 'cash', amount: 100000 });
    const again = await c.ok<BookingDto>('POST', `/bookings/${a.id}/payments`, { clientKey: pk, method: 'cash', amount: 100000 });
    expect(again.bill.paid).toBe(400000);
  });

  it('BR-18 đổi bảng giá không ảnh hưởng đặt phòng đã có', async () => {
    const b = await bookOk();
    await c.ok('PUT', `/room-types/${typeId}`, { name: 'Phòng đôi', capacity: 2, maxGuests: 3, daily: 999000 });
    const again = await c.ok<BookingDto>('GET', `/bookings/${b.id}`);
    expect(again.rate.daily).toBe(400000);
    expect(again.bill.roomTotal).toBe(800000);
  });
});

describe('nhận phòng, lưu trú, trả phòng', () => {
  it('BR-05 nhận phòng cần giấy tờ khách chính; BR-06 trả phòng chốt hóa đơn và phòng chuyển bẩn', async () => {
    const b = await bookOk({ deposit: { method: 'cash', amount: 300000 } });
    clock = at(D0, '14:05');
    const noId = await c.req('POST', `/bookings/${b.id}/checkin`, { guests: [{ fullName: 'An' }] });
    expect(noId.statusCode).toBe(422);
    const inn = await c.ok<BookingDto>('POST', `/bookings/${b.id}/checkin`, { guests: [guest(), guest('Trần Thị Bình', '001090000002')] });
    expect(inn.status).toBe('checked_in');
    expect(inn.guests).toHaveLength(2);
    expect(inn.guests[0]!.primary).toBe(true);
    let map = await c.ok<RoomMapDto>('GET', '/map');
    expect(map.areas[0]!.rooms.find((r) => r.id === r101)!.status).toBe('occupied');

    clock = at(D2, '11:30');
    const out = await c.ok<BookingDto>('POST', `/bookings/${b.id}/checkout`, { clientKey: key(), payments: [{ method: 'cash', amount: 600000 }] });
    expect(out.status).toBe('checked_out');
    expect(out.bill.total).toBe(800000);
    expect(out.bill.balance).toBe(0);
    expect(out.invoice?.status).toBe('paid');
    // tiền mặt đưa 600k, còn phải trả 500k: chỉ ghi 500k (thối 100k)
    expect(out.payments.filter((p) => p.kind === 'payment')[0]!.amount).toBe(500000);
    map = await c.ok<RoomMapDto>('GET', '/map');
    expect(map.areas[0]!.rooms.find((r) => r.id === r101)!.status).toBe('dirty');
  });

  it('BR-12 phòng bẩn / bảo trì không nhận khách; buồng phòng xác nhận sạch thì nhận được', async () => {
    await c.ok('POST', `/rooms/${r101}/housekeeping`, { status: 'dirty' });
    const w = { clientKey: key(), roomTypeId: typeId, roomId: r101, rateType: 'hour', checkOutPlan: at(D0, '13:00'), guestName: 'Khách lẻ', guests: [guest()] };
    const dirty = await c.req('POST', '/walkin', w);
    expect(dirty.statusCode).toBe(409);
    expect(dirty.json().code).toBe('ROOM_DIRTY');
    const hk = await staff('buongphong', 'housekeeper');
    await hk.ok('POST', `/rooms/${r101}/housekeeping`, { status: 'clean' });
    await hk.ok('POST', `/rooms/${r102}/maintenance`, { on: true, note: 'Hỏng điều hòa' });
    expect((await c.req('POST', '/walkin', { ...w, clientKey: key(), roomId: r102 })).json().code).toBe('ROOM_MAINTENANCE');
    const ok = await c.ok<BookingDto>('POST', '/walkin', w);
    expect(ok.status).toBe('checked_in');
    expect(ok.source).toBe('walkin');
    // phòng đang có khách thì không chuyển bảo trì được
    expect((await hk.req('POST', `/rooms/${r101}/maintenance`, { on: true, note: 'x' })).statusCode).toBe(409);
  });

  it('BR-09 gia hạn chống trùng với đặt phòng kế tiếp của cùng phòng', async () => {
    const b = await bookOk({ checkOutPlan: at(D1, '12:00') });
    await bookOk({ checkInPlan: at(D1, '14:00'), checkOutPlan: at(D2, '12:00') });
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    const ext = await c.req('POST', `/bookings/${b.id}/dates`, { checkOutPlan: at(D2, '12:00'), reason: 'Khách ở thêm' });
    expect(ext.statusCode).toBe(409);
    const ok = await c.ok<BookingDto>('POST', `/bookings/${b.id}/dates`, { checkOutPlan: at(D1, '13:00'), reason: 'Trả muộn 1 giờ' });
    expect(ok.checkOutPlan).toBe(at(D1, '13:00'));
  });

  it('BR-10 đổi phòng khi đang ở: giữ lịch sử, phòng cũ bẩn, chọn giữ giá hay áp giá mới', async () => {
    const b = await bookOk();
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    clock = at(D0, '20:00');
    const moved = await c.ok<BookingDto>('POST', `/bookings/${b.id}/move`, { roomId: r201, reason: 'Điều hòa hỏng', applyNewRate: false });
    expect(moved.roomId).toBe(r201);
    expect(moved.rate.daily).toBe(400000); // giữ giá cũ
    expect(moved.roomHistory).toHaveLength(2);
    expect(moved.roomHistory[0]!.toAt).toBe(at(D0, '20:00'));
    const rooms = await c.ok<{ id: string; housekeeping: string }[]>('GET', '/rooms');
    expect(rooms.find((r) => r.id === r101)!.housekeeping).toBe('dirty');
    // phòng cũ giờ trống cho khách khác (từ hiện tại)
    expect((await book({ roomId: r101, checkInPlan: at(D1, '14:00'), checkOutPlan: at(D2, '12:00') })).statusCode).toBe(200);
  });

  it('BR-11 dịch vụ phát sinh chốt giá; hủy dòng cần quyền và lý do', async () => {
    const b = await bookOk();
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    const ck = key();
    await c.ok('POST', `/bookings/${b.id}/charges`, { clientKey: ck, lines: [{ itemId: cokeId, qty: 2 }, { kind: 'damage', name: 'Vỡ cốc', unitPrice: 50000, qty: 1 }] });
    const again = await c.ok<BookingDto>('POST', `/bookings/${b.id}/charges`, { clientKey: ck, lines: [{ itemId: cokeId, qty: 2 }] });
    expect(again.charges).toHaveLength(2);
    expect(again.bill.serviceTotal).toBe(80000);
    const le = await staff('letan', 'receptionist');
    const cup = again.charges.find((x) => x.name === 'Vỡ cốc')!;
    expect((await le.req('POST', `/charges/${cup.id}/void`, { reason: 'Nhầm' })).statusCode).toBe(403);
    expect((await c.req('POST', `/charges/${cup.id}/void`, { reason: '' })).statusCode).toBe(422);
    const v = await c.ok<BookingDto>('POST', `/charges/${cup.id}/void`, { reason: 'Ghi nhầm phòng' });
    expect(v.bill.serviceTotal).toBe(30000);
    expect(v.charges.find((x) => x.id === cup.id)!.voided).toBe(true);
    // lễ tân không tự nhập giá cho dòng thường
    expect((await le.req('POST', `/bookings/${b.id}/charges`, { clientKey: key(), lines: [{ kind: 'service', name: 'Thuê xe', unitPrice: 1, qty: 1 }] })).statusCode).toBe(403);
  });

  it('BR-13 hủy giữ một phần cọc thành phí hủy; no-show chỉ sau giờ nhận', async () => {
    const b = await bookOk({ deposit: { method: 'transfer', amount: 400000 } });
    expect((await c.req('POST', `/bookings/${b.id}/cancel`, { reason: 'Không đến', noShow: true })).json().code).toBe('TOO_EARLY');
    const le = await staff('letan2', 'receptionist');
    expect((await le.req('POST', `/bookings/${b.id}/cancel`, { reason: 'Khách đổi kế hoạch', refundAmount: 200000 })).statusCode).toBe(403);
    const x = await c.ok<BookingDto>('POST', `/bookings/${b.id}/cancel`, { reason: 'Khách đổi kế hoạch', refundAmount: 200000, refundMethod: 'transfer' });
    expect(x.status).toBe('cancelled');
    expect(x.invoice?.kind).toBe('forfeit');
    expect(x.invoice?.total).toBe(200000);
    // phòng được nhả
    expect((await book()).statusCode).toBe(200);
    const n = await bookOk({ roomId: r102 });
    clock = at(D0, '18:00');
    expect((await c.ok<BookingDto>('POST', `/bookings/${n.id}/cancel`, { reason: 'Không đến', noShow: true })).status).toBe('no_show');
  });

  it('BR-15 giảm giá / giá thỏa thuận cần quyền và lý do, ghi nhật ký', async () => {
    const b = await bookOk();
    const le = await staff('letan3', 'receptionist');
    expect((await le.req('POST', `/bookings/${b.id}/discount`, { amount: 50000, reason: 'Khách quen' })).statusCode).toBe(403);
    expect((await c.req('POST', `/bookings/${b.id}/discount`, { amount: 50000, reason: '' })).statusCode).toBe(422);
    const d = await c.ok<BookingDto>('POST', `/bookings/${b.id}/discount`, { amount: 50000, reason: 'Khách quen' });
    expect(d.bill.total).toBe(750000);
    const r = await c.ok<BookingDto>('POST', `/bookings/${b.id}/rate`, { rateType: 'day', hourFirst: 80000, hourNext: 30000, overnight: 250000, daily: 350000, extraGuestFee: 100000, reason: 'Giá hợp đồng công ty' });
    expect(r.bill.roomTotal).toBe(700000);
    const log = await c.ok<{ action: string; userName: string }[]>('GET', `/audit?entityId=${b.id}`);
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(['booking.discount', 'booking.rate', 'booking.create']));
  });

  it('BR-16 thiếu tiền: lễ tân không ghi nợ được, quản lý ghi nợ có lý do; thu nợ sau; thừa cọc thì hoàn', async () => {
    const b = await bookOk();
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    clock = at(D2, '11:00');
    const le = await staff('letan4', 'receptionist');
    expect((await le.req('POST', `/bookings/${b.id}/checkout`, { clientKey: key(), payments: [{ method: 'cash', amount: 500000 }] })).statusCode).toBe(422);
    expect((await le.req('POST', `/bookings/${b.id}/checkout`, { clientKey: key(), payments: [], allowDebt: true, debtReason: 'Công ty trả sau' })).statusCode).toBe(403);
    const out = await c.ok<BookingDto>('POST', `/bookings/${b.id}/checkout`, { clientKey: key(), payments: [{ method: 'cash', amount: 500000 }], allowDebt: true, debtReason: 'Công ty trả sau' });
    expect(out.invoice?.status).toBe('debt');
    expect(out.invoice?.debt).toBe(300000);
    const debts = await c.ok<unknown[]>('GET', '/bookings?status=debt');
    expect(debts).toHaveLength(1);
    expect((await c.req('POST', `/bookings/${b.id}/payments`, { clientKey: key(), method: 'transfer', amount: 400000 })).statusCode).toBe(422);
    const paid = await c.ok<BookingDto>('POST', `/bookings/${b.id}/payments`, { clientKey: key(), method: 'transfer', amount: 300000 });
    expect(paid.invoice?.status).toBe('paid');

    // khách cọc dư rời sớm: hoàn phần thừa khi trả phòng
    const b2 = await bookOk({ roomId: r102, rateType: 'hour', checkInPlan: at(D2, '12:00'), checkOutPlan: at(D2, '15:00'), deposit: { method: 'cash', amount: 300000 } });
    clock = at(D2, '12:00');
    await c.ok('POST', `/bookings/${b2.id}/checkin`, { guests: [guest()] });
    clock = at(D2, '13:00');
    const o2 = await c.ok<BookingDto>('POST', `/bookings/${b2.id}/checkout`, { clientKey: key() });
    expect(o2.bill.total).toBe(80000);
    expect(o2.payments.find((p) => p.kind === 'refund')!.amount).toBe(220000);
    expect(o2.bill.balance).toBe(0);
  });

  it('BR-17 hóa đơn đã chốt không sửa dòng; điều chỉnh bằng chứng từ liên kết', async () => {
    const b = await bookOk();
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    const withCoke = await c.ok<BookingDto>('POST', `/bookings/${b.id}/charges`, { clientKey: key(), lines: [{ itemId: cokeId, qty: 1 }] });
    clock = at(D2, '11:00');
    const out = await c.ok<BookingDto>('POST', `/bookings/${b.id}/checkout`, { clientKey: key(), payments: [{ method: 'cash', amount: 815000 }] });
    expect((await c.req('POST', `/charges/${withCoke.charges[0]!.id}/void`, { reason: 'Khách không dùng' })).statusCode).toBe(409);
    const adj = await c.ok<BookingDto>('POST', `/invoices/${out.invoice!.id}/adjust`, { amount: -15000, reason: 'Khách không dùng minibar' });
    expect(adj.bill.total).toBe(800000);
    expect(adj.bill.balance).toBe(-15000);
    expect(adj.invoice?.adjustments).toHaveLength(1);
  });

  it('BR-14 trả phòng gửi lại cùng clientKey không ghi trùng tiền', async () => {
    const b = await bookOk();
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    clock = at(D2, '11:00');
    const k = key();
    await c.ok('POST', `/bookings/${b.id}/checkout`, { clientKey: k, payments: [{ method: 'cash', amount: 800000 }] });
    const again = await c.ok<BookingDto>('POST', `/bookings/${b.id}/checkout`, { clientKey: k, payments: [{ method: 'cash', amount: 800000 }] });
    expect(again.bill.paid).toBe(800000);
  });

  it('BR-20 khách ở quá giờ trả vẫn chiếm phòng và hiện quá giờ', async () => {
    const b = await bookOk({ checkOutPlan: at(D1, '12:00') });
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    clock = at(D1, '15:00');
    const map = await c.ok<RoomMapDto>('GET', '/map');
    expect(map.areas[0]!.rooms.find((r) => r.id === r101)!.status).toBe('overdue');
    expect((await book({ checkInPlan: at(D1, '15:00'), checkOutPlan: at(D2, '12:00') })).statusCode).toBe(409);
    // tiền tính tới hiện tại: 1 đêm + trả muộn 15:00 (30%)
    const now = await c.ok<BookingDto>('GET', `/bookings/${b.id}`);
    expect(now.bill.roomTotal).toBe(400000 + 120000);
  });
});

describe('múi giờ cho giao diện', () => {
  it('/setup/status trả múi giờ của cơ sở (giao diện tính giờ nhận / trả theo múi giờ này)', async () => {
    const st = (await app.inject({ method: 'GET', url: '/api/v1/setup/status' })).json() as { timezone: string };
    expect(st.timezone).toBe(TZ);
    await c.ok('PUT', '/shop', { name: 'Khách sạn Thử', timezone: 'Asia/Tokyo' });
    expect(((await app.inject({ method: 'GET', url: '/api/v1/setup/status' })).json() as { timezone: string }).timezone).toBe('Asia/Tokyo');
  });
});

describe('ca lễ tân, báo cáo, phân quyền', () => {
  it('BR-19 đóng ca đối soát tiền mặt; lệch phải ghi lý do', async () => {
    const le = await staff('letan5', 'receptionist');
    await le.ok('POST', '/shifts/open', { openingCash: 1000000 });
    const b = (await le.req('POST', '/bookings', { clientKey: key(), roomTypeId: typeId, roomId: r101, checkInPlan: at(D0, '14:00'), checkOutPlan: at(D1, '12:00'), guestName: 'A', deposit: { method: 'cash', amount: 200000 } })).json() as BookingDto;
    await le.ok('POST', `/bookings/${b.id}/payments`, { clientKey: key(), method: 'transfer', amount: 100000 });
    const cur = (await le.ok<{ shift: ShiftDto }>('GET', '/shifts/current')).shift;
    expect(cur.expectedCash).toBe(1200000);
    expect(cur.byMethod.transfer).toBe(100000);
    expect((await le.req('POST', '/shifts/close', { countedCash: 1150000 })).statusCode).toBe(422);
    const closed = await le.ok<ShiftDto>('POST', '/shifts/close', { countedCash: 1150000, note: 'Thối nhầm cho khách' });
    expect(closed.diff).toBe(-50000);
  });

  it('lễ tân tự mở / đóng ca qua đúng các API màn Ca lễ tân gọi; không xem được báo cáo kỳ', async () => {
    const le = await staff('letan6', 'receptionist');
    // màn Ca lễ tân gọi /shifts/current và /shifts ngay khi mở
    expect((await le.ok<{ shift: ShiftDto | null }>('GET', '/shifts/current')).shift).toBeNull();
    expect(await le.ok<ShiftDto[]>('GET', '/shifts')).toEqual([]);
    const opened = await le.ok<ShiftDto>('POST', '/shifts/open', { openingCash: 500000 });
    expect(opened.closedAt).toBeNull();
    // bấm mở lần nữa: trả lại đúng ca đang mở, không tạo ca thứ hai
    expect((await le.ok<ShiftDto>('POST', '/shifts/open', { openingCash: 0 })).id).toBe(opened.id);
    const list = await le.ok<ShiftDto[]>('GET', '/shifts');
    expect(list.map((x) => x.id)).toEqual([opened.id]);
    const closed = await le.ok<ShiftDto>('POST', '/shifts/close', { countedCash: 500000 });
    expect(closed.diff).toBe(0);
    expect((await le.ok<{ shift: ShiftDto | null }>('GET', '/shifts/current')).shift).toBeNull();
    // tab Báo cáo kỳ không hiện cho lễ tân vì máy chủ chặn
    expect((await le.req('GET', `/reports/summary?from=${D0}&to=${D1}`)).statusCode).toBe(403);
  });

  it('báo cáo công suất, ADR, doanh thu; tổng quan hôm nay; xuất CSV', async () => {
    const b = await bookOk();
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] });
    const dash = await c.ok<DashboardDto>('GET', '/dashboard');
    expect(dash.inHouse).toBe(1);
    expect(dash.roomsTotal).toBe(3);
    clock = at(D2, '11:00');
    await c.ok('POST', `/bookings/${b.id}/checkout`, { clientKey: key(), payments: [{ method: 'card', amount: 800000 }] });
    const rep = await c.ok<ReportDto>('GET', `/reports/summary?from=${D0}&to=${D2}`);
    expect(rep.roomNightsSold).toBe(2);
    expect(rep.roomNightsAvailable).toBe(9);
    expect(rep.adr).toBe(400000);
    expect(rep.roomRevenue).toBe(800000);
    expect(rep.byMethod.card).toBe(800000);
    const csv = await c.req('GET', `/reports/payments.csv?from=${D0}&to=${D2}`);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body).toContain(b.code);
    const exp = await c.req('GET', '/bookings/export?q=an');
    expect(exp.body).toContain('Nguyễn Văn An');
  });

  it('BR-21 phân quyền: buồng phòng không thu tiền, không đặt phòng; kế toán không trả phòng', async () => {
    const b = await bookOk();
    const hk = await staff('buongphong2', 'housekeeper');
    expect((await hk.req('POST', `/bookings/${b.id}/payments`, { clientKey: key(), method: 'cash', amount: 1000 })).statusCode).toBe(403);
    expect((await hk.req('POST', '/bookings', { clientKey: key(), roomTypeId: typeId, checkInPlan: at(D1, '14:00'), checkOutPlan: at(D2, '12:00'), guestName: 'X' })).statusCode).toBe(403);
    const kt = await staff('ketoan', 'accountant');
    expect((await kt.req('POST', `/bookings/${b.id}/checkin`, { guests: [guest()] })).statusCode).toBe(403);
    expect((await kt.req('GET', `/reports/summary?from=${D0}&to=${D1}`)).statusCode).toBe(200);
  });

  it('tìm kiếm theo tên không dấu, số giấy tờ, mã đặt phòng', async () => {
    const b = await bookOk();
    clock = at(D0, '14:00');
    await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [guest('Lê Thị Hoa', '079199912345')] });
    expect((await c.ok<unknown[]>('GET', '/bookings?q=nguyen van')).length).toBe(1);
    expect((await c.ok<unknown[]>('GET', '/bookings?q=079199912345')).length).toBe(1);
    expect((await c.ok<unknown[]>('GET', `/bookings?q=${b.code}`)).length).toBe(1);
    expect((await c.ok<unknown[]>('GET', '/bookings?status=checked_in')).length).toBe(1);
  });
});

describe('dữ liệu mẫu', () => {
  it('tạo dữ liệu mẫu khi chưa có phòng; đã có phòng thì từ chối', async () => {
    expect((await c.req('POST', '/demo/seed')).statusCode).toBe(409);
    const { app: a2 } = await makeApp(() => clock);
    const o = await setupOwner(a2);
    await o.ok('PUT', '/shop', { name: 'Mẫu', timezone: TZ });
    const r = await o.ok<{ rooms: number }>('POST', '/demo/seed');
    expect(r.rooms).toBe(14);
    const map = await o.ok<RoomMapDto>('GET', '/map');
    expect(map.counts.occupied + map.counts.due_out).toBe(3);
    expect(map.counts.maintenance).toBe(1);
    await a2.close();
  });
});
