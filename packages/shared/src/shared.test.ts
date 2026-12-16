// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY, dayTimeToMs, localDay, normalizeSearch, permissionsOf, priceStay, roleCan, translate, type RateSnapshot } from './index.ts';

const TZ = 'Asia/Ho_Chi_Minh';
const at = (day: string, hm: string) => dayTimeToMs(day, hm, TZ);
const RATE: RateSnapshot = { typeId: 't', typeName: 'Đôi', capacity: 2, hourFirst: 80_000, hourNext: 30_000, overnight: 250_000, daily: 400_000, extraGuestFee: 100_000 };
const P = DEFAULT_POLICY;
const price = (type: 'hour' | 'overnight' | 'day', a: number, b: number, guests = 2) => priceStay(type, RATE, P, a, b, guests, TZ);

describe('shared', () => {
  it('chuẩn hóa tìm kiếm tiếng Việt', () => {
    expect(normalizeSearch('  Đường  Phố Hà Nội ')).toBe('duong pho ha noi');
  });

  it('quyền theo vai trò (đặc tả mục 9)', () => {
    expect(roleCan('owner', 'settings.manage')).toBe(true);
    expect(roleCan('manager', 'payment.refund')).toBe(true);
    expect(roleCan('manager', 'settings.manage')).toBe(false);
    expect(roleCan('receptionist', 'stay.checkout')).toBe(true);
    expect(roleCan('receptionist', 'price.override')).toBe(false);
    expect(roleCan('receptionist', 'payment.debt')).toBe(false);
    expect(roleCan('housekeeper', 'housekeeping.update')).toBe(true);
    expect(permissionsOf('housekeeper')).toEqual(['room.view', 'housekeeping.update', 'charge.add']);
  });

  it('dịch câu có tham số', () => {
    expect(translate('vi', 'Xin chào {name}', { name: 'An' })).toBe('Xin chào An');
  });

  it('giờ địa phương ↔ UTC theo múi giờ cơ sở', () => {
    const ms = at('2026-12-16', '14:00');
    expect(new Date(ms).toISOString()).toBe('2026-12-16T07:00:00.000Z');
    expect(localDay(at('2026-12-16', '23:30'), TZ)).toBe('2026-12-16');
  });
});

describe('tính tiền phòng (docs/02-dac-ta.md mục 5)', () => {
  const D = '2026-12-16';
  const D1 = '2026-12-17';
  const D2 = '2026-12-18';

  it('BR-07 theo giờ: giờ đầu + giờ tiếp, có phút ân hạn', () => {
    expect(price('hour', at(D, '14:00'), at(D, '15:10')).total).toBe(80_000);
    expect(price('hour', at(D, '14:00'), at(D, '15:20')).total).toBe(110_000);
    expect(price('hour', at(D, '14:00'), at(D, '23:00')).total).toBe(80_000 + 8 * 30_000);
  });

  it('BR-07 theo giờ vượt giá ngày thì chỉ thu bằng giá ngày', () => {
    const r = price('hour', at(D, '14:00'), at(D1, '02:00'));
    expect(r.total).toBe(400_000);
    expect(r.lines[0]!.label).toBe('Tiền phòng (tối đa bằng giá ngày)');
  });

  it('BR-08 theo giờ / qua đêm quá 24 giờ tự chuyển sang theo ngày', () => {
    const r = price('hour', at(D, '14:00'), at(D2, '12:00'));
    expect(r.rateType).toBe('day');
    expect(r.total).toBe(800_000);
  });

  it('qua đêm: trong khung một giá, nhận sớm / trả muộn tính theo giờ', () => {
    expect(price('overnight', at(D, '21:00'), at(D1, '11:00')).total).toBe(250_000);
    expect(price('overnight', at(D, '18:00'), at(D1, '12:00')).total).toBe(250_000 + 2 * 30_000);
    expect(price('overnight', at(D, '22:00'), at(D1, '13:30')).total).toBe(250_000 + 2 * 30_000);
    // nhận lúc 1 giờ sáng vẫn thuộc đêm hôm trước
    expect(price('overnight', at(D1, '01:00'), at(D1, '11:00')).total).toBe(250_000);
  });

  it('theo ngày: số đêm theo ngày lịch, phụ thu nhận sớm / trả muộn theo bậc', () => {
    expect(price('day', at(D, '14:00'), at(D2, '12:00')).total).toBe(800_000);
    expect(price('day', at(D, '14:00'), at(D2, '12:10')).total).toBe(800_000); // trong 15 phút ân hạn
    expect(price('day', at(D, '08:00'), at(D1, '12:00')).total).toBe(400_000 + 200_000); // trước 9h: 50%
    expect(price('day', at(D, '04:00'), at(D1, '12:00')).total).toBe(800_000); // trước 5h: 100%
    expect(price('day', at(D, '11:00'), at(D1, '12:00')).total).toBe(400_000 + 120_000); // trước 14h: 30%
    expect(price('day', at(D, '14:00'), at(D1, '16:00')).total).toBe(400_000 + 200_000); // tới 18h: 50%
    expect(price('day', at(D, '14:00'), at(D1, '19:00')).total).toBe(800_000); // sau 18h: 100%
  });

  it('phụ thu thêm khách vượt số khách tiêu chuẩn', () => {
    const r = price('day', at(D, '14:00'), at(D2, '12:00'), 3);
    expect(r.lines.find((l) => l.kind === 'extra_guest')?.amount).toBe(200_000);
    expect(r.total).toBe(1_000_000);
  });
});
