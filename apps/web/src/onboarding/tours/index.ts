// SPDX-License-Identifier: GPL-3.0-or-later
// Nội dung các tour của HOLO Hotel. Chỉ là dữ liệu: câu tiếng Việt gốc (dịch ở ../i18n.ts) + tên data-tour.
// Thêm tour mới: viết một TourDef, thêm vào TOURS, gắn data-tour="..." vào JSX của màn tương ứng,
// thêm bản dịch tiếng Anh vào ../i18n.en.ts. onboarding.test.ts tự kiểm tra selector có trong mã nguồn.
import type { ChecklistItemDef, JourneyDef, TourDef } from '../types.ts';

const welcome: TourDef = {
  id: 'welcome',
  title: 'Chào mừng đến HOLO Hotel',
  screen: 'Tổng quan',
  summary: 'Làm quen menu, màn tổng quan hôm nay và danh sách việc cần làm.',
  routes: ['/dashboard'],
  perms: ['room.view'],
  steps: [
    {
      route: '/dashboard',
      title: 'Chào mừng đến HOLO Hotel',
      body: 'Hướng dẫn sẽ đi lần lượt qua các màn chính theo thứ tự làm việc của khách sạn. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.',
    },
    {
      target: ['nav-main', 'nav-mobile-menu'],
      title: 'Menu chính',
      body: 'Sơ đồ phòng, lịch, đặt phòng, buồng phòng, báo cáo và các màn quản trị. Bạn chỉ thấy các màn mà tài khoản được phép dùng.',
      side: 'right',
    },
    {
      target: 'onb-checklist',
      optional: true,
      title: 'Việc cần làm để bắt đầu',
      body: 'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của cơ sở). Bấm một việc để được hướng dẫn từng bước.',
      side: 'bottom',
    },
    {
      target: 'dash-stats',
      optional: true,
      title: 'Hôm nay ở khách sạn',
      body: 'Công suất hiện tại, khách đến, khách đi, phòng quá giờ trả, phòng trống sạch và doanh thu trong ngày. Tự cập nhật mỗi 30 giây.',
      side: 'bottom',
    },
    {
      target: 'onb-help',
      title: 'Cần trợ giúp?',
      body: 'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.',
      side: 'left',
    },
  ],
};

const settings: TourDef = {
  id: 'settings',
  title: 'Thông tin cơ sở và giờ nhận / trả',
  screen: 'Cài đặt',
  summary: 'Tên, địa chỉ, số điện thoại in trên hóa đơn; giờ nhận / trả phòng, ân hạn và phụ thu.',
  routes: ['/settings'],
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-tabs',
      route: '/settings',
      title: 'Các nhóm cài đặt',
      body: 'Cơ sở: thông tin in trên hóa đơn, tài khoản nhận chuyển khoản, dữ liệu mẫu. Giờ nhận / trả & phụ thu: giờ chuẩn, phút ân hạn, phụ thu nhận sớm, trả muộn. Giao diện & ngôn ngữ: màu, chế độ tối, menu ngang hoặc dọc.',
      side: 'bottom',
    },
    {
      target: 'settings-shop',
      optional: true,
      title: 'Thông tin cơ sở',
      body: 'Điền tên, địa chỉ, số điện thoại và múi giờ rồi bấm "Lưu thay đổi". Múi giờ quyết định ngày báo cáo và giờ nhận / trả phòng.',
      side: 'bottom',
    },
    {
      target: 'settings-demo',
      optional: true,
      title: 'Thử với dữ liệu mẫu',
      body: 'Chưa muốn khai báo ngay? Tạo dữ liệu mẫu (tầng, loại phòng, phòng, dịch vụ) để thử toàn bộ quy trình.',
      side: 'top',
    },
  ],
};

const rooms: TourDef = {
  id: 'rooms',
  title: 'Phòng và bảng giá',
  screen: 'Phòng & giá',
  summary: 'Khai báo tầng / khu, loại phòng với giá giờ, qua đêm, theo ngày và từng phòng.',
  routes: ['/rooms'],
  perms: ['venue.manage'],
  steps: [
    {
      target: 'rooms-tabs',
      route: '/rooms',
      title: 'Ba bước khai báo phòng',
      body: 'Làm lần lượt: Tầng / khu → Loại phòng & bảng giá → Phòng. Mỗi phòng thuộc một tầng và một loại phòng.',
      side: 'bottom',
    },
    {
      target: 'rooms-add-type',
      title: 'Loại phòng và bảng giá',
      body: 'Mỗi loại phòng có giá giờ đầu, giờ tiếp theo, qua đêm và theo ngày, số khách tiêu chuẩn và phụ thu thêm người. Đổi giá chỉ áp dụng cho đặt phòng tạo sau.',
      side: 'left',
    },
    {
      target: 'rooms-types',
      optional: true,
      title: 'Danh sách loại phòng',
      body: 'Bấm "Sửa" để đổi giá hoặc ngưng dùng một loại phòng. Đặt phòng đã có giữ nguyên giá đã chốt.',
      side: 'top',
    },
  ],
};

const catalog: TourDef = {
  id: 'catalog',
  title: 'Dịch vụ và minibar',
  screen: 'Dịch vụ',
  summary: 'Danh mục minibar, giặt ủi, ăn uống để ghi vào phòng khi khách dùng.',
  routes: ['/catalog'],
  perms: ['catalog.manage'],
  steps: [
    {
      target: 'catalog-add',
      route: '/catalog',
      title: 'Thêm dịch vụ',
      body: 'Khai báo nước, bia trong minibar, giặt ủi, ăn sáng… với giá bán. Lễ tân và buồng phòng ghi vào phòng, tiền cộng thẳng vào hóa đơn khi trả phòng.',
      side: 'left',
    },
    {
      target: 'catalog-list',
      optional: true,
      title: 'Danh mục hiện có',
      body: 'Sửa giá hoặc ngưng bán một dịch vụ bất cứ lúc nào. Dịch vụ đã ghi vào phòng giữ giá lúc ghi.',
      side: 'top',
    },
  ],
};

const users: TourDef = {
  id: 'users',
  title: 'Tài khoản nhân viên',
  screen: 'Nhân viên',
  summary: 'Tạo tài khoản cho quản lý, lễ tân, buồng phòng, kế toán; mỗi vai trò thấy đúng màn của mình.',
  routes: ['/users'],
  perms: ['users.manage'],
  steps: [
    {
      target: 'users-add',
      route: '/users',
      title: 'Thêm tài khoản',
      body: 'Mỗi người một tài khoản để nhật ký ghi rõ ai nhận phòng, ai thu tiền. Chọn vai trò: Quản lý, Lễ tân, Buồng phòng hoặc Kế toán.',
      side: 'left',
    },
    {
      target: 'users-list',
      optional: true,
      title: 'Danh sách tài khoản',
      body: 'Sửa tên, đổi vai trò, đặt lại mật khẩu hoặc khóa tài khoản của người đã nghỉ.',
      side: 'top',
    },
  ],
};

const map: TourDef = {
  id: 'map',
  title: 'Sơ đồ phòng',
  screen: 'Sơ đồ phòng',
  summary: 'Trạng thái từng phòng theo màu, nhận khách vãng lai, đặt phòng nhanh.',
  routes: ['/map'],
  perms: ['room.view'],
  steps: [
    {
      target: 'map-legend',
      route: '/map',
      optional: true,
      title: 'Trạng thái phòng',
      body: 'Trống sạch, sắp đến, đang ở, trả hôm nay, quá giờ trả, chờ dọn, bảo trì. Bấm một trạng thái để chỉ xem các phòng đó.',
      side: 'bottom',
    },
    {
      target: 'map-rooms',
      optional: true,
      title: 'Ô phòng',
      body: 'Mỗi ô hiện tên khách, giờ trả và số tiền còn phải thu. Bấm vào ô để nhận khách vãng lai, đặt phòng này, mở đặt phòng hoặc xác nhận đã dọn.',
      side: 'top',
    },
    {
      target: 'map-walkin',
      optional: true,
      title: 'Khách vãng lai',
      body: 'Khách đến không đặt trước: chọn phòng trống, cách tính giá (giờ, qua đêm, ngày), nhập khách và nhận phòng ngay.',
      side: 'bottom',
    },
    {
      target: 'map-new-booking',
      optional: true,
      title: 'Đặt phòng trước',
      body: 'Đặt cho ngày sau, giữ chỗ có hạn hoặc nhận cọc. Máy tự chặn đặt trùng phòng.',
      side: 'bottom',
    },
  ],
};

const calendar: TourDef = {
  id: 'calendar',
  title: 'Lịch đặt phòng',
  screen: 'Lịch',
  summary: 'Xem phòng nào đã có khách theo ngày, giữ chỗ và đặt phòng chưa xếp phòng.',
  routes: ['/calendar'],
  perms: ['room.view'],
  steps: [
    {
      target: 'cal-range',
      route: '/calendar',
      title: 'Chọn khoảng ngày',
      body: 'Lùi, tới 7 ngày hoặc về hôm nay; xem 7, 14 hoặc 31 ngày một lần.',
      side: 'bottom',
    },
    {
      target: 'cal-grid',
      optional: true,
      title: 'Lịch theo phòng',
      body: 'Mỗi thanh là một đặt phòng: vàng là giữ chỗ, xanh là đã xác nhận, chàm là đang ở. Bấm thanh để mở đặt phòng. Đặt theo loại phòng chưa xếp phòng nằm ở khung phía trên.',
      side: 'top',
    },
  ],
};

const bookings: TourDef = {
  id: 'bookings',
  title: 'Đặt phòng',
  screen: 'Đặt phòng',
  summary: 'Tạo đặt phòng, giữ chỗ, nhận cọc; tìm theo tên, số điện thoại, số giấy tờ.',
  routes: ['/bookings'],
  perms: ['room.view'],
  steps: [
    {
      target: 'bookings-new',
      route: '/bookings',
      optional: true,
      title: 'Tạo đặt phòng',
      body: 'Chọn loại phòng, ngày giờ đến và đi, cách tính giá, thông tin khách và tiền cọc. Có cọc thì đặt phòng tự xác nhận; không cọc thì là giữ chỗ có hạn.',
      side: 'bottom',
    },
    {
      target: 'bookings-search',
      optional: true,
      title: 'Tìm đặt phòng',
      body: 'Gõ tên, số điện thoại, số giấy tờ, mã đặt phòng hoặc số phòng (không cần dấu). Lọc theo trạng thái và khoảng ngày.',
      side: 'bottom',
    },
    {
      target: 'bookings-list',
      optional: true,
      title: 'Danh sách đặt phòng',
      body: 'Cột "Còn lại" cho biết số tiền khách còn phải trả. Bấm một dòng để mở đặt phòng.',
      side: 'top',
    },
  ],
};

const stay: TourDef = {
  id: 'stay',
  title: 'Nhận phòng, dịch vụ, trả phòng',
  screen: 'Nhận / trả phòng',
  summary: 'Trong một đặt phòng: nhận phòng, ghi minibar, thu tiền, gia hạn, đổi phòng, trả phòng và chốt hóa đơn.',
  routes: ['/bookings/'],
  perms: ['stay.checkin'],
  steps: [
    {
      route: '/bookings',
      title: 'Nhận phòng và trả phòng',
      body: 'Mọi việc với một khách nằm trong màn đặt phòng: nhận phòng, ghi dịch vụ, thu tiền, gia hạn, đổi phòng và trả phòng.',
    },
    {
      target: 'bookings-list',
      optional: true,
      title: 'Mở một đặt phòng',
      body: 'Bấm một dòng để mở. Hướng dẫn sẽ tự đi tiếp khi màn đặt phòng mở ra.',
      side: 'top',
      // Đi tiếp khi nội dung đặt phòng đã vẽ xong, không chỉ khi đổi đường dẫn. Bước kế (Tạm tính) luôn có ở mọi
      // đặt phòng nên hiện ngay; không còn khoảng chờ mà popover cũ ghi "Xong" vẫn nằm trên màn hình.
      advanceWhen: { appear: 'bk-bill' },
    },
    {
      target: 'bk-bill',
      optional: true,
      title: 'Tạm tính',
      body: 'Tiền phòng máy tự tính theo giờ, qua đêm hoặc theo ngày, cộng phụ thu sớm, muộn và dịch vụ, trừ số đã thu.',
      side: 'left',
    },
    // Các bước dưới chỉ vào khối luôn có ở mọi trạng thái đặt phòng (không chỉ vào nút chỉ hiện ở vài trạng thái),
    // để tổng "Bước x/y" không đổi khi mở một đặt phòng bất kỳ.
    {
      target: 'bk-actions',
      optional: true,
      title: 'Nhận phòng',
      body: 'Nút thao tác đổi theo trạng thái. Khách đến: bấm Nhận phòng, xếp phòng (nếu chưa), khai báo giấy tờ rồi xác nhận; giờ nhận thực tế được ghi lại để tính tiền.',
      side: 'bottom',
    },
    {
      target: 'bk-stay',
      optional: true,
      title: 'Gia hạn, đổi phòng',
      body: 'Giờ nhận / trả dự kiến và thực tế. Khách ở thêm thì Gia hạn giờ trả; cần chuyển phòng thì Đổi phòng. Tiền phòng tự tính lại, phòng cũ chuyển sang chờ dọn.',
      side: 'right',
    },
    {
      target: 'bk-guests',
      optional: true,
      title: 'Khách lưu trú',
      body: 'Danh sách khách ở trong phòng kèm giấy tờ để khai báo lưu trú. Thêm khách khi có người đến sau.',
      side: 'right',
    },
    {
      target: 'bk-charges',
      optional: true,
      title: 'Dịch vụ, minibar',
      body: 'Ghi nước, bia, giặt ủi, hư hỏng vào phòng bằng nút Dịch vụ khi khách đang ở. Tiền cộng vào hóa đơn.',
      side: 'left',
    },
    {
      target: 'bk-payments',
      optional: true,
      title: 'Thu tiền',
      body: 'Thu cọc hoặc thu trước bằng tiền mặt, chuyển khoản, thẻ; tách nhiều hình thức trong một lần thu. Các lần thu, hoàn tiền hiện ở đây.',
      side: 'left',
    },
    {
      target: 'bk-actions',
      optional: true,
      title: 'Trả phòng',
      body: 'Khách đi: bấm Trả phòng, kiểm tra minibar, thu nốt tiền còn lại và chốt hóa đơn. Phòng tự chuyển sang chờ dọn cho buồng phòng.',
      side: 'bottom',
    },
  ],
};

const housekeeping: TourDef = {
  id: 'housekeeping',
  title: 'Buồng phòng',
  screen: 'Buồng phòng',
  summary: 'Danh sách phòng chờ dọn, xác nhận sạch, báo bảo trì.',
  routes: ['/housekeeping'],
  perms: ['housekeeping.update'],
  steps: [
    {
      target: 'hk-tabs',
      route: '/housekeeping',
      title: 'Phòng chờ dọn',
      body: 'Phòng khách vừa trả, đổi phòng hoặc bị đánh dấu bẩn vào danh sách Chờ dọn. Tab Bảo trì là các phòng đang sửa, tạm không cho đặt.',
      side: 'bottom',
    },
    {
      target: 'hk-list',
      optional: true,
      title: 'Xác nhận đã dọn',
      body: 'Dọn xong bấm "Sạch" để phòng về trống sạch, lễ tân thấy ngay trên sơ đồ. Phát hiện hư hỏng thì báo bảo trì kèm ghi chú.',
      side: 'top',
    },
  ],
};

const reports: TourDef = {
  id: 'reports',
  title: 'Báo cáo và ca lễ tân',
  screen: 'Báo cáo & ca',
  summary: 'Công suất phòng, ADR, RevPAR, doanh thu; mở ca, đóng ca đối soát tiền mặt; nhật ký thao tác.',
  routes: ['/reports'],
  perms: ['report.view'],
  steps: [
    {
      target: 'reports-tabs',
      route: '/reports',
      title: 'Báo cáo, ca và nhật ký',
      body: 'Báo cáo kỳ: số liệu theo khoảng ngày. Ca lễ tân: mở ca, đóng ca và đối soát tiền mặt, ghi chú chênh lệch. Nhật ký thao tác: ai sửa, ai hủy, ai giảm giá và lý do.',
      side: 'bottom',
    },
    {
      target: 'reports-kpi',
      optional: true,
      title: 'Chỉ số chính',
      body: 'Công suất phòng, giá phòng bình quân (ADR), doanh thu mỗi phòng sẵn có (RevPAR), doanh thu và thực thu trong kỳ.',
      side: 'bottom',
    },
    {
      target: 'reports-export',
      optional: true,
      title: 'Xuất Excel',
      body: 'Tải danh sách thu chi của kỳ đang xem để đối chiếu hoặc gửi kế toán.',
      side: 'bottom',
    },
  ],
};

export const TOURS: TourDef[] = [welcome, settings, rooms, catalog, users, map, calendar, bookings, stay, housekeeping, reports];

/**
 * Hành trình đầy đủ: đi liền mạch qua các màn theo thứ tự nghiệp vụ khách sạn
 * (chuẩn bị cơ sở → phòng & giá → dịch vụ → nhân viên → đón khách → nhận / trả phòng → dọn phòng → báo cáo).
 * Màn người dùng không có quyền thì tự bỏ qua (lễ tân: Tổng quan → Sơ đồ → Lịch → Đặt phòng → Nhận / trả → Buồng phòng).
 */
export const FULL_JOURNEY: JourneyDef = {
  id: 'journey-full',
  title: 'Hướng dẫn đầy đủ',
  summary: 'Đi lần lượt qua các màn chính, từ chuẩn bị cơ sở, phòng và giá tới nhận, trả phòng và xem báo cáo.',
  tourIds: ['welcome', 'settings', 'rooms', 'catalog', 'users', 'map', 'calendar', 'bookings', 'stay', 'housekeeping', 'reports'],
  autoStartRoles: ['owner'],
};
export const JOURNEYS: JourneyDef[] = [FULL_JOURNEY];

/** Checklist người mới (chỉ hiện cho chủ cơ sở, xem CHECKLIST_PERM). */
export const CHECKLIST: ChecklistItemDef[] = [
  { id: 'shop-info', title: 'Điền thông tin cơ sở', tourId: 'settings', fact: 'shopInfo' },
  { id: 'rooms', title: 'Khai báo phòng và bảng giá', tourId: 'rooms', fact: 'hasRooms' },
  { id: 'staff', title: 'Tạo tài khoản nhân viên', tourId: 'users', fact: 'hasStaff' },
  { id: 'first-booking', title: 'Tạo đặt phòng đầu tiên', tourId: 'bookings', fact: 'hasBooking' },
  { id: 'first-checkout', title: 'Trả phòng, chốt hóa đơn đầu tiên', tourId: 'stay', fact: 'hasCheckout' },
  { id: 'reports', title: 'Xem báo cáo', tourId: 'reports', events: ['visit:/reports'] },
];

/** Quyền cần có để thấy checklist người mới (chủ cơ sở). */
export const CHECKLIST_PERM = 'settings.manage';
