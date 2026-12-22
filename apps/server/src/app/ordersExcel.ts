// SPDX-License-Identifier: GPL-3.0-or-later
// Xuất Excel danh sách đơn hằng ngày, cất cạnh bản sao lưu (tùy chọn trong Sao lưu, mặc định bật).
// File Excel đọc được bằng Excel/Google Sheets mà không cần phần mềm: phòng khi máy hỏng hoặc cần đối chiếu nhanh.
//
// KHUÔN CHUNG cho các app HOLO (mẫu: HOLO POS): phần riêng của từng ngành chỉ là hàm dailyOrderSheets() bên dưới
// (đơn là gì, cột nào). Phần còn lại (lịch xuất, tên file, giữ 5 bản, tải về) giữ nguyên.
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { addDays, dayTimeToMs, zoned, type PriceLine } from '@hotel/shared';
import type { AppContext } from '../core/context.ts';
import { backupOptions } from '../core/backup.ts';
import { badRequest, notFound } from '../core/errors.ts';
import type { Row } from '../db/database.ts';
import { getShop, shopDay } from './shop.ts';

const shopTz = (ctx: AppContext): string | undefined => getShop(ctx).timezone || undefined;

/** Số file Excel giữ lại. */
export const ORDERS_EXCEL_KEEP = 5;
/** Khi máy tắt nhiều ngày, lúc bật lại xuất bù tối đa từng này ngày gần nhất. */
const CATCH_UP_DAYS = ORDERS_EXCEL_KEEP;
const NAME_RE = /^DonHang_\d{4}-\d{2}-\d{2}\.xlsx$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface SheetColumn {
  key: string;
  header: string;
  type?: 'text' | 'money' | 'number' | 'datetime';
}
export interface Sheet {
  title: string;
  columns: SheetColumn[];
  rows: Record<string, string | number | null | undefined>[];
}

export function ordersExcelEnabled(ctx: AppContext): boolean {
  return ctx.getSetting<boolean>('backupOrdersExcel', true);
}

export function setOrdersExcelEnabled(ctx: AppContext, on: boolean): void {
  ctx.setSetting('backupOrdersExcel', on);
}

export function ordersExcelDir(ctx: AppContext): string {
  const d = path.join(backupOptions(ctx.opts.dataDir).dir, 'excel');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const fileName = (day: string) => `DonHang_${day}.xlsx`;

/** Ngày (yyyy-mm-dd) cách hôm nay `back` ngày theo múi giờ của cơ sở. */
function dayBefore(ctx: AppContext, back: number): string {
  return addDays(shopDay(ctx), -back);
}

const fill = (label: string, params?: Record<string, string | number>) => label.replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k] ?? ''));
const RATE: Record<string, string> = { hour: 'Theo giờ', overnight: 'Qua đêm', day: 'Theo ngày' };
const METHOD: Record<string, string> = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' };

/**
 * PHẦN RIÊNG TỪNG APP: các trang tính cho đơn của một ngày.
 * HOLO Hotel: trang Hóa đơn (hóa đơn trả phòng, hóa đơn giữ cọc khi hủy / không đến, chứng từ điều chỉnh, và đặt phòng
 * bị hủy trong ngày không thu gì — kèm lý do) + trang Chi tiết (tiền phòng từng dòng giá, dịch vụ phát sinh, cả dòng
 * đã hủy) + trang Thu chi (cọc, thu, hoàn trong ngày: tiền thật vào/ra quầy).
 */
export function dailyOrderSheets(ctx: AppContext, day: string): Sheet[] {
  const tz = shopTz(ctx);
  const start = dayTimeToMs(day, '00:00', tz);
  const end = dayTimeToMs(addDays(day, 1), '00:00', tz);
  const invs = ctx.db.all<Row>(
    `SELECT i.*, b.code AS booking_code, b.guest_name, b.rate_type, b.check_in_at, b.check_out_at, b.cancel_reason, b.status AS booking_status,
            rm.name AS room_name, u.full_name AS creator,
            (SELECT COALESCE(SUM(CASE WHEN p.kind = 'refund' THEN -p.amount ELSE p.amount END), 0) FROM payments p WHERE p.booking_id = b.id) AS paid,
            (SELECT COALESCE(SUM(a.amount), 0) FROM invoice_adjustments a WHERE a.invoice_id = i.id) AS adjusted
     FROM invoices i JOIN bookings b ON b.id = i.booking_id LEFT JOIN rooms rm ON rm.id = b.room_id LEFT JOIN users u ON u.id = i.created_by
     WHERE i.created_at >= ? AND i.created_at < ? ORDER BY i.created_at, i.code`,
    start,
    end,
  );
  const adjs = ctx.db.all<Row>(
    `SELECT a.*, i.code AS invoice_code, b.code AS booking_code, b.guest_name, rm.name AS room_name, u.full_name AS creator
     FROM invoice_adjustments a JOIN invoices i ON i.id = a.invoice_id JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN rooms rm ON rm.id = b.room_id LEFT JOIN users u ON u.id = a.created_by
     WHERE a.created_at >= ? AND a.created_at < ? ORDER BY a.created_at`,
    start,
    end,
  );
  // Đặt phòng hủy / không đến trong ngày mà không giữ cọc (không có hóa đơn): vẫn ghi để đối chiếu, kèm lý do.
  const cancelled = ctx.db.all<Row>(
    `SELECT b.*, rm.name AS room_name FROM bookings b LEFT JOIN rooms rm ON rm.id = b.room_id
     WHERE b.status IN ('cancelled','no_show') AND b.updated_at >= ? AND b.updated_at < ?
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.booking_id = b.id) ORDER BY b.updated_at`,
    start,
    end,
  );
  const pays = ctx.db.all<Row>(
    `SELECT p.*, b.code AS booking_code, b.guest_name, rm.name AS room_name, u.full_name AS creator
     FROM payments p JOIN bookings b ON b.id = p.booking_id LEFT JOIN rooms rm ON rm.id = b.room_id LEFT JOIN users u ON u.id = p.created_by
     WHERE p.created_at >= ? AND p.created_at < ? ORDER BY p.created_at`,
    start,
    end,
  );

  type R = Sheet['rows'][number] & { _at: number };
  const rows: R[] = [];
  for (const i of invs) {
    const total = i.total + i.adjusted;
    rows.push({
      _at: i.created_at,
      code: i.code,
      at: i.created_at,
      kind: i.kind === 'stay' ? 'Trả phòng' : i.booking_status === 'no_show' ? 'Không đến (giữ cọc)' : 'Hủy đặt phòng (giữ cọc)',
      status: i.kind === 'stay' ? (i.paid < total ? 'Còn nợ' : 'Đã thu') : i.booking_status === 'no_show' ? 'Không đến' : 'Đã hủy',
      booking: i.booking_code,
      guest: i.guest_name,
      room: i.room_name ?? '',
      rate: i.kind === 'stay' ? RATE[i.rate_type] ?? i.rate_type : '',
      checkIn: i.kind === 'stay' ? i.check_in_at : null,
      checkOut: i.kind === 'stay' ? i.check_out_at : null,
      nights: i.kind === 'stay' ? i.nights : null,
      room_amount: i.room_amount,
      service: i.service_amount,
      discount: i.discount,
      total: i.total,
      paid: i.paid,
      debt: Math.max(0, total - i.paid),
      creator: i.creator ?? '',
      ref: '',
      note: i.kind === 'stay' ? i.note : i.cancel_reason || i.note,
    });
  }
  for (const a of adjs)
    rows.push({
      _at: a.created_at,
      code: '',
      at: a.created_at,
      kind: 'Điều chỉnh',
      status: a.amount < 0 ? 'Giảm' : 'Tăng',
      booking: a.booking_code,
      guest: a.guest_name,
      room: a.room_name ?? '',
      total: a.amount,
      creator: a.creator ?? '',
      ref: a.invoice_code,
      note: a.reason,
    });
  for (const b of cancelled)
    rows.push({
      _at: b.updated_at,
      code: '',
      at: b.updated_at,
      kind: b.status === 'no_show' ? 'Không đến' : 'Hủy đặt phòng',
      status: b.status === 'no_show' ? 'Không đến' : 'Đã hủy',
      booking: b.code,
      guest: b.guest_name,
      room: b.room_name ?? '',
      rate: RATE[b.rate_type] ?? b.rate_type,
      checkIn: b.check_in_plan,
      checkOut: b.check_out_plan,
      total: 0,
      note: b.cancel_reason,
    });
  rows.sort((x, y) => x._at - y._at);

  const details: Sheet['rows'] = [];
  for (const i of invs) {
    for (const l of JSON.parse(i.lines_json) as PriceLine[])
      details.push({ code: i.code, booking: i.booking_code, kind: 'Tiền phòng', name: fill(l.label, l.params), qty: l.qty, price: l.unitPrice, amount: l.amount, status: '' });
    if (i.kind !== 'stay') continue;
    for (const ch of ctx.db.all<Row>('SELECT * FROM booking_charges WHERE booking_id = ? ORDER BY created_at', i.booking_id))
      details.push({
        code: i.code,
        booking: i.booking_code,
        kind: 'Dịch vụ',
        name: ch.name,
        qty: ch.qty,
        price: ch.unit_price,
        amount: ch.voided ? 0 : ch.unit_price * ch.qty,
        status: ch.voided ? `Đã hủy: ${ch.void_reason}` : '',
      });
  }
  return [
    {
      title: 'Hóa đơn',
      columns: [
        { key: 'code', header: 'Số hóa đơn' },
        { key: 'at', header: 'Thời điểm', type: 'datetime' },
        { key: 'kind', header: 'Loại' },
        { key: 'status', header: 'Trạng thái' },
        { key: 'booking', header: 'Mã đặt phòng' },
        { key: 'guest', header: 'Khách' },
        { key: 'room', header: 'Phòng' },
        { key: 'rate', header: 'Hình thức giá' },
        { key: 'checkIn', header: 'Nhận phòng', type: 'datetime' },
        { key: 'checkOut', header: 'Trả phòng', type: 'datetime' },
        { key: 'nights', header: 'Số đêm', type: 'number' },
        { key: 'room_amount', header: 'Tiền phòng', type: 'money' },
        { key: 'service', header: 'Dịch vụ', type: 'money' },
        { key: 'discount', header: 'Giảm giá', type: 'money' },
        { key: 'total', header: 'Tổng tiền', type: 'money' },
        { key: 'paid', header: 'Đã thu', type: 'money' },
        { key: 'debt', header: 'Còn nợ', type: 'money' },
        { key: 'creator', header: 'Người lập' },
        { key: 'ref', header: 'Hóa đơn gốc' },
        { key: 'note', header: 'Ghi chú / lý do' },
      ],
      rows: rows.map(({ _at: _, ...r }) => r),
    },
    {
      title: 'Chi tiết',
      columns: [
        { key: 'code', header: 'Số hóa đơn' },
        { key: 'booking', header: 'Mã đặt phòng' },
        { key: 'kind', header: 'Loại' },
        { key: 'name', header: 'Nội dung' },
        { key: 'qty', header: 'Số lượng', type: 'number' },
        { key: 'price', header: 'Đơn giá', type: 'money' },
        { key: 'amount', header: 'Thành tiền', type: 'money' },
        { key: 'status', header: 'Trạng thái' },
      ],
      rows: details,
    },
    {
      title: 'Thu chi',
      columns: [
        { key: 'at', header: 'Thời điểm', type: 'datetime' },
        { key: 'kind', header: 'Loại' },
        { key: 'booking', header: 'Mã đặt phòng' },
        { key: 'guest', header: 'Khách' },
        { key: 'room', header: 'Phòng' },
        { key: 'method', header: 'Hình thức' },
        { key: 'amount', header: 'Số tiền', type: 'money' },
        { key: 'creator', header: 'Người thu / chi' },
        { key: 'note', header: 'Ghi chú' },
      ],
      rows: pays.map((p) => ({
        at: p.created_at,
        kind: p.kind === 'deposit' ? 'Đặt cọc' : p.kind === 'refund' ? 'Hoàn tiền' : 'Thu tiền',
        booking: p.booking_code,
        guest: p.guest_name,
        room: p.room_name ?? '',
        method: METHOD[p.method] ?? p.method,
        amount: p.kind === 'refund' ? -p.amount : p.amount,
        creator: p.creator ?? '',
        note: p.note,
      })),
    },
  ];
}

/** Giờ địa phương của cơ sở dưới dạng ngày Excel (Excel không có múi giờ: ghi đúng giờ treo tường). */
function excelDate(ms: number, tz: string | undefined): Date {
  const p = zoned(ms, tz);
  return new Date(Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi));
}

async function toXlsx(ctx: AppContext, sheets: Sheet[]): Promise<Buffer> {
  const tz = shopTz(ctx);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HOLO';
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = s.columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.type === 'datetime' ? 18 : c.type === 'money' ? 14 : Math.min(40, Math.max(12, c.header.length + 2)),
      style: c.type === 'money' || c.type === 'number' ? { numFmt: '#,##0' } : c.type === 'datetime' ? { numFmt: 'hh:mm dd/mm/yyyy' } : {},
    }));
    ws.getRow(1).font = { bold: true };
    for (const r of s.rows) {
      const out: Record<string, unknown> = {};
      for (const c of s.columns) {
        const v = r[c.key];
        if (v === null || v === undefined || v === '') out[c.key] = null;
        else if (c.type === 'datetime') out[c.key] = typeof v === 'number' ? excelDate(v, tz) : v;
        else if (c.type === 'money' || c.type === 'number') out[c.key] = Number(v);
        else out[c.key] = v;
      }
      ws.addRow(out);
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function prune(dir: string): void {
  const files = fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse();
  for (const f of files.slice(ORDERS_EXCEL_KEEP)) fs.rmSync(path.join(dir, f), { force: true });
}

/** Ghi file Excel của một ngày (ghi đè nếu đã có). Ngày không có đơn thì không tạo file. Trả tên file hoặc null. */
export async function exportOrdersExcel(ctx: AppContext, day: string): Promise<string | null> {
  if (!DAY_RE.test(day)) throw badRequest('Ngày không hợp lệ');
  const sheets = dailyOrderSheets(ctx, day);
  if (sheets.every((s) => s.rows.length === 0)) return null;
  const name = fileName(day);
  const buf = await toXlsx(ctx, sheets);
  const dir = ordersExcelDir(ctx);
  fs.writeFileSync(path.join(dir, name), buf);
  prune(dir);
  return name;
}

/**
 * Gọi định kỳ (cùng nhịp sao lưu hằng ngày). Xuất các ngày đã kết thúc chưa xuất, tối đa CATCH_UP_DAYS ngày gần nhất.
 * Ngày hôm nay chưa xuất vì cơ sở còn đang bán.
 */
export async function runDailyOrdersExcel(ctx: AppContext): Promise<string[]> {
  if (!ordersExcelEnabled(ctx)) return [];
  const yesterday = dayBefore(ctx, 1);
  const last = ctx.getMeta('orders_excel_last_day') ?? '';
  if (last >= yesterday) return [];
  const done: string[] = [];
  for (let back = CATCH_UP_DAYS; back >= 1; back--) {
    const day = dayBefore(ctx, back);
    if (day <= last) continue;
    const name = await exportOrdersExcel(ctx, day);
    if (name) done.push(name);
  }
  ctx.setMeta('orders_excel_last_day', yesterday);
  return done;
}

/** Hẹn giờ: kiểm tra mỗi giờ (lần đầu sau 1 phút). */
export function scheduleDailyOrdersExcel(ctx: AppContext, log: (msg: string, err?: unknown) => void): NodeJS.Timeout {
  const tick = () => {
    runDailyOrdersExcel(ctx).then(
      (files) => files.length && log(`orders excel ok: ${files.join(', ')}`),
      (e) => log('orders excel failed', e),
    );
  };
  setTimeout(tick, 60_000).unref();
  const t = setInterval(tick, 3600_000);
  t.unref();
  return t;
}

export function listOrdersExcel(ctx: AppContext): { name: string; size: number; createdAt: number }[] {
  const dir = ordersExcelDir(ctx);
  return fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse()
    .map((name) => {
      const st = fs.statSync(path.join(dir, name));
      return { name, size: st.size, createdAt: st.mtimeMs };
    });
}

export function readOrdersExcel(ctx: AppContext, name: string): Buffer {
  if (!NAME_RE.test(name)) throw badRequest('Tên file không hợp lệ');
  const f = path.join(ordersExcelDir(ctx), name);
  if (!fs.existsSync(f)) throw notFound('File');
  return fs.readFileSync(f);
}
