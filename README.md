# HOLO Hotel

Phần mềm quản lý **khách sạn, nhà nghỉ**: sơ đồ phòng, lịch đặt phòng, đặt phòng chống trùng (theo phòng và theo loại phòng), giữ chỗ và cọc, nhận / trả phòng khai báo khách lưu trú, giá theo giờ / qua đêm / ngày có ân hạn và phụ thu, gia hạn, đổi phòng, minibar và dịch vụ, buồng phòng sạch / bẩn / bảo trì, thu tiền nhiều hình thức, công nợ, hoàn cọc, ca lễ tân, báo cáo công suất, ADR, RevPAR. Chạy trên máy Windows không cần mạng (điện thoại, máy tính bảng trong cơ sở vào qua Wi-Fi) hoặc trên VPS gắn tên miền.

Giấy phép: GPL-3.0-or-later. Cùng khuôn với HOLO Eat, HOLO POS, HOLO Salon và HOLO Content.

## Cách cơ sở dùng

```
Đặt phòng (giữ chỗ / cọc) → nhận phòng, khai báo khách → ở: dịch vụ, gia hạn, đổi phòng
→ trả phòng, thu tiền → buồng phòng dọn → xác nhận sạch
```

Lõi: phòng & giá — đặt phòng — lưu trú — tiền & ca. Lõi đặt phòng + lưu trú là khuôn cho HOLO Motel, Petcare (lưu trú), Sport (đặt sân). Đặc tả và mã quy tắc BR: [docs/02-dac-ta.md](docs/02-dac-ta.md). Kế hoạch: [docs/03-ke-hoach.md](docs/03-ke-hoach.md).

## Trạng thái

Bản 0.1: đủ lõi đặt phòng & lưu trú (xem [docs/01-mo-ta-san-pham.md](docs/01-mo-ta-san-pham.md)); nhân viên & phân quyền (Chủ cơ sở / Quản lý / Lễ tân / Buồng phòng / Kế toán); nhật ký thao tác, xuất Excel, dữ liệu mẫu; giao diện sáng/tối, đổi màu, menu ngang/dọc, tiếng Việt/English; bản Windows (launcher, bộ cài), bản VPS (Docker + Caddy). In phiếu, đặt phòng đoàn, giá theo mùa, nhiều chi nhánh: giai đoạn 2–3.

## Chạy khi phát triển

Cần Node 26 và pnpm 10.

```bash
pnpm install
pnpm dev          # máy chủ :47990 (tsx watch) + giao diện Vite :5180
pnpm typecheck && pnpm lint && pnpm test
pnpm build        # apps/web/dist + apps/server/dist/main.cjs
```

Chạy bản đã build:

```bash
HT_WEB_DIR=apps/web/dist node apps/server/dist/main.cjs
```

Mở trình duyệt tại địa chỉ máy chủ in ra, tạo tài khoản chủ cơ sở.

## Cài trên VPS

```bash
curl -fsSL https://raw.githubusercontent.com/sondv18/holo_hotel/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Docker + Caddy (HTTPS tự động), sao lưu hằng ngày. Chi tiết: [docs/04-cai-dat-vps.md](docs/04-cai-dat-vps.md).

## Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `HT_DATA_DIR` | Thư mục dữ liệu (`hotel.db`, `secret.key`, log) | `%LOCALAPPDATA%\HotelHoloAI\data` hoặc `~/.local/share/HotelHoloAI/data` |
| `HT_PORT` | Cổng | 47990 (chế độ máy tự tìm cổng trống) |
| `HT_WEB_DIR` | Thư mục giao diện đã build | — |
| `HT_SECRET` | Chuỗi bí mật để mã hóa thông tin nhạy cảm (nên đặt trên VPS); nếu trống tự sinh `secret.key` | — |
| `HT_MODE` | `desktop` hoặc `server` (VPS) | desktop |
| `HT_PUBLIC_HOSTS` | Tên miền được phép (chế độ server) | — |
| `HT_SETUP_TOKEN` | Mã bắt buộc khi tạo tài khoản chủ trên VPS | sinh ngẫu nhiên, in ra log và file `setup-token.txt` |
| `HT_HOST`, `HT_ALLOW_LAN` | Địa chỉ lắng nghe (server); cho máy khác trong LAN truy cập (desktop) | 127.0.0.1 ở desktop, 0.0.0.0 ở server |
| `HT_SECURE_COOKIE`, `HT_TRUST_PROXY` | Cookie chỉ qua HTTPS; IP proxy tin cậy (sau Caddy/Nginx) | 1; loopback,uniquelocal |
| `HT_BACKUP_DIR`, `HT_BACKUP_KEEP` | Thư mục sao lưu hằng ngày; số bản giữ lại | `<dữ liệu>/backups`; 14 |

## Cấu trúc

```
apps/server     Fastify 5 + node:sqlite, API /api/v1
apps/web        React 19 + Vite + Tailwind 4 + TanStack Query
packages/shared Kiểu dữ liệu, Zod, vai trò/quyền, bản dịch
tests           Test API bằng vitest
docs            Mô tả, đặc tả, kế hoạch
```

Tài liệu chi tiết: [docs/README.md](docs/README.md).

## Miễn trừ trách nhiệm, điều khoản bổ sung, bảo mật

HOLO Hotel được cung cấp **nguyên trạng, không có bảo hành**. Tác giả chỉ chịu trách nhiệm về bản phát hành chính thức tại kho mã này; **bản do người khác sửa đổi, đóng gói lại hoặc tải từ nguồn khác thuộc trách nhiệm của người sửa đổi, phân phối**, kể cả lỗi bảo mật do họ gây ra.

- [MIEN-TRU-TRACH-NHIEM.md](MIEN-TRU-TRACH-NHIEM.md): miễn trừ trách nhiệm (tiếng Việt, có tóm tắt tiếng Anh).
- [DIEU-KHOAN-BO-SUNG.md](DIEU-KHOAN-BO-SUNG.md): điều khoản bổ sung theo Điều 7 GPL-3 (bản sửa đổi phải ghi rõ, không dùng tên và thương hiệu HOLO, bồi hoàn).
- [SECURITY.md](SECURITY.md): cơ chế bảo mật và cách báo lỗ hổng (báo riêng, không mở issue công khai).

The additional terms under GPLv3 section 7 in `DIEU-KHOAN-BO-SUNG.md` apply to this program and all modified versions.
