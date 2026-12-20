// SPDX-License-Identifier: GPL-3.0-or-later
// Ai được vào màn Báo cáo & ca và thấy tab nào. Lễ tân không xem báo cáo kỳ nhưng phải tự mở / đóng ca
// của mình (quyền shift.manage), nên màn này mở cho cả hai quyền; tab nào hiện tùy quyền.
import type { Permission } from '@hotel/shared';

export type ReportsTab = 'summary' | 'shift' | 'audit';

/** Quyền để thấy mục menu "Báo cáo & ca" (có một trong các quyền là đủ). */
export const REPORTS_NEED: Permission[] = ['report.view', 'shift.manage'];

export function canAny(can: (p: Permission) => boolean, need: Permission | Permission[] | undefined): boolean {
  if (!need) return true;
  return Array.isArray(need) ? need.some((p) => can(p)) : can(need);
}

/** Các tab của màn Báo cáo & ca theo quyền; tab đầu là tab mở sẵn. */
export function reportsTabs(can: (p: Permission) => boolean): ReportsTab[] {
  const tabs: ReportsTab[] = [];
  if (can('report.view')) tabs.push('summary');
  if (can('report.view') || can('shift.manage')) tabs.push('shift');
  if (can('audit.view')) tabs.push('audit');
  return tabs;
}
