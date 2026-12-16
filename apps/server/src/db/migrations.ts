// SPDX-License-Identifier: GPL-3.0-or-later
// Migration chỉ THÊM MỚI, không sửa migration đã phát hành. Thời gian lưu mili-giây UTC.
// Mô hình lưu trú: tầng/khu (areas), loại phòng (room_types), phòng (rooms) — đặt phòng/lưu trú (bookings,
// booking_guests, booking_rooms) — dịch vụ phát sinh (booking_charges) — tiền (payments, invoices,
// invoice_adjustments) — ca lễ tân (shifts). Xem docs/02-dac-ta.md.

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: '0001_init',
    sql: `
CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','receptionist','housekeeper','accountant')),
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  meta_json TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_time ON audit_log(created_at);
`,
  },
  {
    // Tầng/khu, loại phòng (bảng giá giờ/qua đêm/ngày, phụ thu thêm khách), phòng.
    // Trạng thái dọn phòng (housekeeping) và bảo trì lưu trên phòng; trạng thái "đang ở / sắp đến" suy ra từ bookings.
    name: '0002_rooms',
    sql: `
CREATE TABLE areas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE room_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 2,
  max_guests INTEGER NOT NULL DEFAULT 3,
  hour_first INTEGER NOT NULL DEFAULT 0,
  hour_next INTEGER NOT NULL DEFAULT 0,
  overnight INTEGER NOT NULL DEFAULT 0,
  daily INTEGER NOT NULL DEFAULT 0,
  extra_guest_fee INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  area_id TEXT NOT NULL REFERENCES areas(id),
  type_id TEXT NOT NULL REFERENCES room_types(id),
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  housekeeping TEXT NOT NULL DEFAULT 'clean' CHECK (housekeeping IN ('clean','dirty')),
  maintenance INTEGER NOT NULL DEFAULT 0,
  maintenance_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_rooms_area ON rooms(area_id, sort);
CREATE INDEX idx_rooms_type ON rooms(type_id);
`,
  },
  {
    // Danh mục dịch vụ / minibar / giặt là (giá chốt vào dòng phát sinh lúc ghi).
    name: '0003_catalog',
    sql: `
CREATE TABLE catalog_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'service',
  unit TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
`,
  },
  {
    // Lõi đặt phòng + lưu trú. Một booking = một phòng một lượt ở (đoàn nhiều phòng = nhiều booking).
    // Khoảng chiếm phòng: [check_in_at ?? check_in_plan, đang ở ? max(check_out_plan, now) : check_out_plan).
    // Chống trùng ở tầng nghiệp vụ trong transaction BEGIN IMMEDIATE (BR-01).
    name: '0004_bookings',
    sql: `
CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  client_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('hold','confirmed','checked_in','checked_out','cancelled','no_show')),
  hold_until INTEGER,
  source TEXT NOT NULL DEFAULT 'phone',
  room_type_id TEXT NOT NULL REFERENCES room_types(id),
  room_id TEXT REFERENCES rooms(id),
  rate_type TEXT NOT NULL CHECK (rate_type IN ('hour','overnight','day')),
  rate_json TEXT NOT NULL,
  policy_json TEXT NOT NULL,
  check_in_plan INTEGER NOT NULL,
  check_out_plan INTEGER NOT NULL,
  check_in_at INTEGER,
  check_out_at INTEGER,
  adults INTEGER NOT NULL DEFAULT 1,
  children INTEGER NOT NULL DEFAULT 0,
  guest_name TEXT NOT NULL,
  guest_phone TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  discount INTEGER NOT NULL DEFAULT 0,
  discount_reason TEXT NOT NULL DEFAULT '',
  cancel_reason TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (check_out_plan > check_in_plan)
);
CREATE INDEX idx_bookings_room ON bookings(room_id, status);
CREATE INDEX idx_bookings_type ON bookings(room_type_id, status);
CREATE INDEX idx_bookings_plan ON bookings(check_in_plan, check_out_plan);
CREATE INDEX idx_bookings_status ON bookings(status);

-- Khách lưu trú (thông tin cần thiết để thông báo lưu trú). Dữ liệu cá nhân: chỉ người có quyền xem.
CREATE TABLE booking_guests (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  id_type TEXT NOT NULL DEFAULT 'cccd',
  id_no TEXT NOT NULL DEFAULT '',
  dob TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_booking_guests ON booking_guests(booking_id);

-- Lịch sử phòng của một lượt ở (đổi phòng giữ lịch sử từng đoạn — BR-10).
CREATE TABLE booking_rooms (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  from_at INTEGER NOT NULL,
  to_at INTEGER,
  reason TEXT NOT NULL DEFAULT '',
  user_id TEXT
);
CREATE INDEX idx_booking_rooms ON booking_rooms(booking_id, from_at);

-- Dịch vụ phát sinh (minibar, giặt là, hư hỏng…). Hủy dòng = đánh dấu voided kèm lý do, không xóa.
CREATE TABLE booking_charges (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  client_key TEXT NOT NULL,
  item_id TEXT,
  kind TEXT NOT NULL DEFAULT 'service',
  name TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  voided INTEGER NOT NULL DEFAULT 0,
  void_reason TEXT NOT NULL DEFAULT '',
  voided_by TEXT,
  voided_at INTEGER,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_booking_charges ON booking_charges(booking_id);
CREATE INDEX idx_booking_charges_key ON booking_charges(client_key);

-- Ca lễ tân: đối soát tiền mặt cuối ca.
CREATE TABLE shifts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  opened_at INTEGER NOT NULL,
  opening_cash INTEGER NOT NULL DEFAULT 0,
  closed_at INTEGER,
  counted_cash INTEGER,
  expected_cash INTEGER,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_shifts_user ON shifts(user_id, closed_at);

-- Mọi khoản tiền: cọc, thu, hoàn. client_key chống ghi trùng khi mất mạng gửi lại (BR-14).
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  client_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('deposit','payment','refund')),
  method TEXT NOT NULL CHECK (method IN ('cash','transfer','card')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '',
  shift_id TEXT REFERENCES shifts(id),
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_payments_booking ON payments(booking_id);
CREATE INDEX idx_payments_time ON payments(created_at);

-- Hóa đơn chốt khi trả phòng (stay) hoặc khi hủy/no-show giữ cọc (forfeit). Đã chốt không sửa:
-- điều chỉnh bằng chứng từ liên kết invoice_adjustments (BR-17).
CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'stay' CHECK (kind IN ('stay','forfeit')),
  lines_json TEXT NOT NULL DEFAULT '[]',
  room_amount INTEGER NOT NULL DEFAULT 0,
  service_amount INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  nights INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_invoices_booking ON invoices(booking_id);
CREATE INDEX idx_invoices_time ON invoices(created_at);

CREATE TABLE invoice_adjustments (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_invoice_adj ON invoice_adjustments(invoice_id);
`,
  },
];
