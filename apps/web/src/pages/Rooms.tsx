// SPDX-License-Identifier: GPL-3.0-or-later
// Khai báo tầng/khu, loại phòng & bảng giá (giờ đầu, giờ tiếp, qua đêm, ngày, phụ thu thêm khách), phòng.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import type { AreaDto, RoomDto, RoomTypeDto } from '@hotel/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Tabs } from '../components/ui.tsx';

type Tab = 'types' | 'rooms' | 'areas';

export default function Rooms() {
  const [tab, setTab] = useState<Tab>('types');
  return (
    <div>
      <PageHeader title={t('Phòng & giá')} />
      <div data-tour="rooms-tabs">
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'types', label: t('Loại phòng & bảng giá') },
          { id: 'rooms', label: t('Phòng') },
          { id: 'areas', label: t('Tầng / khu') },
        ]}
      />
      </div>
      {tab === 'types' && <Types />}
      {tab === 'rooms' && <RoomList />}
      {tab === 'areas' && <Areas />}
    </div>
  );
}

function useSave(key: string) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const save = async (path: string, id: string | null, body: unknown) => {
    setBusy(true);
    try {
      await (id ? api.put(`${path}/${id}`, body) : api.post(path, body));
      await qc.invalidateQueries({ queryKey: [key] });
      await qc.invalidateQueries({ queryKey: ['map'] });
      toast(t('Đã lưu'));
      return true;
    } catch (e) {
      toast(errMsg(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, save };
}

function Foot({ onClose, onSave, busy }: { onClose: () => void; onSave: () => void; busy: boolean }) {
  return (
    <>
      <Button variant="ghost" onClick={onClose}>
        {t('Hủy')}
      </Button>
      <Button onClick={onSave} loading={busy}>
        {t('Lưu')}
      </Button>
    </>
  );
}

type TypeForm = Omit<RoomTypeDto, 'id'> & { id: string | null };
const emptyType = (): TypeForm => ({ id: null, name: '', capacity: 2, maxGuests: 3, hourFirst: 0, hourNext: 0, overnight: 0, daily: 0, extraGuestFee: 0, note: '', sort: 0, active: true });

function Types() {
  const q = useQuery({ queryKey: ['room-types'], queryFn: () => api.get<RoomTypeDto[]>('/room-types') });
  const [f, setF] = useState<TypeForm | null>(null);
  const { busy, save } = useSave('room-types');
  const num = (k: keyof TypeForm, label: string) => (
    <Field label={label}>
      <Input type="number" min={0} value={f![k] as number} onChange={(e) => setF({ ...f!, [k]: Math.max(0, Math.round(Number(e.target.value))) })} />
    </Field>
  );
  return (
    <div className="space-y-3">
      <div className="flex justify-between gap-2">
        <p className="text-sm text-slate-500">{t('Đổi giá chỉ áp dụng cho đặt phòng tạo sau; đặt phòng đã có giữ giá đã chốt.')}</p>
        <Button data-tour="rooms-add-type" onClick={() => setF(emptyType())}>
          <Plus size={16} /> {t('Thêm loại phòng')}
        </Button>
      </div>
      {!q.data ? (
        <Loading />
      ) : q.data.length === 0 ? (
        <Empty title={t('Chưa có loại phòng')} />
      ) : (
        <div data-tour="rooms-types" className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2">{t('Loại phòng')}</th>
                <th className="px-3 py-2">{t('Khách')}</th>
                <th className="px-3 py-2 text-right">{t('Giờ đầu')}</th>
                <th className="px-3 py-2 text-right">{t('Giờ tiếp')}</th>
                <th className="px-3 py-2 text-right">{t('Qua đêm')}</th>
                <th className="px-3 py-2 text-right">{t('Ngày')}</th>
                <th className="px-3 py-2 text-right">{t('Thêm khách')}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {q.data.map((x) => (
                <tr key={x.id} className={x.active ? '' : 'text-slate-400'}>
                  <td className="px-3 py-2 font-semibold">
                    {x.name} {!x.active && <Badge>{t('Ngừng dùng')}</Badge>}
                  </td>
                  <td className="px-3 py-2">
                    {x.capacity} / {x.maxGuests}
                  </td>
                  <td className="px-3 py-2 text-right">{fmtVnd(x.hourFirst)}</td>
                  <td className="px-3 py-2 text-right">{fmtVnd(x.hourNext)}</td>
                  <td className="px-3 py-2 text-right">{fmtVnd(x.overnight)}</td>
                  <td className="px-3 py-2 text-right">{fmtVnd(x.daily)}</td>
                  <td className="px-3 py-2 text-right">{fmtVnd(x.extraGuestFee)}</td>
                  <td className="px-3 py-2 text-right">
                    <Button size="xs" variant="outline" onClick={() => setF({ ...x })}>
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
          wide
          onClose={() => setF(null)}
          title={f.id ? t('Sửa loại phòng') : t('Thêm loại phòng')}
          footer={
            <Foot
              onClose={() => setF(null)}
              busy={busy}
              onSave={async () => {
                const { id, ...body } = f;
                if (await save('/room-types', id, body)) setF(null);
              }}
            />
          }
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('Tên loại phòng')} className="sm:col-span-3">
              <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
            </Field>
            {num('capacity', t('Số khách tiêu chuẩn'))}
            {num('maxGuests', t('Số khách tối đa'))}
            {num('extraGuestFee', t('Phụ thu mỗi khách thêm'))}
            {num('hourFirst', t('Giá giờ đầu'))}
            {num('hourNext', t('Giá giờ tiếp theo'))}
            {num('overnight', t('Giá qua đêm'))}
            {num('daily', t('Giá ngày'))}
            {num('sort', t('Thứ tự'))}
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {t('Đang dùng')}
            </label>
            <Field label={t('Ghi chú')} className="sm:col-span-3">
              <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

type RoomForm = { id: string | null; areaId: string; typeId: string; name: string; note: string; sort: number; active: boolean };

function RoomList() {
  const rooms = useQuery({ queryKey: ['rooms'], queryFn: () => api.get<RoomDto[]>('/rooms') });
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api.get<AreaDto[]>('/areas') });
  const types = useQuery({ queryKey: ['room-types'], queryFn: () => api.get<RoomTypeDto[]>('/room-types') });
  const [f, setF] = useState<RoomForm | null>(null);
  const { busy, save } = useSave('rooms');
  if (!rooms.data || !areas.data || !types.data) return <Loading />;
  const typeName = (id: string) => types.data.find((x) => x.id === id)?.name ?? '';
  const ready = areas.data.length > 0 && types.data.length > 0;
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button disabled={!ready} onClick={() => setF({ id: null, areaId: areas.data[0]!.id, typeId: types.data[0]!.id, name: '', note: '', sort: rooms.data.length, active: true })}>
          <Plus size={16} /> {t('Thêm phòng')}
        </Button>
      </div>
      {!ready && <Empty title={t('Khai báo tầng / khu và loại phòng trước')} />}
      {areas.data.map((a) => {
        const list = rooms.data.filter((r) => r.areaId === a.id);
        if (!list.length) return null;
        return (
          <Card key={a.id} title={a.name}>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {list.map((r) => (
                <button key={r.id} className="rounded-lg border border-slate-200 p-2 text-left hover:border-brand-400" onClick={() => setF({ ...r })}>
                  <div className="font-semibold">
                    {r.name} {!r.active && <Badge>{t('Ngừng dùng')}</Badge>}
                  </div>
                  <div className="text-xs text-slate-500">{typeName(r.typeId)}</div>
                </button>
              ))}
            </div>
          </Card>
        );
      })}
      {f && (
        <Modal
          open
          onClose={() => setF(null)}
          title={f.id ? t('Sửa phòng') : t('Thêm phòng')}
          footer={
            <Foot
              onClose={() => setF(null)}
              busy={busy}
              onSave={async () => {
                const { id, ...body } = f;
                if (await save('/rooms', id, body)) setF(null);
              }}
            />
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Tên / số phòng')}>
              <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
            </Field>
            <Field label={t('Thứ tự')}>
              <Input type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) })} />
            </Field>
            <Field label={t('Tầng / khu')}>
              <Select value={f.areaId} onChange={(e) => setF({ ...f, areaId: e.target.value })}>
                {areas.data.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('Loại phòng')}>
              <Select value={f.typeId} onChange={(e) => setF({ ...f, typeId: e.target.value })}>
                {types.data.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('Ghi chú')} className="sm:col-span-2">
              <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {t('Đang dùng')}
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Areas() {
  const q = useQuery({ queryKey: ['areas'], queryFn: () => api.get<AreaDto[]>('/areas') });
  const [f, setF] = useState<(Omit<AreaDto, 'id'> & { id: string | null }) | null>(null);
  const { busy, save } = useSave('areas');
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button onClick={() => setF({ id: null, name: '', sort: q.data?.length ?? 0, active: true })}>
          <Plus size={16} /> {t('Thêm tầng / khu')}
        </Button>
      </div>
      {!q.data ? (
        <Loading />
      ) : (
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {q.data.map((a) => (
            <button key={a.id} className="rounded-lg border border-slate-200 bg-white p-3 text-left hover:border-brand-400" onClick={() => setF({ ...a })}>
              <div className="font-semibold">{a.name}</div>
              {!a.active && <Badge>{t('Ngừng dùng')}</Badge>}
            </button>
          ))}
        </div>
      )}
      {f && (
        <Modal
          open
          onClose={() => setF(null)}
          title={f.id ? t('Sửa tầng / khu') : t('Thêm tầng / khu')}
          footer={
            <Foot
              onClose={() => setF(null)}
              busy={busy}
              onSave={async () => {
                const { id, ...body } = f;
                if (await save('/areas', id, body)) setF(null);
              }}
            />
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Tên')}>
              <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
            </Field>
            <Field label={t('Thứ tự')}>
              <Input type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) })} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {t('Đang dùng')}
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
