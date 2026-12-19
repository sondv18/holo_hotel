// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ kiện cho checklist người mới, đọc từ API có sẵn (chỉ GET, không sửa server).
// Mỗi dữ kiện đọc riêng: lỗi/thiếu quyền => undefined (coi như chưa biết, việc đó chưa đánh dấu).
import { apiGet } from './adapter.ts';
import type { Facts, Viewer } from './types.ts';

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

export async function loadFacts(v: Viewer): Promise<Facts> {
  const has = (p: string) => v.permissions.includes(p);
  const [shop, rooms, users, bookings, checkedOut] = await Promise.all([
    safe(() => apiGet<{ phone?: string | null; address?: string | null }>('/shop')),
    safe(() => apiGet<unknown[]>('/rooms')),
    has('users.manage') ? safe(() => apiGet<unknown[]>('/users')) : undefined,
    has('room.view') ? safe(() => apiGet<unknown[]>('/bookings?limit=1')) : undefined,
    has('room.view') ? safe(() => apiGet<unknown[]>('/bookings?status=checked_out&limit=1')) : undefined,
  ]);
  return {
    shopInfo: shop ? !!(shop.phone?.trim() || shop.address?.trim()) : undefined,
    hasRooms: Array.isArray(rooms) ? rooms.length > 0 : undefined,
    // Tài khoản chủ cơ sở luôn có; có thêm ít nhất một người nữa là đã tạo nhân viên
    hasStaff: Array.isArray(users) ? users.length > 1 : undefined,
    hasBooking: Array.isArray(bookings) ? bookings.length > 0 : undefined,
    hasCheckout: Array.isArray(checkedOut) ? checkedOut.length > 0 : undefined,
  };
}
