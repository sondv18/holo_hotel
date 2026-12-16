// SPDX-License-Identifier: GPL-3.0-or-later
// Danh mục dịch vụ / minibar / giặt là; chính sách giờ vào/ra; nhật ký thao tác.
import type { z } from 'zod';
import type { AuditDto, CatalogItemDto, CatalogItemInput, Policy, PolicyInput } from '@hotel/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getPolicy } from './common.ts';
import { hmToMin } from '@hotel/shared';

const itemDto = (r: Row): CatalogItemDto => ({ id: r.id, name: r.name, kind: r.kind, unit: r.unit, price: r.price, sort: r.sort, active: !!r.active });

export function listItems(ctx: AppContext): CatalogItemDto[] {
  return ctx.db.all<Row>('SELECT * FROM catalog_items ORDER BY active DESC, kind, sort, name COLLATE NOCASE').map(itemDto);
}

/** Đổi giá danh mục không ảnh hưởng dòng dịch vụ đã ghi (giá chốt lúc ghi — BR-18). */
export function saveItem(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof CatalogItemInput>): CatalogItemDto {
  requirePerm(actor, 'catalog.manage');
  const now = ctx.now();
  const iid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      if (!ctx.db.run('UPDATE catalog_items SET name=?, kind=?, unit=?, price=?, sort=?, active=?, updated_at=? WHERE id=?', i.name, i.kind, i.unit, i.price, i.sort, i.active, now, id).changes) throw notFound('Dịch vụ');
    } else {
      ctx.db.run('INSERT INTO catalog_items(id, name, kind, unit, price, sort, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)', iid, i.name, i.kind, i.unit, i.price, i.sort, i.active, now, now);
    }
    ctx.audit(actor, id ? 'catalog.update' : 'catalog.create', 'catalog_item', iid, i);
  });
  ctx.notify('catalog');
  return itemDto(ctx.db.get<Row>('SELECT * FROM catalog_items WHERE id = ?', iid)!);
}

export function savePolicy(ctx: AppContext, actor: Actor, i: z.infer<typeof PolicyInput>): Policy {
  requirePerm(actor, 'settings.manage');
  const sorted = (a: { at: string }[]) => a.every((x, k) => k === 0 || hmToMin(a[k - 1]!.at) < hmToMin(x.at));
  if (!sorted(i.early) || !sorted(i.late)) throw badRequest('Các mốc phụ thu phải sắp tăng dần');
  ctx.db.tx(() => {
    ctx.setSetting('policy', i);
    ctx.audit(actor, 'policy.update', 'settings', 'policy', i);
  });
  return getPolicy(ctx);
}

export function listAudit(ctx: AppContext, actor: Actor, q: { entityId?: string; limit: number }): AuditDto[] {
  requirePerm(actor, 'audit.view');
  const rows = q.entityId
    ? ctx.db.all<Row>('SELECT a.*, u.full_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id WHERE a.entity_id = ? ORDER BY a.created_at DESC LIMIT ?', q.entityId, q.limit)
    : ctx.db.all<Row>('SELECT a.*, u.full_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC LIMIT ?', q.limit);
  return rows.map((a) => ({
    id: a.id,
    action: a.action,
    entityType: a.entity_type,
    entityId: a.entity_id,
    meta: a.meta_json ? JSON.parse(a.meta_json) : null,
    userName: a.full_name ?? '',
    createdAt: a.created_at,
  }));
}
