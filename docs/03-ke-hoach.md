# 03 · Kế hoạch xây dựng — HOLO Hotel

Nguyên tắc:
- **Dựng từ khuôn HOLO**: sao chép **HOLO Eat**, giữ đăng nhập, phân quyền, i18n, giao diện sáng / tối
  & màu, launcher Windows, bộ cài, Docker, CI, sao lưu; dùng sơ đồ bàn làm **sơ đồ phòng**; thay lõi
  bàn – đơn – bếp bằng lõi **phòng – đặt phòng – lưu trú – tiền**.
- Lõi đặt phòng làm **khuôn cho nhóm lưu trú / cho thuê theo thời gian** (Motel, Petcare lưu trú, Sport
  đặt sân): giữ tách biệt hàm tính giá thuần, hàm kiểm tra trùng (`occupying`, `maxConcurrent`) và
  luồng đặt → nhận → trả.
- **Mỗi giai đoạn kết thúc bằng một bản dùng được.** Test đặt tên theo mã BR trong `02-dac-ta.md`.
- Giấy phép & miễn trừ bắt buộc theo khuôn: `MIEN-TRU-TRACH-NHIEM.md`, `DIEU-KHOAN-BO-SUNG.md`,
  `SECURITY.md`, ô đồng ý ở màn Thiết lập lần đầu.

## Tên

| | Giá trị |
|---|---|
| Tên hiển thị | HOLO Hotel |
| Tên kỹ thuật (exe, thư mục dữ liệu, registry, mutex) | `HotelHoloAI` |
| Repo | GitHub `sondv18/holo_hotel` (thư mục máy `D:/ai_code/holo_hotel`) |
| Thư mục dữ liệu Windows | `%LOCALAPPDATA%\HotelHoloAI\data` |
| Tiền tố biến môi trường | `HT_` (`HT_DATA_DIR`, `HT_WEB_DIR`, `HT_PORT`, `HT_MODE`, `HT_ALLOW_LAN`, `HT_PUBLIC_HOSTS`, `HT_SECRET`) |
| Khóa localStorage | `ht.` |
| Gói | `@hotel/shared`, `@hotel/web`, `@hotel/server` |
| Cổng mặc định | 47990 |
| Ảnh Docker | `ghcr.io/sondv18/holo_hotel` |

> Đã phát hành thì **không đổi tên kỹ thuật** (thư mục dữ liệu, exe, registry) — máy đã cài sẽ mất dữ
> liệu. Chỉ đổi tên hiển thị.

## Giai đoạn 0 — Dựng khung (xong)
- Sao chép HOLO Eat (không lấy node_modules, release, .git, data) → đổi tên theo bảng trên; bỏ bếp,
  gọi món, ra đồ, thực đơn, thanh toán theo bàn.
- Vai trò owner / manager / receptionist / housekeeper / accountant và bảng quyền mục 8 `02-dac-ta.md`.
- Migration `0001_init` (khuôn) + `0002_rooms`, `0003_catalog`, `0004_bookings`.

## Giai đoạn 1 — Lõi đặt phòng & lưu trú → bản 0.1 (xong)

| STT | Màn hình | Ghi chú |
|---|---|---|
| 1 | Sơ đồ phòng | theo tầng, trạng thái suy ra (BR-04), số tiền còn thu, thao tác nhanh |
| 2 | Lịch đặt phòng | 7 / 14 / 31 ngày, thanh theo phòng, hàng *Chưa xếp phòng* |
| 3 | Đặt phòng / khách vãng lai | còn trống theo loại, tạm tính giá, giữ chỗ / cọc |
| 4 | Danh sách đặt phòng | tìm không dấu, lọc trạng thái, xuất Excel |
| 5 | Chi tiết đặt phòng | nhận / trả, gia hạn, đổi phòng, thêm khách, dịch vụ, thu / hoàn, giảm giá, giá thỏa thuận, hủy / không đến, điều chỉnh hóa đơn, nhật ký |
| 6 | Buồng phòng | danh sách chờ dọn, xác nhận sạch, bảo trì |
| 7 | Dịch vụ & minibar | danh mục |
| 8 | Phòng & giá | loại phòng & bảng giá, phòng, tầng / khu |
| 9 | Tổng quan | công suất, đến / đi, sạch / bẩn, doanh thu, công nợ |
| 10 | Báo cáo & ca | báo cáo kỳ (công suất, ADR, RevPAR), ca lễ tân, nhật ký |
| 11 | Cài đặt | cơ sở, chính sách giờ & phụ thu, dữ liệu mẫu (kế thừa: sao lưu, giao diện) |
| 12 | Nhân viên | tài khoản & vai trò |

**Xong khi:** typecheck, lint, test, build qua; một ngày của khách sạn chạy trọn trên dữ liệu mẫu: đặt
trước có cọc, khách vãng lai theo giờ, nhận phòng khai báo giấy tờ, minibar, gia hạn, đổi phòng, trả
phòng thiếu tiền ghi nợ, buồng phòng xác nhận sạch, hủy giữ cọc, đóng ca.

## Giai đoạn 2 → bản 0.2
1. In phiếu đăng ký lưu trú, hóa đơn K80 / A5 (dùng lại phần in HOLO POS).
2. Đặt phòng đoàn (nhiều phòng một mã), gộp / tách hóa đơn, công nợ công ty.
3. Giá theo mùa / cuối tuần / ngày lễ; gói giá (kèm ăn sáng).
4. Khách hàng: hồ sơ, lịch sử lưu trú, danh sách đen; xuất danh sách khai báo lưu trú.
5. Kho minibar (tồn, nhập, đối chiếu khi buồng phòng kiểm).
6. Báo cáo mở rộng: theo nguồn đặt, theo nhân viên, công nợ tuổi nợ.

## Giai đoạn 3 → bản 1.0
- Nhiều chi nhánh, **phân quyền theo chi nhánh** (bản VPS).
- Kết nối kênh OTA, khóa từ, hóa đơn điện tử.
- Hướng dẫn sử dụng, video; kiểm thử ở cơ sở thật ít nhất một tuần; phát hành `v1.0.0`: Setup.exe,
  portable.zip, Docker, `install.sh`.
