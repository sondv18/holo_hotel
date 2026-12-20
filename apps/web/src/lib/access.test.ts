// SPDX-License-Identifier: GPL-3.0-or-later
// Màn Báo cáo & ca theo vai trò: lễ tân phải vào được để tự mở / đóng ca (lỗi cũ: menu đòi report.view).
import { describe, expect, it } from 'vitest';
import { permissionsOf, type Permission, type SystemRole } from '@hotel/shared';
import { REPORTS_NEED, canAny, reportsTabs } from './access.ts';

const canOf = (role: SystemRole) => {
  const perms = new Set<Permission>(permissionsOf(role));
  return (p: Permission) => perms.has(p);
};

describe('màn Báo cáo & ca theo vai trò', () => {
  it('lễ tân thấy mục menu và chỉ có tab Ca lễ tân (mở sẵn)', () => {
    expect(canAny(canOf('receptionist'), REPORTS_NEED)).toBe(true);
    expect(reportsTabs(canOf('receptionist'))).toEqual(['shift']);
  });

  it('chủ, kế toán xem báo cáo kỳ trước; buồng phòng không thấy màn này', () => {
    expect(reportsTabs(canOf('owner'))[0]).toBe('summary');
    expect(reportsTabs(canOf('accountant'))).toContain('shift');
    expect(canAny(canOf('housekeeper'), REPORTS_NEED)).toBe(false);
    expect(reportsTabs(canOf('housekeeper'))).toEqual([]);
  });

  it('mọi vai trò có quyền mở ca đều vào được màn có nút mở ca', () => {
    for (const role of ['owner', 'manager', 'receptionist', 'housekeeper', 'accountant'] as SystemRole[]) {
      const can = canOf(role);
      if (can('shift.manage')) {
        expect(canAny(can, REPORTS_NEED), role).toBe(true);
        expect(reportsTabs(can), role).toContain('shift');
      }
    }
  });
});
