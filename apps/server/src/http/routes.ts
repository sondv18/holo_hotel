// SPDX-License-Identifier: GPL-3.0-or-later
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { z } from 'zod';
import {
  AddGuestInput,
  AdjustInput,
  AreaInput,
  BookingInput,
  BookingQuery,
  CancelInput,
  CatalogItemInput,
  ChangePasswordInput,
  ChargeInput,
  CheckinInput,
  CheckoutInput,
  DatesInput,
  DiscountInput,
  HousekeepingInput,
  LoginInput,
  MaintenanceInput,
  MoveInput,
  PaymentInput,
  PolicyInput,
  RateInput,
  RefundInput,
  RoomInput,
  RoomTypeInput,
  SetupInput,
  ShiftCloseInput,
  ShiftOpenInput,
  ShopInput,
  UserInput,
  VoidInput,
  WalkinInput,
  permissionsOf,
  type MeDto,
} from '@hotel/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { forbidden, unauthorized } from '../core/errors.ts';
import * as auth from '../app/auth.ts';
import { resetTopPassword, topAccounts } from '../app/recovery.ts';
import * as users from '../app/users.ts';
import * as shop from '../app/shop.ts';
import * as rooms from '../app/rooms.ts';
import * as bookings from '../app/bookings.ts';
import * as money from '../app/money.ts';
import * as catalog from '../app/catalog.ts';
import * as reports from '../app/reports.ts';
import { getPolicy } from '../app/common.ts';
import { requirePerm } from '../app/perm.ts';
import { seedDemo } from '../app/demo.ts';
import { SESSION_COOKIE } from './app.ts';
import { backupOptions, createBackup } from '../core/backup.ts';
import * as ordersExcel from '../app/ordersExcel.ts';
import { checkForUpdate } from '../app/updateCheck.ts';
import { EXIT_INSTALL_UPDATE, prepareInstall, startUpdate, updateState } from '../app/selfUpdate.ts';

const actorOf = (req: FastifyRequest): Actor => {
  if (!req.actor) throw unauthorized();
  return req.actor;
};
const Id = z.object({ id: z.string().min(1).max(64) });

export async function registerRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  /** Đóng máy chủ sau khi trả lời xong; launcher đọc mã thoát để biết việc tiếp theo. */
  const exitSoon = (code: number) => {
    if (ctx.opts.exit) return ctx.opts.exit(code);
    setTimeout(() => {
      app.close().finally(() => {
        ctx.db.close();
        process.exit(code);
      });
    }, 100);
  };
  /** Máy khác trong mạng LAN không được đóng phần mềm và mở bộ cài trên máy này. */
  const onThisPc = (req: FastifyRequest) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip);
  const ownerHere = (req: FastifyRequest) => {
    if (actorOf(req).role !== 'owner') throw forbidden();
    if (!onThisPc(req)) throw forbidden('Chỉ cập nhật được trên chính máy cài phần mềm');
  };
  const P = '/api/v1';

  // ---------- hệ thống / xác thực
  app.get(`${P}/health`, async () => ({ ok: true, version: ctx.opts.version }));

  // ---------- launcher bản Windows (xác thực bằng token trong file cục bộ, xem app.ts)
  app.post(`${P}/launcher/backup`, async () => {
    if (!auth.isSetupDone(ctx)) return { ok: false };
    return { ok: true, file: path.basename(createBackup(ctx.db, backupOptions(ctx.opts.dataDir), 'thu-cong')) };
  });
  // Đặt lại mật khẩu khi chủ quên (biểu tượng cạnh đồng hồ). Danh sách dạng văn bản: mỗi dòng tên đăng nhập<TAB>họ tên.
  app.get(`${P}/launcher/accounts`, async (_req, reply) => {
    const list = auth.isSetupDone(ctx) ? topAccounts(ctx) : [];
    return reply.type('text/plain; charset=utf-8').send(list.map((a) => `${a.username}\t${a.fullName.replace(/\s+/g, ' ')}\n`).join(''));
  });
  app.post(`${P}/launcher/reset-password`, async (req) => {
    const b = (req.body ?? {}) as { username?: unknown; password?: unknown };
    resetTopPassword(ctx, String(b.username ?? ''), String(b.password ?? ''), 'launcher');
    return { ok: true };
  });
  app.post(`${P}/launcher/shutdown`, async (_req, reply) => {
    if (auth.isSetupDone(ctx)) {
      try {
        createBackup(ctx.db, backupOptions(ctx.opts.dataDir), 'thoat');
      } catch (e) {
        app.log.error(e);
      }
    }
    reply.send({ ok: true });
    exitSoon(0);
    return reply;
  });
  // Có bản phát hành mới hơn không (chỉ báo, không tự tải).
  // Cập nhật ngay (bản cài Windows): tải, sao lưu, rồi thoát để launcher mở bộ cài
  app.post(`${P}/system/update/start`, async (req) => {
    ownerHere(req);
    return startUpdate(ctx);
  });
  app.get(`${P}/system/update/status`, async (req) => {
    ownerHere(req);
    return updateState(ctx);
  });
  app.post(`${P}/system/update/install`, async (req, reply) => {
    ownerHere(req);
    const r = await prepareInstall(ctx, actorOf(req));
    reply.send({ ok: true, ...r });
    exitSoon(EXIT_INSTALL_UPDATE);
    return reply;
  });
  app.get(`${P}/system/update-check`, async (req) => {
    actorOf(req);
    const u = await checkForUpdate(ctx);
    return onThisPc(req) ? u : { ...u, canInstall: false };
  });
  // Mở trang hiện tại trong trình duyệt mặc định (chỉ bản chạy trên máy, chỉ từ chính máy đó).
  app.post(`${P}/system/open-browser`, async (req) => {
    if (ctx.isServer) throw forbidden('Chức năng này chỉ dùng khi chạy trên một máy');
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip)) throw forbidden('Chỉ mở được trình duyệt trên chính máy chạy HOLO Hotel');
    const b = z.object({ path: z.string().max(500).regex(/^\/[\w\-/?=&.%]*$/) }).parse(req.body);
    const url = `http://${req.headers.host ?? '127.0.0.1'}${b.path}`;
    if (process.env.HT_NO_OPEN !== '1') {
      if (process.platform === 'win32') spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
    return { ok: true, url };
  });

  app.get(`${P}/setup/status`, async () => ({
    setup: auth.isSetupDone(ctx),
    mode: ctx.isServer ? 'server' : 'desktop',
    needsToken: !!ctx.opts.server?.setupToken,
    version: ctx.opts.version,
    // Múi giờ của cơ sở (trống thì múi giờ của máy chủ): giao diện tính ngày / giờ nghiệp vụ theo múi giờ này
    timezone: rooms.tz(ctx) ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  }));
  app.post(`${P}/setup`, async (req) => {
    auth.setup(ctx, SetupInput.parse(req.body));
    return { ok: true };
  });
  app.post(`${P}/auth/login`, async (req, reply) => {
    const r = auth.login(ctx, LoginInput.parse(req.body), req.ip, String(req.headers['user-agent'] ?? ''));
    reply.setCookie(SESSION_COOKIE, r.token, { path: '/', httpOnly: true, sameSite: 'lax', secure: !!ctx.opts.server?.secureCookie, maxAge: 30 * 24 * 3600 });
    return r.me;
  });
  app.post(`${P}/auth/logout`, async (req, reply) => {
    auth.logout(ctx, actorOf(req));
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });
  app.get(`${P}/auth/me`, async (req) => {
    const a = actorOf(req);
    const me: MeDto = { id: a.userId, username: a.username, fullName: a.fullName, role: a.role, permissions: permissionsOf(a.role), csrfToken: req.csrf ?? '' };
    return me;
  });
  app.post(`${P}/auth/password`, async (req) => {
    auth.changePassword(ctx, actorOf(req), ChangePasswordInput.parse(req.body));
    return { ok: true };
  });

  // ---------- thông tin cơ sở
  app.get(`${P}/shop`, async (req) => {
    actorOf(req);
    return shop.getShop(ctx);
  });
  app.put(`${P}/shop`, async (req) => shop.saveShop(ctx, actorOf(req), ShopInput.parse(req.body)));

  // ---------- tài khoản
  app.get(`${P}/users`, async (req) => users.listUsers(ctx, actorOf(req)));
  app.post(`${P}/users`, async (req) => users.saveUser(ctx, actorOf(req), null, UserInput.parse(req.body)));
  app.put(`${P}/users/:id`, async (req) => users.saveUser(ctx, actorOf(req), Id.parse(req.params).id, UserInput.parse(req.body)));

  // ---------- chính sách giờ vào/ra
  app.get(`${P}/policy`, async (req) => {
    actorOf(req);
    return getPolicy(ctx);
  });
  app.put(`${P}/policy`, async (req) => catalog.savePolicy(ctx, actorOf(req), PolicyInput.parse(req.body)));

  // ---------- tầng/khu, loại phòng, phòng
  app.get(`${P}/areas`, async (req) => {
    actorOf(req);
    return rooms.listAreas(ctx);
  });
  app.post(`${P}/areas`, async (req) => rooms.saveArea(ctx, actorOf(req), null, AreaInput.parse(req.body)));
  app.put(`${P}/areas/:id`, async (req) => rooms.saveArea(ctx, actorOf(req), Id.parse(req.params).id, AreaInput.parse(req.body)));
  app.get(`${P}/room-types`, async (req) => {
    actorOf(req);
    return rooms.listTypes(ctx);
  });
  app.post(`${P}/room-types`, async (req) => rooms.saveType(ctx, actorOf(req), null, RoomTypeInput.parse(req.body)));
  app.put(`${P}/room-types/:id`, async (req) => rooms.saveType(ctx, actorOf(req), Id.parse(req.params).id, RoomTypeInput.parse(req.body)));
  app.get(`${P}/rooms`, async (req) => {
    actorOf(req);
    return rooms.listRooms(ctx);
  });
  app.post(`${P}/rooms`, async (req) => rooms.saveRoom(ctx, actorOf(req), null, RoomInput.parse(req.body)));
  app.put(`${P}/rooms/:id`, async (req) => rooms.saveRoom(ctx, actorOf(req), Id.parse(req.params).id, RoomInput.parse(req.body)));
  app.post(`${P}/rooms/:id/housekeeping`, async (req) => rooms.setHousekeeping(ctx, actorOf(req), Id.parse(req.params).id, HousekeepingInput.parse(req.body)));
  app.post(`${P}/rooms/:id/maintenance`, async (req) => rooms.setMaintenance(ctx, actorOf(req), Id.parse(req.params).id, MaintenanceInput.parse(req.body)));

  // ---------- sơ đồ phòng, lịch, phòng trống
  const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  app.get(`${P}/map`, async (req) => {
    requirePerm(actorOf(req), 'room.view');
    return rooms.roomMap(ctx);
  });
  app.get(`${P}/calendar`, async (req) => {
    requirePerm(actorOf(req), 'room.view');
    const q = z.object({ from: Day, days: z.coerce.number().int().min(1).max(62).default(14) }).parse(req.query);
    return rooms.calendar(ctx, q.from, q.days);
  });
  app.get(`${P}/availability`, async (req) => {
    requirePerm(actorOf(req), 'room.view');
    const q = z.object({ start: z.coerce.number().int(), end: z.coerce.number().int(), exclude: z.string().max(64).optional() }).parse(req.query);
    return rooms.availability(ctx, q.start, q.end, q.exclude ?? null);
  });

  // ---------- dịch vụ / minibar
  app.get(`${P}/catalog`, async (req) => {
    actorOf(req);
    return catalog.listItems(ctx);
  });
  app.post(`${P}/catalog`, async (req) => catalog.saveItem(ctx, actorOf(req), null, CatalogItemInput.parse(req.body)));
  app.put(`${P}/catalog/:id`, async (req) => catalog.saveItem(ctx, actorOf(req), Id.parse(req.params).id, CatalogItemInput.parse(req.body)));

  // ---------- Excel đơn hàng hằng ngày (tùy chọn sao lưu, mặc định bật, giữ 5 bản; chỉ chủ cơ sở)
  app.get(`${P}/backups/orders-excel`, async (req) => {
    requirePerm(actorOf(req), 'settings.manage');
    return { enabled: ordersExcel.ordersExcelEnabled(ctx), keep: ordersExcel.ORDERS_EXCEL_KEEP, items: ordersExcel.listOrdersExcel(ctx) };
  });
  app.put(`${P}/backups/orders-excel`, async (req) => {
    const a = actorOf(req);
    requirePerm(a, 'settings.manage');
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    ordersExcel.setOrdersExcelEnabled(ctx, enabled);
    ctx.audit(a, 'settings.orders_excel', 'settings', 'backupOrdersExcel', { enabled });
    return { enabled };
  });
  app.get(`${P}/backups/orders-excel/:name/download`, async (req, reply) => {
    requirePerm(actorOf(req), 'settings.manage');
    const name = (req.params as { name: string }).name;
    const buf = ordersExcel.readOrdersExcel(ctx, name);
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`)
      .send(buf);
  });

  // ---------- đặt phòng & lưu trú
  app.get(`${P}/bookings`, async (req) => bookings.listBookings(ctx, actorOf(req), BookingQuery.parse(req.query)));
  app.get(`${P}/bookings/export`, async (req, reply) => {
    const a = actorOf(req);
    requirePerm(a, 'report.view');
    const list = bookings.listBookings(ctx, a, BookingQuery.parse({ ...(req.query as object), limit: 1000 }));
    const zone = rooms.tz(ctx);
    const f = new Intl.DateTimeFormat('vi-VN', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
    const d = (v: number | null) => (v ? f.format(v) : '');
    const csv = reports.toCsv(
      ['Mã', 'Trạng thái', 'Khách', 'Điện thoại', 'Phòng', 'Loại phòng', 'Cách tính', 'Nhận dự kiến', 'Trả dự kiến', 'Nhận thật', 'Trả thật', 'Tổng tiền', 'Đã thu', 'Còn lại', 'Nguồn'],
      list.map((b) => [b.code, b.status, b.guestName, b.guestPhone, b.roomName, b.roomTypeName, b.rateType, d(b.checkInPlan), d(b.checkOutPlan), d(b.checkInAt), d(b.checkOutAt), b.total, b.paid, b.balance, b.source]),
    );
    reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename*=UTF-8''dat-phong.csv`);
    return csv;
  });
  app.post(`${P}/bookings`, async (req) => bookings.createBooking(ctx, actorOf(req), BookingInput.parse(req.body)));
  app.post(`${P}/walkin`, async (req) => bookings.walkin(ctx, actorOf(req), WalkinInput.parse(req.body)));
  app.get(`${P}/bookings/:id`, async (req) => {
    requirePerm(actorOf(req), 'room.view');
    return bookings.getBooking(ctx, Id.parse(req.params).id);
  });
  const bid = (req: FastifyRequest) => Id.parse(req.params).id;
  app.post(`${P}/bookings/:id/confirm`, async (req) => bookings.confirm(ctx, actorOf(req), bid(req)));
  app.post(`${P}/bookings/:id/checkin`, async (req) => bookings.checkin(ctx, actorOf(req), bid(req), CheckinInput.parse(req.body)));
  app.post(`${P}/bookings/:id/dates`, async (req) => bookings.changeDates(ctx, actorOf(req), bid(req), DatesInput.parse(req.body)));
  app.post(`${P}/bookings/:id/move`, async (req) => bookings.moveRoom(ctx, actorOf(req), bid(req), MoveInput.parse(req.body)));
  app.post(`${P}/bookings/:id/rate`, async (req) => bookings.setRate(ctx, actorOf(req), bid(req), RateInput.parse(req.body)));
  app.post(`${P}/bookings/:id/discount`, async (req) => bookings.setDiscount(ctx, actorOf(req), bid(req), DiscountInput.parse(req.body)));
  app.post(`${P}/bookings/:id/guests`, async (req) => bookings.addGuest(ctx, actorOf(req), bid(req), AddGuestInput.parse(req.body)));
  app.post(`${P}/bookings/:id/charges`, async (req) => bookings.addCharges(ctx, actorOf(req), bid(req), ChargeInput.parse(req.body)));
  app.post(`${P}/charges/:id/void`, async (req) => bookings.voidCharge(ctx, actorOf(req), bid(req), VoidInput.parse(req.body)));
  app.post(`${P}/bookings/:id/cancel`, async (req) => bookings.cancel(ctx, actorOf(req), bid(req), CancelInput.parse(req.body)));
  app.post(`${P}/bookings/:id/payments`, async (req) => money.addPayment(ctx, actorOf(req), bid(req), PaymentInput.parse(req.body)));
  app.post(`${P}/bookings/:id/refunds`, async (req) => money.refund(ctx, actorOf(req), bid(req), RefundInput.parse(req.body)));
  app.post(`${P}/bookings/:id/checkout`, async (req) => money.checkout(ctx, actorOf(req), bid(req), CheckoutInput.parse(req.body)));
  app.post(`${P}/invoices/:id/adjust`, async (req) => money.adjustInvoice(ctx, actorOf(req), bid(req), AdjustInput.parse(req.body)));

  app.post(`${P}/demo/seed`, async (req) => seedDemo(ctx, actorOf(req)));

  // ---------- ca lễ tân
  app.get(`${P}/shifts/current`, async (req) => ({ shift: money.currentShift(ctx, actorOf(req)) }));
  app.get(`${P}/shifts`, async (req) => money.listShifts(ctx, actorOf(req)));
  app.post(`${P}/shifts/open`, async (req) => money.openShift(ctx, actorOf(req), ShiftOpenInput.parse(req.body)));
  app.post(`${P}/shifts/close`, async (req) => money.closeShift(ctx, actorOf(req), ShiftCloseInput.parse(req.body)));

  // ---------- báo cáo, nhật ký
  app.get(`${P}/dashboard`, async (req) => reports.dashboard(ctx, actorOf(req)));
  app.get(`${P}/reports/summary`, async (req) => {
    const q = z.object({ from: Day, to: Day }).parse(req.query);
    return reports.summary(ctx, actorOf(req), q.from, q.to);
  });
  app.get(`${P}/reports/payments.csv`, async (req, reply) => {
    const q = z.object({ from: Day, to: Day }).parse(req.query);
    const csv = reports.paymentsCsv(ctx, actorOf(req), q.from, q.to);
    reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename*=UTF-8''thu-chi-${q.from}-${q.to}.csv`);
    return csv;
  });
  app.get(`${P}/audit`, async (req) => {
    const q = z.object({ entityId: z.string().max(64).optional(), limit: z.coerce.number().int().min(1).max(1000).default(200) }).parse(req.query);
    return catalog.listAudit(ctx, actorOf(req), q);
  });

  // ---------- cập nhật tức thời cho các màn hình đang mở (sơ đồ phòng, lịch, chi tiết đặt phòng)
  const streams = new Set<() => void>();
  app.addHook('onClose', async () => {
    for (const end of [...streams]) end();
  });
  app.get(`${P}/events`, async (req, reply) => {
    actorOf(req);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('event: hello\ndata: {}\n\n');
    const onChange = (kind: string) => res.write(`event: change\ndata: ${JSON.stringify({ kind })}\n\n`);
    ctx.events.on('change', onChange);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    const stop = () => {
      clearInterval(ping);
      ctx.events.off('change', onChange);
      streams.delete(end);
    };
    const end = () => {
      stop();
      res.end();
    };
    streams.add(end);
    req.raw.on('close', stop);
  });
}
