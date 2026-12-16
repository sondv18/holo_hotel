# HOLO Hotel — ghi chú cho Claude

- Phần mềm quản lý khách sạn, nhà nghỉ. Lõi: **phòng & giá — đặt phòng (`bookings`) — lưu trú (nhận / trả) — tiền & ca**. Lõi đặt phòng là khuôn cho Motel / Petcare lưu trú / Sport đặt sân: giữ tách bạch. Nghiệp vụ và mã quy tắc BR-01..BR-21 ở `docs/02-dac-ta.md`; test đặt tên theo mã BR (`tests/booking.test.ts`, `packages/shared/src/shared.test.ts`).
- Tính tiền phòng là hàm thuần `priceStay` (`packages/shared/src/pricing.ts`), dùng chung máy chủ và giao diện. Giá + chính sách chốt vào `bookings.rate_json` / `policy_json` (BR-18).
- Chống trùng: `occupying` / `assertRoomFree` / `assertTypeCapacity` trong `apps/server/src/app/common.ts`, luôn gọi trong `ctx.db.tx` (BEGIN IMMEDIATE). Khách quá giờ trả chiếm phòng đến hiện tại + `OVERDUE_HOLD_MS`.
- Trạng thái phòng suy ra (`roomMap` trong `app/rooms.ts`), không lưu tay. Hóa đơn chốt không sửa: điều chỉnh bằng `invoice_adjustments`.
- Thao tác ghi tiền / tạo có `clientKey` chống gửi trùng. Sửa / hủy / giảm giá phải có lý do và `ctx.audit`.
- Monorepo pnpm: `apps/server` (Fastify 5 + node:sqlite), `apps/web` (React 19 + Vite 7 + Tailwind 4), `packages/shared` (alias `@hotel/shared`). Dựng từ khuôn HOLO Eat theo `D:/ai_code/content_holoai/docs/KHUON-DU-AN.md`. Tiền tố env `HT_`, cổng 47990, localStorage `ht.`.
- Node 26 portable trên máy dev: `export PATH="/d/ai_code/pos_local/.tools/node:$PATH"` (dạng `D:/` không chạy trong Git Bash).
- Kiểm tra trước khi commit: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
- Giao diện tiếng Việt qua `t()`; câu mới phải có bản tiếng Anh: `node scripts/i18n.mjs missing out.json` rồi `merge out.json "Nhóm"`. Nhãn động (`t(BIEN[...])`) và thông báo lỗi máy chủ không được test i18n bắt: tự thêm vào `packages/shared/src/i18n/en.ts`.
- Mọi route API nằm trong `apps/server/src/http/routes.ts`; kiểm quyền bằng `requirePerm` (`app/perm.ts`) theo bảng quyền `packages/shared/src/roles.ts`.
- Tiền lưu số nguyên đồng. Thời gian lưu mili-giây UTC; ngày / giờ nghiệp vụ theo múi giờ cơ sở (`packages/shared/src/time.ts`).
- Migration chỉ thêm mới trong `db/migrations.ts`, không sửa migration đã phát hành.
- Máy chủ đọc `index.html` một lần lúc khởi động: build lại web thì phải khởi động lại máy chủ.
- Không font-weight 800; không nhúng khóa / mật khẩu mặc định. Tài liệu sản phẩm: `docs/`.
