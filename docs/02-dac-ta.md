# 02 · Đặc tả nghiệp vụ và kỹ thuật — HOLO Hotel

Tiền lưu **số nguyên đồng**. Thời gian lưu **mili-giây UTC**; giờ nhận / trả, "ngày" của báo cáo và mã
chứng từ trong ngày tính theo **múi giờ của cơ sở** (Cài đặt → Cơ sở; để trống thì theo máy chủ).

Nguyên tắc giữ từ khuôn HOLO: máy chủ **luôn tự tính tiền** (không tin số giao diện gửi lên); giá và
chính sách **chốt (snapshot)** vào đặt phòng; mỗi thao tác ghi tiền có `clientKey` chống gửi trùng;
mọi thao tác sửa / hủy / giảm giá ghi **người, thời điểm, lý do** vào nhật ký (`audit_log`).

Mã quy tắc **BR-xx** dùng làm tên test (`tests/booking.test.ts`, `packages/shared/src/shared.test.ts`).

---

## 1. Phòng & giá
- **Tầng / khu** (`areas`): `name`, `sort`, `active`.
- **Loại phòng** (`room_types`): `name`, `capacity` (khách tiêu chuẩn), `max_guests`, giá
  `hour_first` (giờ đầu), `hour_next` (mỗi giờ tiếp), `overnight` (qua đêm), `daily` (ngày),
  `extra_guest_fee` (mỗi khách thêm / đêm), `active`.
- **Phòng** (`rooms`): `area_id`, `type_id`, `name`, `sort`, `active`, `housekeeping`
  (`clean` / `dirty`), `maintenance` + `maintenance_note`. Không đổi loại / ngừng dùng phòng còn đặt
  phòng đang hiệu lực.
- **Chính sách** (cài đặt `policy`, áp cho đặt phòng tạo mới): giờ nhận 14:00 / trả 12:00 (giá ngày),
  qua đêm 20:00 → 12:00 hôm sau, ân hạn 15 phút, giờ đầu 60 phút, mốc phụ thu nhận sớm
  (trước 05:00 → 100%, trước 09:00 → 50%, trước 14:00 → 30% giá ngày) và trả muộn (đến 15:00 → 30%,
  đến 18:00 → 50%, sau đó → 100%), giữ chỗ chưa cọc 120 phút, bắt buộc giấy tờ khách chính khi nhận.
  Mốc phải tăng dần.

## 2. Tính tiền phòng (hàm thuần `priceStay` trong `@hotel/shared`)
Đầu vào: cách tính (`hour` / `overnight` / `day`), bảng giá chốt, chính sách chốt, giờ vào, giờ ra, số
khách, múi giờ. Đầu ra: các dòng tiền (nhãn + số tiền) và tổng.
- **Theo giờ:** giờ đầu + mỗi giờ tiếp (làm tròn lên, phần lẻ ≤ ân hạn bỏ qua); tổng **không quá giá
  ngày** (BR-07).
- **Qua đêm:** giá qua đêm cho khung 20:00 → 12:00; vào trước khung / ra sau khung tính thêm theo giá
  giờ tiếp; tổng không quá giá ngày. Ở trên 24 giờ tự chuyển sang tính theo ngày.
- **Theo ngày:** số đêm = số ngày lịch giữa ngày nhận và ngày trả (tối thiểu 1); nhận sớm / trả muộn
  phụ thu theo mốc % giá ngày (BR-08); thêm khách vượt sức chứa × phí × số đêm.
- Khi đang ở, tiền tạm tính dùng giờ ra = max(giờ trả dự kiến, hiện tại) để thấy ngay phụ thu quá giờ.

## 3. Đặt phòng (`bookings`)
- Mã `DPyyMMddNNNN`. Trường chính: `type_id`, `room_id` (nullable = chưa xếp phòng), `rate_type`,
  `check_in_plan`, `check_out_plan`, `check_in_at`, `check_out_at`, `adults`, `children`, khách đặt
  (tên, điện thoại), `source` (vãng lai / điện thoại / trực tuyến / kênh OTA), `status`, `hold_until`,
  `rate_json`, `policy_json`, `discount` + lý do, `client_key` (UNIQUE), `search_text` (không dấu, để
  tìm theo tên, SĐT, số giấy tờ, mã, phòng).
- Trạng thái: `hold` (giữ chỗ) → `confirmed` → `checked_in` → `checked_out`; hoặc `cancelled` /
  `no_show`.
- **Đặt phòng đang hiệu lực** (chiếm chỗ): `confirmed`, `checked_in`, hoặc `hold` còn hạn.
- **Khoảng chiếm chỗ:** [giờ nhận thực tế hoặc dự kiến, giờ trả dự kiến). Khách đang ở quá giờ trả vẫn
  chiếm đến **hiện tại + 1 giờ** (BR-20).
- `booking_guests`: khách lưu trú (họ tên, loại / số giấy tờ, ngày sinh, giới tính, quốc tịch, địa chỉ,
  điện thoại, khách chính). `booking_rooms`: lịch sử phòng (từ / đến, lý do đổi).

## 4. Dịch vụ phát sinh
- Danh mục (`catalog_items`): dịch vụ, minibar, giặt là, ăn uống, hư hỏng / mất đồ, phụ thu, khác;
  giá bán, đơn vị, `active`.
- `booking_charges`: chốt tên, đơn giá, số lượng; `voided` + `void_reason` + người hủy. Ghi khi khách
  đang ở. Sửa đơn giá khác danh mục cần `price.override` (trừ dòng hư hỏng do lễ tân định giá).

## 5. Tiền
- `payments`: `kind` = `deposit` / `payment` / `refund`, `method` = tiền mặt / chuyển khoản / thẻ,
  `amount`, `shift_id` (ca đang mở của người thu), `client_key` UNIQUE, ghi chú.
- **Hóa đơn** (`invoices`, mã `HDyyMMddNNNN`, một đặt phòng một hóa đơn): `stay` khi trả phòng (chốt
  dòng tiền phòng, dịch vụ, giảm giá, tổng); `forfeit` khi hủy / không đến mà giữ cọc.
- Hóa đơn đã chốt **không sửa**: điều chỉnh bằng `invoice_adjustments` (số âm / dương, lý do, người)
  liên kết hóa đơn gốc (BR-17).
- Số còn phải thu = tổng (+ điều chỉnh) − (cọc + thu − hoàn). Âm = khách trả thừa.

## 6. Ca lễ tân (`shifts`)
Mở ca với tiền mặt đầu ca; mọi khoản tiền ghi vào ca đang mở của người thu. Đóng ca: tiền mặt theo sổ
= đầu ca + thu tiền mặt − hoàn tiền mặt; nhập tiền đếm được; lệch thì bắt buộc ghi lý do (BR-19).

## 7. Quy tắc nghiệp vụ
| Mã | Quy tắc |
|---|---|
| BR-01 | Cùng một phòng, hai đặt phòng đang hiệu lực **không được giao nhau** về thời gian (409 `ROOM_BOOKED`); nối tiếp đúng giờ thì được. Kiểm tra trong giao dịch `BEGIN IMMEDIATE`. |
| BR-02 | Đặt theo loại chưa xếp phòng: tại mọi thời điểm, số đặt phòng đang hiệu lực của loại **không vượt số phòng đang dùng** của loại (quét theo thời điểm, 409 `NO_AVAILABILITY`). |
| BR-03 | Giữ chỗ chưa cọc có hạn (`hold_until`); hết hạn thì tự không còn chiếm chỗ. Thu cọc thì giữ chỗ tự chuyển *Đã xác nhận*. |
| BR-04 | Trạng thái phòng **suy ra**: đang ở → Đang ở / Trả hôm nay / Quá giờ trả; bảo trì; bẩn → Chờ dọn; có khách đến hôm nay → Sắp đến; còn lại Trống sạch. |
| BR-05 | Nhận phòng: phải có phòng; khai báo khách; nếu chính sách bật thì **bắt buộc số giấy tờ khách chính**. Khách vãng lai = tạo đặt phòng + nhận phòng trong một thao tác. |
| BR-06 | Trả phòng: tính lại tiền theo giờ ra thực tế, **chốt hóa đơn**, phòng chuyển **bẩn**. |
| BR-07 | Giá giờ: giờ đầu + giờ tiếp làm tròn lên, có ân hạn; tổng không quá giá ngày. |
| BR-08 | Trên 24 giờ tính theo ngày; giá ngày có phụ thu nhận sớm / trả muộn theo mốc % giá ngày. |
| BR-09 | Gia hạn / đổi ngày kiểm tra trùng như BR-01 / BR-02 (trừ chính nó). |
| BR-10 | Đổi phòng giữ lịch sử phòng; đang ở thì phòng cũ chuyển bẩn; chọn **giữ giá đã chốt** hoặc **áp giá loại mới**. |
| BR-11 | Dịch vụ chốt giá lúc ghi; hủy dòng cần quyền `charge.void` và lý do; chỉ khi khách còn ở. |
| BR-12 | Phòng **bẩn** hoặc **bảo trì** không nhận khách; không chuyển bảo trì phòng đang có khách; bảo trì cần lý do. |
| BR-13 | Hủy trước khi nhận phòng: hoàn một phần / toàn bộ cọc (cần `payment.refund`), phần cọc giữ lại thành hóa đơn **phí hủy**. *Không đến* chỉ đánh dấu được sau giờ nhận dự kiến. |
| BR-14 | `clientKey` chống gửi trùng: tạo đặt phòng, thu tiền, ghi dịch vụ, trả phòng gửi lại không tạo bản ghi trùng. |
| BR-15 | Giảm giá, sửa giá / giá thỏa thuận cần `price.override` + lý do; ghi nhật ký giá cũ / mới. |
| BR-16 | Trả phòng thiếu tiền: chỉ người có `payment.debt` được ghi nợ, kèm lý do; thu nợ sau (không vượt số nợ). Thừa cọc thì tự hoàn. |
| BR-17 | Hóa đơn đã chốt không sửa dòng; điều chỉnh bằng chứng từ liên kết, có lý do. |
| BR-18 | Đổi bảng giá / chính sách không ảnh hưởng đặt phòng đã có (giá chốt trong `rate_json`, `policy_json`). |
| BR-19 | Đóng ca đối soát tiền mặt; lệch phải ghi lý do. |
| BR-20 | Khách ở quá giờ trả vẫn **chiếm phòng** (đến hiện tại + 1 giờ) và hiện *Quá giờ trả*; không nhận đặt phòng mới đè lên. |
| BR-21 | Máy chủ kiểm quyền mọi thao tác theo bảng quyền (mục 8); giao diện chỉ ẩn / hiện cho gọn. |

## 8. Phân quyền
| Vai trò | Quyền |
|---|---|
| Chủ cơ sở (owner) | toàn quyền |
| Quản lý (manager) | như chủ, trừ cài đặt và tài khoản |
| Lễ tân (receptionist) | xem phòng, đặt / sửa / hủy đặt phòng, nhận / trả phòng, ghi dịch vụ, thu tiền, buồng phòng, ca |
| Buồng phòng (housekeeper) | xem phòng, cập nhật sạch / bẩn / bảo trì, ghi dịch vụ (minibar, hư hỏng) |
| Kế toán (accountant) | xem phòng, báo cáo, nhật ký, thu tiền (thu nợ) |

Quyền: `room.view`, `booking.create`, `booking.edit`, `booking.cancel`, `stay.checkin`,
`stay.checkout`, `charge.add`, `charge.void`, `price.override`, `payment.collect`, `payment.refund`,
`payment.debt`, `housekeeping.update`, `shift.manage`, `report.view`, `audit.view`, `catalog.manage`,
`venue.manage`, `settings.manage`, `users.manage`. **Phân quyền theo chi nhánh** để giai đoạn 3 (bản
nhiều chi nhánh).

## 9. Báo cáo
- **Tổng quan:** công suất hiện tại, khách đến / đi hôm nay, phòng sạch / bẩn / bảo trì, doanh thu và
  thực thu hôm nay, công nợ, giữ chỗ sắp hết hạn, phòng quá giờ.
- **Báo cáo kỳ:** đêm phòng bán (đếm số lần qua nửa đêm), **công suất** = đêm bán / đêm có thể bán,
  **ADR** = tiền phòng / đêm bán, **RevPAR** = tiền phòng / đêm có thể bán, doanh thu phòng / dịch vụ
  theo hóa đơn chốt + điều chỉnh, thực thu theo hình thức, theo ngày, theo loại phòng, số hủy / không đến.
- Xuất Excel (CSV có BOM, chặn chèn công thức): danh sách đặt phòng, sổ thu chi.

## 10. Kiểm soát chung
Nhật ký thao tác (ai, lúc nào, lý do, giá trị cũ / mới) xem ở Báo cáo → Nhật ký; tìm kiếm không dấu và
lọc theo trạng thái / ngày; xuất Excel; sao lưu hằng ngày + sao lưu ngay (kế thừa khuôn); đối soát cuối
ca; cập nhật tức thời giữa các máy qua SSE (`rooms`, `bookings`, `catalog`, `shifts`).

## 11. API chính (`/api/v1`)
`/policy`, `/areas`, `/room-types`, `/rooms` (+ `/housekeeping`, `/maintenance`), `/map`, `/calendar`,
`/availability`, `/catalog`, `/bookings` (+ `/export`), `/walkin`, `/bookings/:id` (+ `/confirm`,
`/checkin`, `/dates`, `/move`, `/rate`, `/discount`, `/guests`, `/charges`, `/charges/:id/void`,
`/cancel`, `/payments`, `/refunds`, `/checkout`), `/invoices/:id/adjust`, `/shifts` (+ `/current`,
`/open`, `/close`), `/dashboard`, `/reports/summary`, `/reports/payments.csv`, `/audit`, `/demo/seed`.
