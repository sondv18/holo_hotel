// SPDX-License-Identifier: GPL-3.0-or-later
// Excel đơn hàng hằng ngày: tùy chọn sao lưu trong Cài đặt, mặc định bật, giữ 5 bản gần nhất.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../apps/server/src/core/context.ts';
import { exportOrdersExcel, ordersExcelDir, runDailyOrdersExcel } from '../apps/server/src/app/ordersExcel.ts';
import { dayTimeToMs, type BookingDto } from '../packages/shared/src/index.ts';
import { Client, makeApp, setupOwner } from './helpers.ts';

const TZ = 'Asia/Ho_Chi_Minh';
const D = '2026-12-16';
const at = (hm: string, day = D) => dayTimeToMs(day, hm, TZ);
// exceljs là phụ thuộc của apps/server, nạp từ đó để đọc lại file đã xuất.
const ExcelJS = createRequire(new URL('../apps/server/package.json', import.meta.url))('exceljs') as typeof import('exceljs');

let clock = 0;
let app: FastifyInstance;
let ctx: AppContext;
let c: Client;
let typeId: string;
let r101: string;
let r102: string;
let cokeId: string;
let dir: string;
let keySeq = 0;
const key = () => `xl-key-${++keySeq}-xxxxxxxx`;
const prevDir = process.env.HT_BACKUP_DIR;

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hotel-xl-'));
  process.env.HT_BACKUP_DIR = dir;
  clock = at('09:00');
  ({ app, ctx } = await makeApp(() => clock));
  c = await setupOwner(app);
  await c.ok('PUT', '/shop', { name: 'Khách sạn Thử', timezone: TZ });
  const area = await c.ok<{ id: string }>('POST', '/areas', { name: 'Tầng 1' });
  typeId = (await c.ok<{ id: string }>('POST', '/room-types', { name: 'Phòng đôi', capacity: 2, maxGuests: 3, hourFirst: 80000, hourNext: 30000, overnight: 250000, daily: 400000 })).id;
  r101 = (await c.ok<{ id: string }>('POST', '/rooms', { areaId: area.id, typeId, name: '101' })).id;
  r102 = (await c.ok<{ id: string }>('POST', '/rooms', { areaId: area.id, typeId, name: '102' })).id;
  cokeId = (await c.ok<{ id: string }>('POST', '/catalog', { name: 'Coca', kind: 'minibar', price: 15000 })).id;
});
afterEach(async () => {
  await app.close();
  if (prevDir === undefined) delete process.env.HT_BACKUP_DIR;
  else process.env.HT_BACKUP_DIR = prevDir;
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Một ngày: phòng 101 ở theo giờ 10:00–12:00 (cọc 100k, 2 Coca), phòng 102 đặt rồi hủy không cọc. */
async function oneDay(): Promise<BookingDto> {
  const b = await c.ok<BookingDto>('POST', '/bookings', {
    clientKey: key(),
    roomTypeId: typeId,
    roomId: r101,
    rateType: 'hour',
    checkInPlan: at('10:00'),
    checkOutPlan: at('12:00'),
    guestName: 'Nguyễn Văn An',
    deposit: { method: 'cash', amount: 100000 },
  });
  const other = await c.ok<BookingDto>('POST', '/bookings', {
    clientKey: key(),
    roomTypeId: typeId,
    roomId: r102,
    rateType: 'day',
    checkInPlan: at('14:00'),
    checkOutPlan: at('12:00', '2026-12-17'),
    guestName: 'Trần Thị Bình',
  });
  await c.ok('POST', `/bookings/${other.id}/cancel`, { reason: 'Khách đổi lịch' });
  clock = at('10:00');
  await c.ok('POST', `/bookings/${b.id}/checkin`, { guests: [{ fullName: 'Nguyễn Văn An', idNo: '001090000001', idType: 'cccd' }] });
  await c.ok('POST', `/bookings/${b.id}/charges`, { clientKey: key(), lines: [{ itemId: cokeId, qty: 2 }] });
  clock = at('12:00');
  const pre = await c.ok<BookingDto>('GET', `/bookings/${b.id}`);
  return c.ok<BookingDto>('POST', `/bookings/${b.id}/checkout`, { clientKey: key(), payments: [{ method: 'transfer', amount: pre.bill.total - 100000 }] });
}

describe('Excel đơn hàng hằng ngày', () => {
  it('mặc định bật; hôm nay chưa xuất, qua ngày thì xuất đúng 1 file có hóa đơn, chi tiết, thu chi; chạy lại không xuất trùng', async () => {
    expect((await c.ok('GET', '/backups/orders-excel')).enabled).toBe(true);
    const out = await oneDay();
    expect(await runDailyOrdersExcel(ctx)).toEqual([]); // ngày đang bán chưa xuất
    clock = at('09:00', '2026-12-17');
    expect(await runDailyOrdersExcel(ctx)).toEqual([`DonHang_${D}.xlsx`]);
    expect(await runDailyOrdersExcel(ctx)).toEqual([]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(ordersExcelDir(ctx), `DonHang_${D}.xlsx`));
    const table = (name: string) => {
      const ws = wb.getWorksheet(name)!;
      const head = (ws.getRow(1).values as unknown[]).slice(1) as string[];
      return { ws, rows: ws.getSheetValues().slice(2).map((r) => Object.fromEntries(head.map((h, i) => [h, (r as unknown[])[i + 1]]))) };
    };
    const inv = table('Hóa đơn');
    expect(inv.rows.map((r) => [r['Loại'], r['Trạng thái'], r['Phòng'], r['Tổng tiền'], r['Ghi chú / lý do'] ?? null])).toEqual([
      ['Hủy đặt phòng', 'Đã hủy', '102', 0, 'Khách đổi lịch'],
      ['Trả phòng', 'Đã thu', '101', out.bill.total, null],
    ]);
    expect(inv.rows[1]!['Dịch vụ']).toBe(30000);
    expect(inv.rows[1]!['Đã thu']).toBe(out.bill.total);
    expect(inv.rows[1]!['Số hóa đơn']).toBe(out.invoice!.code);
    expect(inv.ws.getRow(3).getCell(15).numFmt).toBe('#,##0');
    // Giờ treo tường của cơ sở (12:00), không phụ thuộc múi giờ của máy chạy test
    expect(inv.ws.getRow(3).getCell(2).numFmt).toBe('hh:mm dd/mm/yyyy');
    expect((inv.rows[1]!['Thời điểm'] as Date).toISOString()).toBe('2026-12-16T12:00:00.000Z');
    const det = table('Chi tiết');
    expect(det.rows.filter((r) => r['Loại'] === 'Dịch vụ').map((r) => [r['Nội dung'], r['Số lượng'], r['Thành tiền']])).toEqual([['Coca', 2, 30000]]);
    expect(det.rows.filter((r) => r['Loại'] === 'Tiền phòng').reduce((n, r) => n + (r['Thành tiền'] as number), 0)).toBe(out.bill.roomTotal);
    const pays = table('Thu chi');
    expect(pays.rows.map((r) => [r['Loại'], r['Hình thức'], r['Số tiền']])).toEqual([
      ['Đặt cọc', 'Tiền mặt', 100000],
      ['Thu tiền', 'Chuyển khoản', out.bill.total - 100000],
    ]);
  });

  it('API liệt kê và tải về; quản lý không có quyền; tên file lạ bị chặn', async () => {
    await oneDay();
    clock = at('09:00', '2026-12-17');
    await runDailyOrdersExcel(ctx);
    await c.login('owner', 'owner12345');
    const list = await c.ok('GET', '/backups/orders-excel');
    expect(list.keep).toBe(5);
    expect(list.items.map((f: { name: string }) => f.name)).toEqual([`DonHang_${D}.xlsx`]);
    const dl = await c.req('GET', `/backups/orders-excel/DonHang_${D}.xlsx/download`);
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toContain('spreadsheetml');
    expect((await c.req('GET', '/backups/orders-excel/..%2Fhotel.db/download')).statusCode).toBe(422);
    expect((await c.req('GET', '/backups/orders-excel/DonHang_2020-01-01.xlsx/download')).statusCode).toBe(404);
    await c.ok('POST', '/users', { username: 'quanly', fullName: 'Quản lý', role: 'manager', password: 'matkhau123' });
    const m = new Client(app);
    await m.login('quanly', 'matkhau123');
    expect((await m.req('GET', '/backups/orders-excel')).statusCode).toBe(403);
    expect((await m.req('PUT', '/backups/orders-excel', { enabled: false })).statusCode).toBe(403);
  });

  it('giữ 5 bản gần nhất, không xóa file khác', async () => {
    await oneDay();
    const xdir = ordersExcelDir(ctx);
    for (let d = 1; d <= 6; d++) fs.writeFileSync(path.join(xdir, `DonHang_2026-12-0${d}.xlsx`), 'x');
    fs.writeFileSync(path.join(xdir, 'ghi-chu.txt'), 'không phải file Excel đơn, không được xóa');
    expect(await exportOrdersExcel(ctx, D)).toBe(`DonHang_${D}.xlsx`);
    expect(fs.readdirSync(xdir).filter((f) => f.startsWith('DonHang_')).sort()).toEqual([
      'DonHang_2026-12-03.xlsx',
      'DonHang_2026-12-04.xlsx',
      'DonHang_2026-12-05.xlsx',
      'DonHang_2026-12-06.xlsx',
      `DonHang_${D}.xlsx`,
    ]);
    expect(fs.existsSync(path.join(xdir, 'ghi-chu.txt'))).toBe(true);
  });

  it('máy tắt nhiều ngày: xuất bù, ngày không có đơn không tạo file; tắt tùy chọn thì không xuất', async () => {
    expect(await exportOrdersExcel(ctx, D)).toBeNull();
    await oneDay();
    clock = at('09:00', '2026-12-20');
    expect(await runDailyOrdersExcel(ctx)).toEqual([`DonHang_${D}.xlsx`]);
    expect(ctx.getMeta('orders_excel_last_day')).toBe('2026-12-19');

    await c.login('owner', 'owner12345');
    expect((await c.ok('PUT', '/backups/orders-excel', { enabled: false })).enabled).toBe(false);
    expect((await c.ok('GET', '/backups/orders-excel')).enabled).toBe(false);
    fs.rmSync(path.join(ordersExcelDir(ctx), `DonHang_${D}.xlsx`));
    ctx.setMeta('orders_excel_last_day', '');
    expect(await runDailyOrdersExcel(ctx)).toEqual([]);
    expect(fs.readdirSync(ordersExcelDir(ctx))).toEqual([]);
  });
});
