// SPDX-License-Identifier: GPL-3.0-or-later
// Giao diện tính ngày / giờ theo múi giờ của cơ sở, không theo máy đang mở.
// Test chạy với TZ=UTC; cơ sở ở Việt Nam (UTC+7) => lỗi cũ (dùng giờ máy) lệch 7 tiếng.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromZonedInput, setZone, toZonedInput, zonedDay } from './zone.ts';
import { dayAt, fromLocalInput, isoDay, toLocalInput } from './hotel.ts';
import { fmtDateTime, monthStartMs, todayIso } from './format.ts';

const VN = 'Asia/Ho_Chi_Minh';
// 19/12/2026 23:30 giờ Việt Nam = 16:30 UTC
const T = Date.UTC(2026, 11, 19, 16, 30);

beforeEach(() => setZone(VN));
afterEach(() => {
  setZone(undefined);
  vi.useRealTimers();
});

describe('múi giờ của cơ sở', () => {
  it('ô nhập datetime-local hiện và đọc theo giờ cơ sở', () => {
    expect(toZonedInput(T)).toBe('2026-12-19T23:30');
    expect(toLocalInput(T)).toBe('2026-12-19T23:30');
    expect(fromZonedInput('2026-12-20T14:00')).toBe(Date.UTC(2026, 11, 20, 7, 0));
    expect(fromLocalInput(toLocalInput(T))).toBe(T);
    expect(fromLocalInput('')).toBe(0);
  });

  it('ngày nghiệp vụ theo giờ cơ sở: 23:30 VN vẫn là ngày 19, 00:30 VN đã là ngày 20', () => {
    expect(zonedDay(T)).toBe('2026-12-19');
    expect(isoDay(T + 60 * 60_000)).toBe('2026-12-20');
  });

  it('mặc định nhận 14:00 ngày mai, hôm nay, đầu tháng theo giờ cơ sở', () => {
    vi.useFakeTimers();
    vi.setSystemTime(T + 60 * 60_000); // 00:30 ngày 20 giờ VN, còn là 17:30 ngày 19 theo UTC
    expect(todayIso()).toBe('2026-12-20');
    expect(dayAt(1, '14:00')).toBe(Date.UTC(2026, 11, 21, 7, 0));
    expect(monthStartMs()).toBe(Date.UTC(2026, 10, 30, 17, 0));
  });

  it('hiển thị giờ theo giờ cơ sở', () => {
    expect(fmtDateTime(T)).toContain('23:30');
    expect(fmtDateTime(T)).toContain('19/12/2026');
  });
});
