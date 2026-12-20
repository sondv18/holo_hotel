// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh của module Hướng dẫn. Khóa = câu tiếng Việt gốc (như packages/shared/src/i18n/en).
// Để riêng trong module để chép sang app HOLO khác chỉ cần chép cả thư mục onboarding/.
const en: Record<string, string> = {
  // Giao diện chung
  'Hướng dẫn': 'Guide',
  'Hướng dẫn màn này': 'Guide for this screen',
  'Tiếp': 'Next',
  'Trước': 'Back',
  'Xong': 'Done',
  'Đóng': 'Close',
  'Bước {current}/{total}': 'Step {current}/{total}',
  'Xem': 'Start',
  'Xem lại': 'Replay',
  'Đã xem': 'Viewed',
  'Có cập nhật': 'Updated',
  'Mới': 'New',
  'Tất cả hướng dẫn': 'All guides',
  'Hướng dẫn từng bước': 'Step-by-step guides',
  'Bấm "Xem" để được chỉ từng bước ngay trên màn hình. Chỉ liệt kê các màn tài khoản của bạn được dùng.':
    'Click "Start" for an on-screen walkthrough. Only screens your account can use are listed.',
  'Hiện lại hướng dẫn cho người mới': 'Show beginner guides again',
  'Đã bật lại hướng dẫn cho người mới.': 'Beginner guides are back on.',
  'Bật hướng dẫn và mẹo trên màn hình': 'Show on-screen guides and tips',
  'Tắt thì không tự hiện hướng dẫn, ẩn nút ❓ và danh sách việc cần làm. Lưu riêng trên máy này cho tài khoản của bạn.':
    'When off, guides no longer start on their own and the ❓ button and to-do list are hidden. Saved on this device for your account.',
  'Hướng dẫn đang tắt. Bật lại để dùng nút ❓ và danh sách việc cần làm.': 'Guides are turned off. Turn them on to use the ❓ button and the to-do list.',
  'Hướng dẫn đã bị tắt khi đóng gói phần mềm.': 'Guides were disabled when this build was made.',
  'Hướng dẫn nhanh (văn bản)': 'Quick guide (text)',
  'Bản hướng dẫn dạng chữ hiện có bằng tiếng Việt.': 'The text guide is currently available in Vietnamese only.',
  'Không mở được hướng dẫn trên màn này.': 'Could not open the guide on this screen.',
  'Màn này chưa có hướng dẫn từng bước. Xem tất cả hướng dẫn?': 'This screen has no walkthrough yet. See all guides?',
  // Checklist
  'Việc cần làm để bắt đầu': 'Getting started',
  'Bấm một việc để được hướng dẫn từng bước.': 'Click a task for a step-by-step walkthrough.',
  '{done}/{total} việc': '{done}/{total} tasks',
  'Thu gọn': 'Collapse',
  'Mở rộng': 'Expand',
  'Ẩn': 'Hide',
  'Hiện danh sách việc cần làm': 'Show the to-do list',
  'Đã ẩn danh sách việc cần làm. Mở lại ở trang Hướng dẫn.': 'To-do list hidden. Reopen it from the Guide page.',
  'Tuyệt vời! Bạn đã hoàn thành các bước bắt đầu.': 'Great! You have finished getting started.',
  'Điền thông tin cơ sở': 'Fill in property details',
  'Khai báo phòng và bảng giá': 'Set up rooms and rates',
  'Tạo tài khoản nhân viên': 'Create staff accounts',
  'Tạo đặt phòng đầu tiên': 'Make your first booking',
  'Trả phòng, chốt hóa đơn đầu tiên': 'Check out and close your first bill',
  'Xem báo cáo': 'View reports',
  // Tour: Chào mừng
  'Chào mừng đến HOLO Hotel': 'Welcome to HOLO Hotel',
  'Làm quen menu, màn tổng quan hôm nay và danh sách việc cần làm.': "Get to know the menu, today's overview and the to-do list.",
  'Hướng dẫn sẽ đi lần lượt qua các màn chính theo thứ tự làm việc của khách sạn. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.':
    'The guide walks you through the main screens in the order a hotel works. Click "Next" to continue or "Skip" to stop; reopen it and continue any time from the Guide page.',
  'Menu chính': 'Main menu',
  'Sơ đồ phòng, lịch, đặt phòng, buồng phòng, báo cáo và các màn quản trị. Bạn chỉ thấy các màn mà tài khoản được phép dùng.':
    'Room map, calendar, bookings, housekeeping, reports and the admin screens. You only see the screens your account may use.',
  'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của cơ sở). Bấm một việc để được hướng dẫn từng bước.':
    'Six tasks that tick themselves off as you complete them (based on your property data). Click a task for a step-by-step walkthrough.',
  'Hôm nay ở khách sạn': 'Today at the hotel',
  'Công suất hiện tại, khách đến, khách đi, phòng quá giờ trả, phòng trống sạch và doanh thu trong ngày. Tự cập nhật mỗi 30 giây.':
    "Current occupancy, arrivals, departures, overdue rooms, vacant clean rooms and today's revenue. Refreshes every 30 seconds.",
  'Cần trợ giúp?': 'Need help?',
  'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.':
    'The ❓ button in the corner runs the guide from the current screen to the end, or just this screen. The Guide page in the menu lets you replay everything or continue where you left off.',
  // Tour: Cài đặt
  'Thông tin cơ sở và giờ nhận / trả': 'Property details and check-in / check-out times',
  'Cài đặt': 'Settings',
  'Tên, địa chỉ, số điện thoại in trên hóa đơn; giờ nhận / trả phòng, ân hạn và phụ thu.':
    'Name, address and phone printed on bills; check-in / check-out times, grace period and surcharges.',
  'Các nhóm cài đặt': 'Settings groups',
  'Cơ sở: thông tin in trên hóa đơn, tài khoản nhận chuyển khoản, dữ liệu mẫu. Giờ nhận / trả & phụ thu: giờ chuẩn, phút ân hạn, phụ thu nhận sớm, trả muộn. Giao diện & ngôn ngữ: màu, chế độ tối, menu ngang hoặc dọc.':
    'Property: details printed on bills, bank account for transfers, sample data. Check-in / out & surcharges: standard times, grace minutes, early check-in and late check-out surcharges. Appearance & language: colours, dark mode, horizontal or vertical menu.',
  'Thông tin cơ sở': 'Property details',
  'Điền tên, địa chỉ, số điện thoại và múi giờ rồi bấm "Lưu thay đổi". Múi giờ quyết định ngày báo cáo và giờ nhận / trả phòng.':
    'Enter the name, address, phone number and time zone, then click "Save changes". The time zone sets report days and check-in / check-out times.',
  'Thử với dữ liệu mẫu': 'Try it with sample data',
  'Chưa muốn khai báo ngay? Tạo dữ liệu mẫu (tầng, loại phòng, phòng, dịch vụ) để thử toàn bộ quy trình.':
    'Not ready to set things up yet? Create sample data (floors, room types, rooms, services) to try the whole flow.',
  // Tour: Phòng & giá
  'Phòng và bảng giá': 'Rooms and rates',
  'Phòng & giá': 'Rooms & rates',
  'Khai báo tầng / khu, loại phòng với giá giờ, qua đêm, theo ngày và từng phòng.':
    'Set up floors / areas, room types with hourly, overnight and daily rates, and each room.',
  'Ba bước khai báo phòng': 'Three steps to set up rooms',
  'Làm lần lượt: Tầng / khu → Loại phòng & bảng giá → Phòng. Mỗi phòng thuộc một tầng và một loại phòng.':
    'In order: Floors / areas → Room types & rates → Rooms. Each room belongs to one floor and one room type.',
  'Loại phòng và bảng giá': 'Room types and rates',
  'Mỗi loại phòng có giá giờ đầu, giờ tiếp theo, qua đêm và theo ngày, số khách tiêu chuẩn và phụ thu thêm người. Đổi giá chỉ áp dụng cho đặt phòng tạo sau.':
    'Each room type has a first-hour rate, next-hour rate, overnight and daily rate, standard occupancy and an extra-guest fee. Rate changes only apply to bookings made afterwards.',
  'Danh sách loại phòng': 'Room types',
  'Bấm "Sửa" để đổi giá hoặc ngưng dùng một loại phòng. Đặt phòng đã có giữ nguyên giá đã chốt.':
    'Click "Edit" to change rates or retire a room type. Existing bookings keep their locked-in rates.',
  // Tour: Dịch vụ
  'Dịch vụ và minibar': 'Services and minibar',
  'Dịch vụ': 'Services',
  'Danh mục minibar, giặt ủi, ăn uống để ghi vào phòng khi khách dùng.': 'Minibar, laundry and food items to charge to a room when guests use them.',
  'Thêm dịch vụ': 'Add a service',
  'Khai báo nước, bia trong minibar, giặt ủi, ăn sáng… với giá bán. Lễ tân và buồng phòng ghi vào phòng, tiền cộng thẳng vào hóa đơn khi trả phòng.':
    'Add minibar drinks, laundry, breakfast… with their prices. Reception and housekeeping charge them to the room; they are added to the bill at check-out.',
  'Danh mục hiện có': 'Current items',
  'Sửa giá hoặc ngưng bán một dịch vụ bất cứ lúc nào. Dịch vụ đã ghi vào phòng giữ giá lúc ghi.':
    'Change a price or stop selling an item at any time. Items already charged keep the price at the time they were charged.',
  // Tour: Nhân viên
  'Tài khoản nhân viên': 'Staff accounts',
  'Nhân viên': 'Staff',
  'Tạo tài khoản cho quản lý, lễ tân, buồng phòng, kế toán; mỗi vai trò thấy đúng màn của mình.':
    'Create accounts for managers, receptionists, housekeepers and accountants; each role sees only its own screens.',
  'Thêm tài khoản': 'Add an account',
  'Mỗi người một tài khoản để nhật ký ghi rõ ai nhận phòng, ai thu tiền. Chọn vai trò: Quản lý, Lễ tân, Buồng phòng hoặc Kế toán.':
    'One account per person so the log shows who checked guests in and who took payments. Choose a role: Manager, Receptionist, Housekeeper or Accountant.',
  'Danh sách tài khoản': 'Accounts',
  'Sửa tên, đổi vai trò, đặt lại mật khẩu hoặc khóa tài khoản của người đã nghỉ.':
    'Edit names, change roles, reset passwords or lock the accounts of people who have left.',
  // Tour: Sơ đồ phòng
  'Sơ đồ phòng': 'Room map',
  'Trạng thái từng phòng theo màu, nhận khách vãng lai, đặt phòng nhanh.': 'Colour-coded status of every room, walk-in check-in and quick bookings.',
  'Trạng thái phòng': 'Room status',
  'Trống sạch, sắp đến, đang ở, trả hôm nay, quá giờ trả, chờ dọn, bảo trì. Bấm một trạng thái để chỉ xem các phòng đó.':
    'Vacant clean, arriving, in house, due out today, overdue, needs cleaning, maintenance. Click a status to show only those rooms.',
  'Ô phòng': 'Room tiles',
  'Mỗi ô hiện tên khách, giờ trả và số tiền còn phải thu. Bấm vào ô để nhận khách vãng lai, đặt phòng này, mở đặt phòng hoặc xác nhận đã dọn.':
    'Each tile shows the guest, check-out time and the amount still due. Click a tile to check in a walk-in, book that room, open the booking or confirm it has been cleaned.',
  'Khách vãng lai': 'Walk-in',
  'Khách đến không đặt trước: chọn phòng trống, cách tính giá (giờ, qua đêm, ngày), nhập khách và nhận phòng ngay.':
    'Guests without a booking: pick a free room and a rate type (hourly, overnight, daily), enter the guest and check in right away.',
  'Đặt phòng trước': 'Advance booking',
  'Đặt cho ngày sau, giữ chỗ có hạn hoặc nhận cọc. Máy tự chặn đặt trùng phòng.': 'Book for later dates, place a timed hold or take a deposit. Double bookings are blocked automatically.',
  // Tour: Lịch
  'Lịch đặt phòng': 'Booking calendar',
  'Lịch': 'Calendar',
  'Xem phòng nào đã có khách theo ngày, giữ chỗ và đặt phòng chưa xếp phòng.': 'See which rooms are taken on each day, holds, and bookings without a room yet.',
  'Chọn khoảng ngày': 'Pick the date range',
  'Lùi, tới 7 ngày hoặc về hôm nay; xem 7, 14 hoặc 31 ngày một lần.': 'Move back or forward 7 days or jump to today; view 7, 14 or 31 days at a time.',
  'Lịch theo phòng': 'Calendar by room',
  'Mỗi thanh là một đặt phòng: vàng là giữ chỗ, xanh là đã xác nhận, chàm là đang ở. Bấm thanh để mở đặt phòng. Đặt theo loại phòng chưa xếp phòng nằm ở khung phía trên.':
    'Each bar is a booking: yellow is a hold, blue is confirmed, indigo is in house. Click a bar to open the booking. Bookings by room type that have no room yet sit in the box above.',
  // Tour: Đặt phòng
  'Đặt phòng': 'Bookings',
  'Tạo đặt phòng, giữ chỗ, nhận cọc; tìm theo tên, số điện thoại, số giấy tờ.': 'Create bookings, holds and deposits; search by name, phone or ID number.',
  'Tạo đặt phòng': 'Create a booking',
  'Chọn loại phòng, ngày giờ đến và đi, cách tính giá, thông tin khách và tiền cọc. Có cọc thì đặt phòng tự xác nhận; không cọc thì là giữ chỗ có hạn.':
    'Choose the room type, arrival and departure, rate type, guest details and deposit. With a deposit the booking is confirmed; without one it is a timed hold.',
  'Tìm đặt phòng': 'Find a booking',
  'Gõ tên, số điện thoại, số giấy tờ, mã đặt phòng hoặc số phòng (không cần dấu). Lọc theo trạng thái và khoảng ngày.':
    'Type a name, phone, ID number, booking code or room number (accents optional). Filter by status and date range.',
  'Danh sách đặt phòng': 'Booking list',
  'Cột "Còn lại" cho biết số tiền khách còn phải trả. Bấm một dòng để mở đặt phòng.': 'The "Balance" column shows what the guest still owes. Click a row to open the booking.',
  // Tour: Nhận / trả phòng
  'Nhận phòng, dịch vụ, trả phòng': 'Check-in, services, check-out',
  'Nhận / trả phòng': 'Check-in / out',
  'Trong một đặt phòng: nhận phòng, ghi minibar, thu tiền, gia hạn, đổi phòng, trả phòng và chốt hóa đơn.':
    'Inside a booking: check in, charge the minibar, take payments, extend, move rooms, check out and close the bill.',
  'Nhận phòng và trả phòng': 'Check-in and check-out',
  'Mọi việc với một khách nằm trong màn đặt phòng: nhận phòng, ghi dịch vụ, thu tiền, gia hạn, đổi phòng và trả phòng.':
    'Everything for a guest happens on the booking screen: check-in, services, payments, extensions, room moves and check-out.',
  'Mở một đặt phòng': 'Open a booking',
  'Bấm một dòng để mở. Hướng dẫn sẽ tự đi tiếp khi màn đặt phòng mở ra.': 'Click a row to open it. The guide continues by itself once the booking opens.',
  'Nhận phòng': 'Check in',
  'Nút thao tác đổi theo trạng thái. Khách đến: bấm Nhận phòng, xếp phòng (nếu chưa), khai báo giấy tờ rồi xác nhận; giờ nhận thực tế được ghi lại để tính tiền.':
    'The action buttons change with the booking status. When guests arrive: click Check in, assign a room (if not yet), register their ID documents and confirm; the actual check-in time is recorded for billing.',
  'Gia hạn, đổi phòng': 'Extend, move room',
  'Giờ nhận / trả dự kiến và thực tế. Khách ở thêm thì Gia hạn giờ trả; cần chuyển phòng thì Đổi phòng. Tiền phòng tự tính lại, phòng cũ chuyển sang chờ dọn.':
    'Planned and actual check-in / check-out times. Extend the check-out time when guests stay longer, or Move room. The room charge is recalculated and the old room goes to needs cleaning.',
  'Khách lưu trú': 'Guests',
  'Danh sách khách ở trong phòng kèm giấy tờ để khai báo lưu trú. Thêm khách khi có người đến sau.':
    'The guests staying in the room with their ID documents for residence registration. Add guests who arrive later.',
  'Dịch vụ, minibar': 'Services, minibar',
  'Ghi nước, bia, giặt ủi, hư hỏng vào phòng bằng nút Dịch vụ khi khách đang ở. Tiền cộng vào hóa đơn.':
    'Use the Services button while guests are in house to charge drinks, laundry or damages to the room. They are added to the bill.',
  'Thu tiền': 'Take payment',
  'Thu cọc hoặc thu trước bằng tiền mặt, chuyển khoản, thẻ; tách nhiều hình thức trong một lần thu. Các lần thu, hoàn tiền hiện ở đây.':
    'Take a deposit or prepayment by cash, transfer or card; split one payment across several methods. Payments and refunds are listed here.',
  'Tạm tính': 'Running bill',
  'Tiền phòng máy tự tính theo giờ, qua đêm hoặc theo ngày, cộng phụ thu sớm, muộn và dịch vụ, trừ số đã thu.':
    'The room charge is calculated by hour, overnight or day, plus early / late surcharges and services, minus what has been paid.',
  'Trả phòng': 'Check out',
  'Khách đi: bấm Trả phòng, kiểm tra minibar, thu nốt tiền còn lại và chốt hóa đơn. Phòng tự chuyển sang chờ dọn cho buồng phòng.':
    'When guests leave: click Check out, check the minibar, collect the remaining balance and close the bill. The room moves to needs cleaning for housekeeping.',
  // Tour: Buồng phòng
  'Buồng phòng': 'Housekeeping',
  'Danh sách phòng chờ dọn, xác nhận sạch, báo bảo trì.': 'Rooms waiting to be cleaned, marking rooms clean, reporting maintenance.',
  'Phòng chờ dọn': 'Rooms to clean',
  'Phòng khách vừa trả, đổi phòng hoặc bị đánh dấu bẩn vào danh sách Chờ dọn. Tab Bảo trì là các phòng đang sửa, tạm không cho đặt.':
    'Rooms just checked out, moved from or marked dirty go to the Needs cleaning list. The Maintenance tab lists rooms under repair, which cannot be booked for now.',
  'Xác nhận đã dọn': 'Confirm cleaning',
  'Dọn xong bấm "Sạch" để phòng về trống sạch, lễ tân thấy ngay trên sơ đồ. Phát hiện hư hỏng thì báo bảo trì kèm ghi chú.':
    'When done, mark the room clean so it becomes vacant clean and reception sees it on the map right away. Report damage as maintenance with a note.',
  // Tour: Báo cáo & ca
  'Báo cáo và ca lễ tân': 'Reports and reception shifts',
  'Báo cáo & ca': 'Reports & shifts',
  'Công suất phòng, ADR, RevPAR, doanh thu; mở ca, đóng ca đối soát tiền mặt; nhật ký thao tác.':
    'Occupancy, ADR, RevPAR and revenue; opening and closing shifts with cash reconciliation; the activity log.',
  'Báo cáo, ca và nhật ký': 'Reports, shifts and log',
  'Báo cáo kỳ: số liệu theo khoảng ngày. Ca lễ tân: mở ca, đóng ca và đối soát tiền mặt, ghi chú chênh lệch. Nhật ký thao tác: ai sửa, ai hủy, ai giảm giá và lý do.':
    'Period report: figures for a date range. Reception shifts: open and close shifts, reconcile cash and note any difference. Activity log: who edited, cancelled or discounted and why.',
  'Chỉ số chính': 'Key figures',
  'Công suất phòng, giá phòng bình quân (ADR), doanh thu mỗi phòng sẵn có (RevPAR), doanh thu và thực thu trong kỳ.':
    'Occupancy, average daily rate (ADR), revenue per available room (RevPAR), revenue and cash collected in the period.',
  'Xuất Excel': 'Export to Excel',
  'Tải danh sách thu chi của kỳ đang xem để đối chiếu hoặc gửi kế toán.': 'Download the payments of the period you are viewing to reconcile or send to your accountant.',
  'Có gì mới': "What's new",
  // Hành trình
  'Hướng dẫn đầy đủ': 'Complete walkthrough',
  'Đi lần lượt qua các màn chính, từ chuẩn bị cơ sở, phòng và giá tới nhận, trả phòng và xem báo cáo.':
    'Goes through the main screens in order, from setting up the property, rooms and rates to checking guests in and out and reading reports.',
  'Tổng quan': 'Overview',
  'Tiếp: {screen} →': 'Next: {screen} →',
  'Màn {screen}/{screens} · Bước {current}/{total}': 'Screen {screen}/{screens} · Step {current}/{total}',
  'Bỏ qua': 'Skip',
  'Dừng hướng dẫn': 'Stop the guide',
  'Xem toàn bộ từ đầu': 'Start from the beginning',
  'Tiếp tục từ chỗ dừng': 'Continue where you left off',
  'Đang dừng ở: {screen}': 'Stopped at: {screen}',
  'Từ màn này đến hết': 'From this screen to the end',
  'Chỉ màn này': 'This screen only',
  'Hướng dẫn theo từng màn': 'Guides by screen',
  'Xem lại một màn riêng lẻ.': 'Replay a single screen.',
  'Chạy liền mạch qua {n} màn; màn tài khoản của bạn không dùng sẽ tự bỏ qua.': 'Runs through {n} screens in one go; screens your account cannot use are skipped.',
};

export default en;
