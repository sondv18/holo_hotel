# 01 · Mô tả sản phẩm — HOLO Hotel

**HOLO Hotel** — phần mềm quản lý **khách sạn, nhà nghỉ**: khai báo loại phòng, phòng và bảng giá
theo giờ / qua đêm / ngày; nhận đặt phòng theo khoảng thời gian có giữ chỗ, cọc và **chống trùng**;
nhận khách, ghi thông tin lưu trú, phân phòng; gia hạn, đổi phòng, thêm khách, ghi minibar / giặt là /
dịch vụ; trả phòng, kiểm tra phòng, thu tiền, chuyển buồng phòng dọn; báo cáo công suất, giá phòng
bình quân, doanh thu và ca lễ tân.

Thuộc bộ sản phẩm HOLO (dựng từ khuôn HOLO Eat, dùng sơ đồ bàn làm sơ đồ phòng): chạy **offline trên
một máy Windows** hoặc **trên VPS** (nhiều máy / điện thoại qua mạng), giao diện Việt / Anh, sáng / tối,
mã nguồn mở GPL-3.0-or-later.

> **Lõi đặt phòng + lưu trú** của HOLO Hotel là khuôn cho nhóm phần mềm cho thuê theo thời gian:
> HOLO Motel, phần lưu trú của HOLO Petcare, đặt sân của HOLO Sport. Vì vậy lõi này được làm chắc,
> tách rõ: **tài nguyên** (phòng) — **đặt chỗ theo khoảng thời gian** (booking) — **lưu trú thực tế**
> (nhận / trả) — **tính tiền thuần** (hàm `priceStay`, không phụ thuộc cơ sở dữ liệu).

## Khác biệt cốt lõi so với quán ăn (HOLO Eat)
| Nghiệp vụ | Quán ăn | Khách sạn |
|---|---|---|
| Tài nguyên | Bàn, chiếm ngay khi khách ngồi | **Phòng, đặt trước theo khoảng thời gian** |
| Chống trùng | Một bàn một phiên mở | **Khoảng thời gian không chồng lấn** trên từng phòng và trên cả loại phòng |
| Giá | Giá món | **Giá giờ / qua đêm / ngày**, ân hạn, phụ thu sớm / muộn, thêm khách |
| Tiền trước | Ít | **Cọc giữ phòng**, hoàn / giữ cọc khi hủy, không đến |
| Sau khi khách đi | Dọn bàn | **Buồng phòng dọn, xác nhận sạch** mới được nhận khách mới |
| Thông tin khách | Không cần | **Giấy tờ khách lưu trú** theo quy định |

## Bốn lõi nghiệp vụ
1. **Phòng & giá** — tầng / khu, loại phòng (sức chứa, bảng giá), phòng (thuộc tầng + loại), trạng thái
   buồng phòng sạch / bẩn, bảo trì. Chính sách giờ nhận / trả, ân hạn, phụ thu.
2. **Đặt phòng** (`bookings`) — đơn vị trung tâm. Đặt theo **loại phòng** (chưa xếp phòng) hoặc theo
   **phòng cụ thể**; giữ chỗ có hạn hoặc xác nhận bằng cọc; máy chủ chặn trùng thời gian.
3. **Lưu trú** — nhận phòng (khai báo khách, giấy tờ), gia hạn, đổi phòng (giữ lịch sử), thêm khách,
   ghi dịch vụ phát sinh, trả phòng (chốt hóa đơn). Phòng trả xong chuyển *Chờ dọn*.
4. **Tiền & ca** — cọc, thu nhiều lần nhiều hình thức, hoàn tiền, công nợ, giảm giá có lý do, chứng từ
   điều chỉnh cho hóa đơn đã chốt; mở / đóng ca lễ tân đối soát tiền mặt.

## Quy trình
| Tình huống | Quy trình |
|---|---|
| Khách đặt trước | Đặt phòng (giữ chỗ / cọc) → đến ngày nhận phòng, khai báo khách → ở, ghi dịch vụ → trả phòng, thu tiền → buồng phòng dọn → sạch |
| Khách vãng lai | Chọn phòng trống sạch trên sơ đồ → nhận khách ngay (giá giờ / đêm / ngày) → … như trên |
| Không đến / hủy | Hủy hoặc đánh dấu không đến → hoàn một phần / giữ cọc thành phí hủy |
| Khách ở thêm | Gia hạn (máy chủ kiểm tra trùng) hoặc đổi sang phòng khác |

## Trạng thái phòng (suy ra, không lưu tay)
Trống sạch · Sắp đến (có khách đến trong ngày) · Đang ở · Trả hôm nay · **Quá giờ trả** · Chờ dọn ·
Bảo trì. Trạng thái tính từ đặt phòng đang hiệu lực + cờ buồng phòng + cờ bảo trì (BR-04).

## Phạm vi theo giai đoạn
- **Bản 0.1 (đã có):** phòng & giá, chính sách, sơ đồ phòng, lịch đặt phòng, đặt phòng / khách vãng
  lai, chống trùng theo phòng và theo loại, giữ chỗ / cọc, nhận / trả phòng, gia hạn, đổi phòng, thêm
  khách, dịch vụ & minibar, hủy dòng, giảm giá, giá thỏa thuận, công nợ, hoàn tiền, điều chỉnh hóa đơn
  đã chốt, hủy / không đến, buồng phòng, ca lễ tân, tổng quan, báo cáo kỳ, nhật ký thao tác, xuất Excel,
  dữ liệu mẫu, sao lưu (kế thừa khuôn).
- **Giai đoạn 2:** in phiếu đăng ký / hóa đơn K80, đặt nhiều phòng một lần (đoàn), giá theo mùa / cuối
  tuần, khách hàng thân thiết, xuất danh sách lưu trú khai báo tạm trú, kho minibar, công nợ công ty.
- **Giai đoạn 3:** nhiều chi nhánh (phân quyền theo chi nhánh), kết nối kênh OTA, khóa từ, hóa đơn
  điện tử.

Chi tiết đặc tả ở [02-dac-ta.md](02-dac-ta.md); kế hoạch & màn hình ở [03-ke-hoach.md](03-ke-hoach.md).
