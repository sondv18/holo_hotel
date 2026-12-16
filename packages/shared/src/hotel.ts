// SPDX-License-Identifier: GPL-3.0-or-later
// Schema dữ liệu vào (Zod) và DTO của nghiệp vụ lưu trú: tầng/khu, loại phòng, phòng, dịch vụ,
// đặt phòng, lưu trú, dịch vụ phát sinh, thanh toán, hóa đơn, ca lễ tân, báo cáo.
import { z } from 'zod';
import type { Policy, PriceLine, RateSnapshot, RateType } from './pricing.ts';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(100_000_000_000);
const ms = z.number().int().min(0);
const hm = z.string().regex(/^([01]\d|2[0-4]):[0-5]\d$/, 'Giờ dạng HH:mm');
const reason = str(300).min(2, 'Nhập lý do');
const clientKey = str(80).min(8);
export const PayMethod = z.enum(['cash', 'transfer', 'card']);
export type PayMethod = z.infer<typeof PayMethod>;
const rateType = z.enum(['hour', 'overnight', 'day']);

// ---------- tầng / khu
export const AreaInput = z.object({ name: str(80).min(1, 'Nhập tên'), sort: z.number().int().default(0), active: z.boolean().default(true) });
export interface AreaDto {
  id: string;
  name: string;
  sort: number;
  active: boolean;
}

// ---------- loại phòng & bảng giá
export const RoomTypeInput = z.object({
  name: str(80).min(1, 'Nhập tên loại phòng'),
  capacity: z.number().int().min(1).max(30).default(2),
  maxGuests: z.number().int().min(1).max(50).default(3),
  hourFirst: money.default(0),
  hourNext: money.default(0),
  overnight: money.default(0),
  daily: money.default(0),
  extraGuestFee: money.default(0),
  note: str(300).default(''),
  sort: z.number().int().default(0),
  active: z.boolean().default(true),
});
export interface RoomTypeDto extends z.infer<typeof RoomTypeInput> {
  id: string;
}

// ---------- phòng
export const RoomInput = z.object({
  areaId: z.string().min(1),
  typeId: z.string().min(1),
  name: str(40).min(1, 'Nhập tên phòng'),
  note: str(300).default(''),
  sort: z.number().int().default(0),
  active: z.boolean().default(true),
});
export type Housekeeping = 'clean' | 'dirty';
export interface RoomDto {
  id: string;
  areaId: string;
  typeId: string;
  name: string;
  note: string;
  sort: number;
  active: boolean;
  housekeeping: Housekeeping;
  maintenance: boolean;
  maintenanceNote: string;
}
export const HousekeepingInput = z.object({ status: z.enum(['clean', 'dirty']), note: str(300).default('') });
export const MaintenanceInput = z.object({ on: z.boolean(), note: str(300).default('') });

// ---------- danh mục dịch vụ / minibar
export const CHARGE_KINDS = ['service', 'minibar', 'laundry', 'food', 'damage', 'surcharge', 'other'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];
export const CHARGE_KIND_LABELS: Record<ChargeKind, string> = {
  service: 'Dịch vụ',
  minibar: 'Minibar',
  laundry: 'Giặt là',
  food: 'Ăn uống',
  damage: 'Hư hỏng / mất đồ',
  surcharge: 'Phụ thu',
  other: 'Khác',
};
export const CatalogItemInput = z.object({
  name: str(120).min(1, 'Nhập tên'),
  kind: z.enum(CHARGE_KINDS).default('service'),
  unit: str(20).default(''),
  price: money,
  sort: z.number().int().default(0),
  active: z.boolean().default(true),
});
export interface CatalogItemDto extends z.infer<typeof CatalogItemInput> {
  id: string;
}

// ---------- khách lưu trú (thông tin theo quy định thông báo lưu trú)
export const ID_TYPES = ['cccd', 'passport', 'other'] as const;
export const GuestInput = z.object({
  fullName: str(120).min(1, 'Nhập họ tên khách'),
  phone: str(30).default(''),
  idType: z.enum(ID_TYPES).default('cccd'),
  idNo: str(40).default(''),
  dob: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(''),
  gender: z.enum(['', 'male', 'female', 'other']).default(''),
  nationality: str(60).default('Việt Nam'),
  address: str(300).default(''),
  primary: z.boolean().default(false),
});
export interface GuestDto extends z.infer<typeof GuestInput> {
  id: string;
}

// ---------- đặt phòng
export const BOOKING_SOURCES = ['walkin', 'phone', 'online', 'ota', 'other'] as const;
export const BookingInput = z.object({
  clientKey,
  roomTypeId: z.string().min(1),
  roomId: z.string().min(1).nullable().default(null),
  rateType: rateType.default('day'),
  checkInPlan: ms,
  checkOutPlan: ms,
  adults: z.number().int().min(1).max(50).default(1),
  children: z.number().int().min(0).max(50).default(0),
  guestName: str(120).min(1, 'Nhập tên khách'),
  guestPhone: str(30).default(''),
  source: z.enum(BOOKING_SOURCES).default('phone'),
  note: str(500).default(''),
  /** true = giữ chỗ có hạn (chưa cọc), hết hạn tự nhả phòng; false = xác nhận ngay. */
  hold: z.boolean().default(false),
  holdMinutes: z.number().int().min(5).max(7 * 24 * 60).optional(),
  deposit: z.object({ method: PayMethod, amount: money.min(1) }).nullable().default(null),
});
/** Khách vãng lai: tạo đặt phòng và nhận phòng ngay. */
export const WalkinInput = BookingInput.omit({ hold: true, holdMinutes: true, checkInPlan: true, source: true }).extend({
  roomId: z.string().min(1),
  guests: z.array(GuestInput).min(1).max(30),
});
export const CheckinInput = z.object({ roomId: z.string().min(1).nullable().default(null), guests: z.array(GuestInput).min(1).max(30) });
export const DatesInput = z.object({ checkInPlan: ms.optional(), checkOutPlan: ms, reason: str(300).default('') });
export const MoveInput = z.object({ roomId: z.string().min(1), reason, applyNewRate: z.boolean().default(false) });
export const RateInput = z.object({
  rateType,
  hourFirst: money,
  hourNext: money,
  overnight: money,
  daily: money,
  extraGuestFee: money,
  reason,
});
export const DiscountInput = z.object({ amount: money, reason: str(300).default('') });
export const AddGuestInput = GuestInput;
export const ChargeInput = z.object({
  clientKey,
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1).nullable().default(null),
        kind: z.enum(CHARGE_KINDS).default('service'),
        name: str(120).default(''),
        unitPrice: money.optional(),
        qty: z.number().int().min(1).max(999),
        note: str(300).default(''),
      }),
    )
    .min(1)
    .max(50),
});
export const VoidInput = z.object({ reason });
export const PaymentInput = z.object({ clientKey, kind: z.enum(['deposit', 'payment']).default('payment'), method: PayMethod, amount: money.min(1), note: str(300).default('') });
export const RefundInput = z.object({ clientKey, method: PayMethod, amount: money.min(1), reason });
export const CheckoutInput = z.object({
  clientKey,
  payments: z.array(z.object({ method: PayMethod, amount: money.min(1) })).max(10).default([]),
  /** Còn thiếu thì ghi công nợ (cần quyền payment.debt). */
  allowDebt: z.boolean().default(false),
  debtReason: str(300).default(''),
  /** Khách cọc dư: trả lại phần thừa bằng hình thức này. */
  refundMethod: PayMethod.default('cash'),
  note: str(500).default(''),
});
export const CancelInput = z.object({
  reason,
  noShow: z.boolean().default(false),
  /** Số tiền cọc hoàn lại khách; phần còn lại giữ làm phí hủy. */
  refundAmount: money.default(0),
  refundMethod: PayMethod.default('cash'),
});
export const AdjustInput = z.object({ amount: z.number().int().min(-100_000_000_000).max(100_000_000_000).refine((n) => n !== 0, 'Số tiền điều chỉnh khác 0'), reason });
export const ShiftOpenInput = z.object({ openingCash: money.default(0) });
export const ShiftCloseInput = z.object({ countedCash: money, note: str(500).default('') });

export const PolicyInput = z.object({
  checkinTime: hm,
  checkoutTime: hm,
  overnightStart: hm,
  overnightEnd: hm,
  graceMinutes: z.number().int().min(0).max(180),
  hourFirstMinutes: z.number().int().min(30).max(600),
  early: z.array(z.object({ at: hm, percent: z.number().int().min(0).max(200) })).max(6),
  late: z.array(z.object({ at: hm, percent: z.number().int().min(0).max(200) })).max(6),
  holdMinutes: z.number().int().min(5).max(7 * 24 * 60),
  requireIdAtCheckin: z.boolean(),
});

export const BookingQuery = z.object({
  q: str(100).optional(),
  status: z.enum(['', 'hold', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show', 'active', 'debt']).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
});

export type BookingStatus = 'hold' | 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled' | 'no_show';
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  hold: 'Giữ chỗ',
  confirmed: 'Đã xác nhận',
  checked_in: 'Đang ở',
  checked_out: 'Đã trả phòng',
  cancelled: 'Đã hủy',
  no_show: 'Không đến',
};

export interface ChargeDto {
  id: string;
  kind: ChargeKind;
  name: string;
  unitPrice: number;
  qty: number;
  amount: number;
  note: string;
  voided: boolean;
  voidReason: string;
  createdAt: number;
  userName: string;
}

export interface PaymentDto {
  id: string;
  kind: 'deposit' | 'payment' | 'refund';
  method: PayMethod;
  amount: number;
  note: string;
  createdAt: number;
  userName: string;
}

export interface BillDto {
  /** Mốc tính tiền (trả phòng thật hoặc giờ hiện tại nếu đang ở). */
  asOf: number;
  rateType: RateType;
  nights: number;
  roomLines: PriceLine[];
  roomTotal: number;
  serviceTotal: number;
  discount: number;
  adjustments: number;
  total: number;
  /** Đã thu ròng (cọc + thu − hoàn). */
  paid: number;
  /** Còn phải thu (âm = khách trả thừa). */
  balance: number;
}

export interface InvoiceDto {
  id: string;
  code: string;
  bookingId: string;
  kind: 'stay' | 'forfeit';
  status: 'paid' | 'debt';
  total: number;
  paid: number;
  debt: number;
  createdAt: number;
  adjustments: { id: string; amount: number; reason: string; createdAt: number; userName: string }[];
}

export interface BookingDto {
  id: string;
  code: string;
  status: BookingStatus;
  /** Giữ chỗ đã quá hạn (không còn chặn phòng). */
  holdExpired: boolean;
  holdUntil: number | null;
  source: string;
  roomTypeId: string;
  roomTypeName: string;
  roomId: string | null;
  roomName: string;
  rateType: RateType;
  rate: RateSnapshot;
  policy: Policy;
  checkInPlan: number;
  checkOutPlan: number;
  checkInAt: number | null;
  checkOutAt: number | null;
  adults: number;
  children: number;
  guestName: string;
  guestPhone: string;
  note: string;
  discount: number;
  discountReason: string;
  cancelReason: string;
  guests: GuestDto[];
  charges: ChargeDto[];
  payments: PaymentDto[];
  roomHistory: { roomName: string; fromAt: number; toAt: number | null; reason: string }[];
  bill: BillDto;
  invoice: InvoiceDto | null;
  createdAt: number;
  createdByName: string;
}

export interface BookingListItemDto {
  id: string;
  code: string;
  status: BookingStatus;
  holdExpired: boolean;
  guestName: string;
  guestPhone: string;
  roomName: string;
  roomTypeName: string;
  rateType: RateType;
  checkInPlan: number;
  checkOutPlan: number;
  checkInAt: number | null;
  checkOutAt: number | null;
  total: number;
  paid: number;
  balance: number;
  source: string;
}

// ---------- sơ đồ phòng
/** Trạng thái phòng suy ra (BR-04): bảo trì > đang ở > bẩn > sắp đến > trống sạch. */
export type RoomStatus = 'free' | 'arriving' | 'occupied' | 'due_out' | 'overdue' | 'dirty' | 'maintenance';
export interface MapRoomDto {
  id: string;
  name: string;
  typeId: string;
  typeName: string;
  capacity: number;
  status: RoomStatus;
  housekeeping: Housekeeping;
  maintenance: boolean;
  maintenanceNote: string;
  /** Lượt đang ở. */
  stay: { bookingId: string; code: string; guestName: string; checkInAt: number; checkOutPlan: number; rateType: RateType; balance: number } | null;
  /** Đặt phòng sắp đến hôm nay. */
  arrival: { bookingId: string; code: string; guestName: string; checkInPlan: number } | null;
}
export interface RoomMapDto {
  areas: { id: string; name: string; rooms: MapRoomDto[] }[];
  counts: Record<RoomStatus, number>;
}

// ---------- lịch đặt phòng
export interface CalendarDto {
  from: number;
  to: number;
  days: string[];
  rooms: { id: string; name: string; typeId: string; typeName: string; areaName: string; maintenance: boolean }[];
  bookings: { id: string; code: string; roomId: string | null; roomTypeId: string; guestName: string; status: BookingStatus; holdExpired: boolean; start: number; end: number }[];
}

export interface AvailabilityDto {
  types: { typeId: string; typeName: string; total: number; free: number; freeRooms: { id: string; name: string; housekeeping: Housekeeping; maintenance: boolean }[] }[];
}

// ---------- ca lễ tân
export interface ShiftDto {
  id: string;
  userId: string;
  userName: string;
  openedAt: number;
  closedAt: number | null;
  openingCash: number;
  cashIn: number;
  cashOut: number;
  expectedCash: number;
  countedCash: number | null;
  diff: number | null;
  note: string;
  byMethod: Record<string, number>;
}

// ---------- báo cáo
export interface DashboardDto {
  today: string;
  roomsTotal: number;
  inHouse: number;
  arrivals: number;
  departures: number;
  overdue: number;
  dirty: number;
  maintenance: number;
  free: number;
  occupancyNow: number;
  revenueToday: number;
  collectedToday: number;
  holdsExpiring: number;
  debtTotal: number;
  arrivalsList: BookingListItemDto[];
  departuresList: BookingListItemDto[];
}

export interface ReportDto {
  from: string;
  to: string;
  roomNightsAvailable: number;
  roomNightsSold: number;
  dayUses: number;
  occupancy: number;
  adr: number;
  revpar: number;
  roomRevenue: number;
  serviceRevenue: number;
  otherRevenue: number;
  discount: number;
  revenue: number;
  collected: number;
  refunded: number;
  byMethod: Record<string, number>;
  cancelled: number;
  noShow: number;
  byDay: { day: string; sold: number; occupancy: number; revenue: number; collected: number }[];
  byType: { typeName: string; nights: number; revenue: number }[];
}

export interface AuditDto {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  meta: unknown;
  userName: string;
  createdAt: number;
}
