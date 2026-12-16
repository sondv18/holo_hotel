// SPDX-License-Identifier: GPL-3.0-or-later
// Vai trò và quyền trong khách sạn / nhà nghỉ (docs/02-dac-ta.md mục 9 Phân quyền).

export type SystemRole = 'owner' | 'manager' | 'receptionist' | 'housekeeper' | 'accountant';
export const SYSTEM_ROLES: SystemRole[] = ['owner', 'manager', 'receptionist', 'housekeeper', 'accountant'];

export const ROLE_LABELS: Record<SystemRole, string> = {
  owner: 'Chủ cơ sở',
  manager: 'Quản lý',
  receptionist: 'Lễ tân',
  housekeeper: 'Buồng phòng',
  accountant: 'Kế toán',
};

/** Quyền. Giao diện ẩn/hiện theo quyền; máy chủ luôn kiểm lại. */
export type Permission =
  | 'room.view' // xem sơ đồ phòng, lịch đặt phòng
  | 'booking.create' // tạo đặt phòng, giữ chỗ, nhận khách vãng lai
  | 'booking.edit' // sửa ngày, gia hạn, đổi phòng, thêm khách
  | 'booking.cancel' // hủy, đánh dấu no-show
  | 'stay.checkin' // nhận phòng
  | 'stay.checkout' // trả phòng, chốt hóa đơn
  | 'charge.add' // ghi dịch vụ, minibar, giặt là, hư hỏng
  | 'charge.void' // hủy dòng dịch vụ đã ghi (cần lý do)
  | 'price.override' // giảm giá, giá thỏa thuận, điều chỉnh hóa đơn đã chốt
  | 'payment.collect' // thu cọc, thu tiền
  | 'payment.refund' // hoàn tiền vượt số khách trả thừa
  | 'payment.debt' // cho trả phòng còn nợ (ghi công nợ)
  | 'housekeeping.update' // đánh dấu sạch / bẩn / bảo trì
  | 'shift.manage' // mở / đóng ca lễ tân của mình
  | 'report.view' // báo cáo, xuất Excel
  | 'audit.view' // nhật ký thao tác
  | 'catalog.manage' // danh mục dịch vụ, minibar
  | 'venue.manage' // tầng/khu, loại phòng, phòng, bảng giá
  | 'settings.manage' // thông tin cơ sở, chính sách giờ vào/ra
  | 'users.manage'; // tài khoản đăng nhập

const ALL: Permission[] = [
  'room.view',
  'booking.create',
  'booking.edit',
  'booking.cancel',
  'stay.checkin',
  'stay.checkout',
  'charge.add',
  'charge.void',
  'price.override',
  'payment.collect',
  'payment.refund',
  'payment.debt',
  'housekeeping.update',
  'shift.manage',
  'report.view',
  'audit.view',
  'catalog.manage',
  'venue.manage',
  'settings.manage',
  'users.manage',
];

const MATRIX: Record<SystemRole, Permission[]> = {
  owner: ALL,
  manager: ALL.filter((p) => p !== 'settings.manage' && p !== 'users.manage'),
  receptionist: [
    'room.view',
    'booking.create',
    'booking.edit',
    'booking.cancel',
    'stay.checkin',
    'stay.checkout',
    'charge.add',
    'payment.collect',
    'housekeeping.update',
    'shift.manage',
  ],
  housekeeper: ['room.view', 'housekeeping.update', 'charge.add'],
  accountant: ['room.view', 'report.view', 'audit.view', 'payment.collect'],
};

export function roleCan(role: SystemRole, p: Permission): boolean {
  return MATRIX[role]?.includes(p) ?? false;
}

export function permissionsOf(role: SystemRole): Permission[] {
  return [...(MATRIX[role] ?? [])];
}

export const isOwner = (r: SystemRole) => r === 'owner';
