// SPDX-License-Identifier: GPL-3.0-or-later
// Kiểm thử module Hướng dẫn: lưu trữ, lọc vai trò, checklist, What's New, bản dịch và selector data-tour.
// Chỉ nạp các file thuần (không React, không Driver.js).
/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { permissionsOf, type SystemRole } from '@hotel/shared';
import { OnbStorage, normalize, storageKey, type KV } from './storage.ts';
import {
  autoStartJourney,
  autoStartTour,
  canView,
  checklistProgress,
  computeChecklist,
  journeySegments,
  nextPos,
  prevPos,
  resumePosition,
  routeAt,
  routeMatches,
  segmentForRoute,
  startStepForRoute,
  stepCounter,
  stepsForDevice,
  tourStatus,
  toursForRoute,
  visibleTours,
} from './registry.ts';
import { compareVersions, pendingWhatsNew } from './version.ts';
import { CHECKLIST, CHECKLIST_PERM, FULL_JOURNEY, JOURNEYS, TOURS } from './tours/index.ts';
import EN from './i18n.en.ts';
import type { TourDef, Viewer } from './types.ts';

const memKV = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const viewer = (role: SystemRole): Viewer => ({ role, permissions: permissionsOf(role) });

describe('Storage (localStorage theo tài khoản + cửa hàng)', () => {
  it('khóa tách theo app, cửa hàng, tài khoản', () => {
    expect(storageKey('hotel', 'S1', 'U1')).toBe('holo.onb.v1:hotel:S1:U1');
    const kv = memKV();
    const a = new OnbStorage('hotel', 'S1', 'U1', kv);
    const b = new OnbStorage('hotel', 'S1', 'U2', kv);
    a.markSeen('sales', 1, true, 100);
    expect(a.isSeen('sales')).toBe(true);
    expect(b.isSeen('sales')).toBe(false);
    expect(new OnbStorage('hotel', 'S1', 'U1', kv).get().seen.sales).toEqual({ at: 100, v: 1, completed: true });
  });

  it('dữ liệu hỏng / thiếu trường / sai kiểu => mặc định, không ném lỗi', () => {
    const kv = memKV();
    kv.setItem(storageKey('hotel', 'S', 'U'), '{không phải json');
    const s = new OnbStorage('hotel', 'S', 'U', kv);
    expect(s.get().enabled).toBe(true);
    expect(normalize({ enabled: 'x', seen: { a: { at: 'x' }, b: { at: 5 } }, events: { e: 'x', f: 3 }, checklist: null, lastVersion: 3 })).toEqual({
      enabled: true,
      seen: { b: { at: 5, v: 1, completed: false } },
      events: { f: 3 },
      checklist: { hidden: false, collapsed: false },
      lastVersion: null,
      resume: null,
    });
    expect(normalize({ resume: { journeyId: 'j', tourId: 't', step: -1 } }).resume).toBeNull();
    expect(normalize({ resume: { journeyId: 'j', tourId: 't', step: 2, at: 5 } }).resume).toEqual({ journeyId: 'j', tourId: 't', step: 2, at: 5 });
  });

  it('ghi lỗi (hết dung lượng) vẫn giữ trạng thái trong phiên', () => {
    const kv = memKV();
    kv.setItem = () => {
      throw new Error('QuotaExceeded');
    };
    const s = new OnbStorage('hotel', 'S', 'U', kv);
    s.setEnabled(false);
    expect(s.get().enabled).toBe(false);
  });

  it('sự kiện chỉ ghi lần đầu; reset giữ công tắc bật và phiên bản', () => {
    const s = new OnbStorage('hotel', 'S', 'U', memKV());
    s.recordEvent('visit:/reports', 1);
    s.recordEvent('visit:/reports', 2);
    expect(s.get().events['visit:/reports']).toBe(1);
    s.setLastVersion('2.0.2');
    s.setEnabled(false);
    s.setChecklist({ hidden: true });
    s.markSeen('welcome');
    s.setResume({ journeyId: 'j', tourId: 'sales', step: 1, at: 1 });
    let calls = 0;
    s.subscribe(() => calls++);
    s.reset();
    expect(calls).toBe(1);
    expect(s.get()).toEqual({ enabled: true, seen: {}, events: {}, checklist: { hidden: false, collapsed: false }, lastVersion: '2.0.2', resume: null });
  });

  it('phiên bản nội dung tour: xem bản cũ => "Có cập nhật"', () => {
    const s = new OnbStorage('hotel', 'S', 'U', memKV());
    const t: TourDef = { id: 'x', title: 'X', summary: '', steps: [], version: 2 };
    expect(tourStatus(t, s.get())).toBe('new');
    s.markSeen('x', 1);
    expect(tourStatus(t, s.get())).toBe('updated');
    expect(s.isSeen('x', 2)).toBe(false);
    s.markSeen('x', 2);
    expect(tourStatus(t, s.get())).toBe('seen');
  });
});

describe('Registry: lọc theo vai trò / quyền / màn', () => {
  const ids = (v: Viewer) => visibleTours(TOURS, v).map((t) => t.id);

  it('lễ tân, buồng phòng, kế toán chỉ thấy tour màn mình được dùng', () => {
    expect(ids(viewer('receptionist'))).toEqual(['welcome', 'map', 'calendar', 'bookings', 'stay', 'housekeeping']);
    expect(ids(viewer('housekeeper'))).toEqual(['welcome', 'map', 'calendar', 'bookings', 'housekeeping']);
    expect(ids(viewer('accountant'))).toEqual(['welcome', 'map', 'calendar', 'bookings', 'reports']);
  });
  it('quản lý không thấy tour cần quyền cài đặt, tài khoản', () => {
    const m = ids(viewer('manager'));
    expect(m).toEqual(expect.arrayContaining(['rooms', 'catalog', 'stay', 'reports']));
    expect(m).not.toContain('settings');
    expect(m).not.toContain('users');
  });
  it('chủ cơ sở thấy tất cả', () => {
    expect(ids(viewer('owner')).length).toBe(TOURS.length);
  });
  it('vai trò + quyền phải thỏa cả hai; chưa đăng nhập => không thấy gì', () => {
    const t: TourDef = { id: 'a', title: '', summary: '', roles: ['manager'], perms: ['report.view'], steps: [] };
    expect(canView(t, viewer('manager'))).toBe(true);
    expect(canView(t, viewer('owner'))).toBe(false);
    expect(canView(t, { role: 'manager', permissions: [] })).toBe(false);
    expect(canView(t, null)).toBe(false);
  });
  it('khớp màn theo từng đoạn đường dẫn', () => {
    expect(routeMatches('/', '/')).toBe(true);
    expect(routeMatches('/', '/pos')).toBe(false);
    expect(routeMatches('/sales', '/sales')).toBe(true);
    expect(routeMatches('/sales', '/sales/abc')).toBe(true);
    expect(routeMatches('/sales', '/sales-x')).toBe(false);
  });
  it('nút ❓: tour của màn hiện tại, đã lọc quyền, không gồm What\'s New', () => {
    expect(toursForRoute(TOURS, '/map', viewer('receptionist')).map((t) => t.id)).toEqual(['map']);
    expect(toursForRoute(TOURS, '/rooms', viewer('receptionist'))).toEqual([]);
    expect(toursForRoute(TOURS, '/rooms', viewer('owner')).map((t) => t.id)).toEqual(['rooms']);
    expect(toursForRoute(TOURS, '/bookings', viewer('manager')).map((t) => t.id)).toEqual(['bookings']);
    expect(toursForRoute(TOURS, '/bookings/abc', viewer('receptionist')).map((t) => t.id)).toEqual(['bookings', 'stay']);
    expect(toursForRoute(TOURS, '/bookings/abc', viewer('housekeeper')).map((t) => t.id)).toEqual(['bookings']);
  });
  it('hành trình đầy đủ tự hiện lần đầu cho chủ cơ sở, không cho nhân viên; tắt hướng dẫn => không tự hiện', () => {
    const s = new OnbStorage('hotel', 'S', 'U', memKV());
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('owner'), s.get())?.id).toBe(FULL_JOURNEY.id);
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('receptionist'), s.get())).toBeNull();
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('manager'), s.get())).toBeNull();
    expect(autoStartTour(TOURS, viewer('owner'), s.get())).toBeNull(); // tour lẻ không tự hiện
    s.markSeen(FULL_JOURNEY.id);
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('owner'), s.get())).toBeNull();
    s.reset();
    s.setEnabled(false);
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('owner'), s.get())).toBeNull();
  });
});

describe('Hành trình liền mạch qua nhiều màn', () => {
  const ids = (v: Viewer) => journeySegments(FULL_JOURNEY, TOURS, v).map((t) => t.id);
  const tour = (id: string) => TOURS.find((x) => x.id === id)!;

  it('thứ tự nghiệp vụ; màn không có quyền bị bỏ qua', () => {
    expect(ids(viewer('owner'))).toEqual(['welcome', 'settings', 'rooms', 'catalog', 'users', 'map', 'calendar', 'bookings', 'stay', 'housekeeping', 'reports']);
    expect(ids(viewer('manager'))).toEqual(['welcome', 'rooms', 'catalog', 'map', 'calendar', 'bookings', 'stay', 'housekeeping', 'reports']);
    expect(ids(viewer('receptionist'))).toEqual(['welcome', 'map', 'calendar', 'bookings', 'stay', 'housekeeping']);
    expect(ids(viewer('housekeeper'))).toEqual(['welcome', 'map', 'calendar', 'bookings', 'housekeeping']);
    expect(ids(viewer('accountant'))).toEqual(['welcome', 'map', 'calendar', 'bookings', 'reports']);
    expect(journeySegments({ id: 'x', title: '', summary: '', tourIds: ['khong-co', 'map'] }, TOURS, viewer('receptionist')).map((x) => x.id)).toEqual(['map']);
  });

  it('chuyển bước qua màn: hết màn này sang bước đầu màn kế; lùi ở bước đầu về bước cuối màn trước; màn rỗng bị nhảy qua', () => {
    const lens = [3, 0, 2];
    expect(nextPos(lens, { seg: 0, step: 1 })).toEqual({ seg: 0, step: 2 });
    expect(nextPos(lens, { seg: 0, step: 2 })).toEqual({ seg: 2, step: 0 });
    expect(nextPos(lens, { seg: 2, step: 1 })).toBeNull();
    expect(prevPos(lens, { seg: 2, step: 0 })).toEqual({ seg: 0, step: 2 });
    expect(prevPos(lens, { seg: 0, step: 0 })).toBeNull();
  });

  it('bắt đầu từ màn hiện tại (nút ❓ ở màn 3 chạy màn 3 → hết)', () => {
    const segs = journeySegments(FULL_JOURNEY, TOURS, viewer('owner'));
    expect(segmentForRoute(segs, '/dashboard')).toBe(0);
    expect(segmentForRoute(segs, '/rooms')).toBe(2);
    expect(segmentForRoute(segs, '/map')).toBe(5);
    expect(segmentForRoute(segs, '/bookings')).toBe(7);
    expect(segmentForRoute(segs, '/bookings/abc')).toBe(7); // chi tiết đặt phòng thuộc màn Đặt phòng (khớp tiền tố)
    expect(segmentForRoute(segs, '/reports')).toBe(10);
    expect(segmentForRoute(segs, '/guide')).toBe(-1);
    const stay = tour('stay');
    const steps = stepsForDevice(stay, true);
    expect(startStepForRoute(stay, steps, '/bookings/abc')).toBe(0);
    expect(routeAt(stay, steps, 3)).toBe('/bookings');
    expect(routeAt(tour('welcome'), stepsForDevice(tour('welcome'), true), 0)).toBe('/dashboard');
  });

  it('tiếp tục từ chỗ dừng: đúng màn + bước; quá bước cuối sang màn kế; màn không còn (đổi quyền) => từ đầu', () => {
    const segs = journeySegments(FULL_JOURNEY, TOURS, viewer('owner'));
    const r = (tourId: string, step: number) => ({ journeyId: FULL_JOURNEY.id, tourId, step, at: 1 });
    expect(resumePosition(segs, r('rooms', 2), true, FULL_JOURNEY.id)).toEqual({ seg: 2, step: 2 });
    expect(resumePosition(segs, r('stay', 4), false, FULL_JOURNEY.id)).toEqual({ seg: 8, step: 4 });
    expect(resumePosition(segs, r('housekeeping', 99), true, FULL_JOURNEY.id)).toEqual({ seg: 10, step: 0 });
    expect(resumePosition(segs, r('reports', 99), true, FULL_JOURNEY.id)).toBeNull();
    const reception = journeySegments(FULL_JOURNEY, TOURS, viewer('receptionist'));
    expect(resumePosition(reception, r('rooms', 1), true, FULL_JOURNEY.id)).toBeNull();
    expect(resumePosition(segs, r('rooms', 1), true, 'khac')).toBeNull();
    expect(resumePosition(segs, null, true, FULL_JOURNEY.id)).toBeNull();
  });

  it('bộ đếm bước không tính bước bị bỏ qua', () => {
    // bước có điều kiện chưa hiện (vd. nút Nhận phòng khi khách đã ở) bị bỏ => không tính
    expect(stepCounter(9, new Set([0]), 1)).toEqual({ current: 1, total: 8 });
    expect(stepCounter(9, new Set(), 0)).toEqual({ current: 1, total: 9 });
    expect(stepCounter(5, new Set([4]), 3)).toEqual({ current: 4, total: 4 });
  });

  it('mỗi màn trong hành trình có tên ngắn (nút "Tiếp: <màn> →") và màn đầu', () => {
    for (const id of FULL_JOURNEY.tourIds) {
      expect(tour(id).screen, id).toBeTruthy();
      expect(tour(id).routes?.length, id).toBeGreaterThan(0);
    }
  });
});

describe('Checklist người mới (tính từ dữ liệu thật)', () => {
  const all = { shopInfo: true, hasRooms: true, hasStaff: true, hasBooking: true, hasCheckout: true };
  it('6 việc, chỉ chủ cơ sở thấy', () => {
    expect(CHECKLIST.map((c) => c.id)).toEqual(['shop-info', 'rooms', 'staff', 'first-booking', 'first-checkout', 'reports']);
    expect(permissionsOf('owner')).toContain(CHECKLIST_PERM);
    for (const r of ['manager', 'receptionist', 'housekeeper', 'accountant'] as SystemRole[]) expect(permissionsOf(r), r).not.toContain(CHECKLIST_PERM);
  });

  it('việc có dữ kiện: chỉ xong theo dữ liệu, xem tour không tính', () => {
    const s = new OnbStorage('hotel', 'S', 'U', memKV());
    s.markSeen('rooms');
    const rows = computeChecklist(CHECKLIST, { hasRooms: false, shopInfo: undefined }, s.get());
    expect(rows.find((r) => r.id === 'rooms')!.done).toBe(false);
    const rows2 = computeChecklist(CHECKLIST, all, s.get());
    expect(rows2.filter((r) => r.done).map((r) => [r.id, r.source])).toEqual([
      ['shop-info', 'data'],
      ['rooms', 'data'],
      ['staff', 'data'],
      ['first-booking', 'data'],
      ['first-checkout', 'data'],
    ]);
  });

  it('việc không suy ra được từ dữ liệu: xong khi xem tour hoặc quan sát điều hướng', () => {
    const s = new OnbStorage('hotel', 'S', 'U', memKV());
    const get = () => computeChecklist(CHECKLIST, {}, s.get());
    expect(get().find((r) => r.id === 'reports')!.done).toBe(false);
    s.markSeen('reports');
    expect(get().find((r) => r.id === 'reports')).toMatchObject({ done: true, source: 'tour' });
    const s2 = new OnbStorage('hotel', 'S', 'U2', memKV());
    s2.recordEvent('visit:/reports');
    expect(computeChecklist(CHECKLIST, {}, s2.get()).find((r) => r.id === 'reports')).toMatchObject({ done: true, source: 'event' });
    expect(checklistProgress(get())).toEqual({ done: 1, total: 6, complete: false });
  });

  it('hoàn thành đủ 6 việc', () => {
    const s = new OnbStorage('hotel', 'S', 'U', memKV());
    s.recordEvent('visit:/reports');
    expect(checklistProgress(computeChecklist(CHECKLIST, all, s.get())).complete).toBe(true);
  });
});

describe("What's New theo số phiên bản", () => {
  const wn = (v: string): TourDef => ({ id: 'wn-' + v, title: '', summary: '', whatsNewVersion: v, steps: [] });
  const list = [wn('2.0.2'), wn('2.1.0'), wn('2.0.10')];
  it('so sánh phiên bản theo số', () => {
    expect(compareVersions('2.0.10', '2.0.9')).toBe(1);
    expect(compareVersions('2.0.2', '2.0.2')).toBe(0);
    expect(compareVersions('2.0', '2.0.1')).toBe(-1);
  });
  it('chỉ hiện sau khi cập nhật, một lần, lấy bản mới nhất trong khoảng', () => {
    expect(pendingWhatsNew(list, null, '2.0.2')).toBeNull(); // người dùng mới: không hiện
    expect(pendingWhatsNew(list, '2.0.2', '2.0.2')).toBeNull(); // chưa cập nhật
    expect(pendingWhatsNew(list, '2.0.1', '2.0.2')?.id).toBe('wn-2.0.2');
    expect(pendingWhatsNew(list, '2.0.1', '2.0.10')?.id).toBe('wn-2.0.10');
    expect(pendingWhatsNew(list, '2.0.1', '3.0.0')?.id).toBe('wn-2.1.0');
    expect(pendingWhatsNew(list, '2.1.0', '3.0.0')).toBeNull();
  });
  it('tour Có gì mới (nếu có) không vượt phiên bản hiện tại trong package.json', () => {
    // Bản 0.1.0 là bản đầu tiên nên chưa có tour Có gì mới.
    const pkg = JSON.parse(fs.readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8')) as { version: string };
    for (const t of TOURS.filter((x) => x.whatsNewVersion)) expect(compareVersions(t.whatsNewVersion!, pkg.version), t.id).toBeLessThanOrEqual(0);
  });
});

describe('Nội dung tour', () => {
  it('Nhận / trả phòng: các bước trong đặt phòng chỉ vào khối luôn có ở mọi trạng thái (tổng "Bước x/y" không đổi)', () => {
    // Lỗi cũ: chỉ vào nút Nhận phòng / Trả phòng… chỉ hiện ở vài trạng thái => mở khách đang ở thì tổng giảm 8 → 7.
    const steps = TOURS.find((x) => x.id === 'stay')!.steps;
    const inside = steps.slice(steps.findIndex((s) => s.target === 'bookings-list') + 1).map((s) => s.target as string);
    expect(inside.length).toBeGreaterThanOrEqual(5);
    const src = fs.readFileSync(new URL('../pages/BookingDetail.tsx', import.meta.url), 'utf8').split(/\r?\n/);
    for (const target of new Set(inside)) {
      const i = src.findIndex((l) => l.includes(`data-tour="${target}"`));
      expect(i, target).toBeGreaterThan(-1);
      // không nằm trong một điều kiện {… && (…)} của trạng thái đặt phòng / quyền
      expect(src[i]!.trimStart().startsWith('<div'), target).toBe(true);
      expect(src[i - 1]!.trimEnd().endsWith('&& ('), target).toBe(false);
    }
  });

  it('Nhận / trả phòng: chỉ đi tiếp khi nội dung đặt phòng đã vẽ, và bước kế chính là phần đó', () => {
    // Lỗi cũ: đi tiếp theo đường dẫn, bước kế là nút chỉ có ở vài trạng thái => chờ hết hạn rồi mới hiện bước sau,
    // trong lúc đó popover cũ "Xong" vẫn còn, bấm vào là kết thúc tour.
    const steps = TOURS.find((x) => x.id === 'stay')!.steps;
    const i = steps.findIndex((s) => s.target === 'bookings-list');
    expect(i).toBeGreaterThan(-1);
    const appear = steps[i]!.advanceWhen?.appear;
    expect(appear).toBe('bk-bill');
    expect(steps[i + 1]!.target).toBe(appear);
    // Phần tử đó luôn được vẽ trong màn đặt phòng (không nằm trong điều kiện trạng thái)
    const src = fs.readFileSync(new URL('../pages/BookingDetail.tsx', import.meta.url), 'utf8');
    const at = src.indexOf('data-tour="bk-bill"');
    expect(at).toBeGreaterThan(-1);
    expect(src.slice(Math.max(0, at - 40), at)).not.toMatch(/&&\s*\(?\s*<div\s*$/);
  });

  it('mã tour không trùng, mỗi tour có bước, checklist trỏ tới tour có thật', () => {
    const ids = TOURS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOURS) expect(t.steps.length, t.id).toBeGreaterThan(0);
    for (const c of CHECKLIST) expect(ids, c.id).toContain(c.tourId);
  });

  it('mọi câu hiển thị đều có bản dịch tiếng Anh', () => {
    const texts = new Set<string>();
    for (const t of TOURS) {
      texts.add(t.title).add(t.summary);
      for (const s of t.steps) texts.add(s.title).add(s.body);
    }
    for (const c of CHECKLIST) texts.add(c.title);
    for (const j of JOURNEYS) texts.add(j.title).add(j.summary);
    for (const t of TOURS) if (t.screen) texts.add(t.screen);
    const missing = [...texts].filter((x) => EN[x] === undefined);
    expect(missing).toEqual([]);
  });

  it('mọi câu t()/ot() trong giao diện module có bản dịch', () => {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const src = ['components.tsx', 'engine.ts'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const keys = [...src.matchAll(/\bot\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
    expect(keys.length).toBeGreaterThan(10);
    expect(keys.filter((k) => EN[k] === undefined)).toEqual([]);
  });
});

describe('Selector data-tour có trong giao diện', () => {
  // Kiểm tra tĩnh: mỗi tên data-tour mà tour dùng phải được gắn trong mã nguồn giao diện.
  // Kiểm tra trên màn hình thật (desktop + điện thoại): scripts/tour-selectors.e2e.ts (Playwright).
  const webSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name)) files.push(p);
    }
  };
  walk(webSrc);
  const declared = new Set<string>();
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/data-tour="([^"]+)"/g)) declared.add(m[1]!);

  for (const t of TOURS) {
    it(`tour ${t.id}`, () => {
      const missing: string[] = [];
      for (const s of t.steps) {
        const names = s.target ? (Array.isArray(s.target) ? s.target : [s.target]) : [];
        if (names.length && !names.some((n) => declared.has(n))) missing.push(names.join(' | '));
        if (s.advanceWhen?.appear && !declared.has(s.advanceWhen.appear)) missing.push(s.advanceWhen.appear);
        for (const n of names) if (!declared.has(n)) expect.soft(declared.has(n), `data-tour="${n}" (tour ${t.id})`).toBe(true);
      }
      expect(missing).toEqual([]);
    });
  }
});
