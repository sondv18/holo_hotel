// SPDX-License-Identifier: GPL-3.0-or-later
// Danh mục dịch vụ, minibar, giặt là, ăn uống. Đổi giá chỉ áp dụng cho dòng ghi sau đó.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { CHARGE_KIND_LABELS, CHARGE_KINDS, type CatalogItemDto, type ChargeKind } from '@hotel/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { Badge, Button, Empty, Field, Input, Loading, Modal, PageHeader, Select } from '../components/ui.tsx';

type Form = Omit<CatalogItemDto, 'id'> & { id: string | null };
const empty = (): Form => ({ id: null, name: '', kind: 'minibar', unit: '', price: 0, sort: 0, active: true });

export default function Catalog() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['catalog'], queryFn: () => api.get<CatalogItemDto[]>('/catalog') });
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!f) return;
    setBusy(true);
    try {
      const { id, ...body } = f;
      await (id ? api.put(`/catalog/${id}`, body) : api.post('/catalog', body));
      await qc.invalidateQueries({ queryKey: ['catalog'] });
      setF(null);
      toast(t('Đã lưu'));
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Dịch vụ & minibar')}
        actions={
          <Button data-tour="catalog-add" onClick={() => setF(empty())}>
            <Plus size={16} /> {t('Thêm')}
          </Button>
        }
      />
      {!q.data ? (
        <Loading />
      ) : q.data.length === 0 ? (
        <Empty title={t('Chưa có dịch vụ')} />
      ) : (
        <div data-tour="catalog-list" className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2">{t('Tên')}</th>
                <th className="px-3 py-2">{t('Nhóm')}</th>
                <th className="px-3 py-2">{t('Đơn vị')}</th>
                <th className="px-3 py-2 text-right">{t('Giá')}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {q.data.map((i) => (
                <tr key={i.id} className={i.active ? '' : 'text-slate-400'}>
                  <td className="px-3 py-2 font-semibold">
                    {i.name} {!i.active && <Badge>{t('Ngừng dùng')}</Badge>}
                  </td>
                  <td className="px-3 py-2">{t(CHARGE_KIND_LABELS[i.kind])}</td>
                  <td className="px-3 py-2">{i.unit}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(i.price)}</td>
                  <td className="px-3 py-2 text-right">
                    <Button size="xs" variant="outline" onClick={() => setF({ ...i })}>
                      {t('Sửa')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {f && (
        <Modal
          open
          onClose={() => setF(null)}
          title={f.id ? t('Sửa dịch vụ') : t('Thêm dịch vụ')}
          footer={
            <>
              <Button variant="ghost" onClick={() => setF(null)}>
                {t('Hủy')}
              </Button>
              <Button onClick={save} loading={busy}>
                {t('Lưu')}
              </Button>
            </>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Tên')} className="sm:col-span-2">
              <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
            </Field>
            <Field label={t('Nhóm')}>
              <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ChargeKind })}>
                {CHARGE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(CHARGE_KIND_LABELS[k])}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('Đơn vị')}>
              <Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
            </Field>
            <Field label={t('Giá')}>
              <Input type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: Math.max(0, Math.round(Number(e.target.value))) })} />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {t('Đang dùng')}
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
