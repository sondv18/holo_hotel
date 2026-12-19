// SPDX-License-Identifier: GPL-3.0-or-later
// Buồng phòng: danh sách phòng chờ dọn, xác nhận sạch, đánh dấu bẩn, bật/tắt bảo trì.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { MapRoomDto, RoomMapDto } from '@hotel/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { ROOM_STATUS } from '../lib/hotel.ts';
import { Badge, Button, Card, Empty, Loading, PageHeader, Tabs, cx } from '../components/ui.tsx';

type Tab = 'dirty' | 'all' | 'maintenance';

export default function Housekeeping() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['map'], queryFn: () => api.get<RoomMapDto>('/map'), refetchInterval: 30_000 });
  const [tab, setTab] = useState<Tab>('dirty');
  const [busy, setBusy] = useState('');
  const act = async (r: MapRoomDto, path: string, body: unknown, ok: string) => {
    setBusy(r.id);
    try {
      await api.post(`/rooms/${r.id}/${path}`, body);
      await qc.invalidateQueries({ queryKey: ['map'] });
      toast(ok);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy('');
    }
  };
  if (!q.data) return <Loading />;
  const rooms = q.data.areas.flatMap((a) => a.rooms.map((r) => ({ ...r, areaName: a.name })));
  const shown = rooms.filter((r) => (tab === 'dirty' ? r.housekeeping === 'dirty' : tab === 'maintenance' ? r.maintenance : true));
  return (
    <div className="space-y-4">
      <PageHeader title={t('Buồng phòng')} subtitle={t('Phòng khách vừa trả, đổi phòng hoặc được đánh dấu bẩn sẽ vào danh sách chờ dọn.')} />
      <div data-tour="hk-tabs">
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'dirty', label: `${t('Chờ dọn')} (${rooms.filter((r) => r.housekeeping === 'dirty').length})` },
          { id: 'maintenance', label: `${t('Bảo trì')} (${rooms.filter((r) => r.maintenance).length})` },
          { id: 'all', label: t('Tất cả phòng') },
        ]}
      />
      </div>
      {shown.length === 0 ? (
        <Empty title={tab === 'dirty' ? t('Không có phòng chờ dọn') : t('Không có phòng')} />
      ) : (
        <div data-tour="hk-list" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((r) => (
            <Card key={r.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-bold">{r.name}</div>
                  <div className="text-xs text-slate-500">
                    {r.areaName} · {r.typeName}
                  </div>
                </div>
                <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold text-white', ROOM_STATUS[r.status].dot)}>{t(ROOM_STATUS[r.status].label)}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1 text-xs">
                <Badge color={r.housekeeping === 'clean' ? 'emerald' : 'violet'}>{r.housekeeping === 'clean' ? t('Sạch') : t('Bẩn')}</Badge>
                {r.stay && <Badge color="brand">{t('Có khách')}</Badge>}
                {r.maintenance && <Badge color="slate">{r.maintenanceNote}</Badge>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {r.housekeeping === 'dirty' ? (
                  <Button size="sm" loading={busy === r.id} onClick={() => void act(r, 'housekeeping', { status: 'clean' }, t('Đã xác nhận phòng sạch'))}>
                    {t('Xác nhận sạch')}
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" loading={busy === r.id} onClick={() => void act(r, 'housekeeping', { status: 'dirty' }, t('Đã đánh dấu bẩn'))}>
                    {t('Đánh dấu bẩn')}
                  </Button>
                )}
                {r.maintenance ? (
                  <Button size="sm" variant="outline" onClick={() => void act(r, 'maintenance', { on: false }, t('Đã hết bảo trì'))}>
                    {t('Hết bảo trì')}
                  </Button>
                ) : (
                  !r.stay && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const note = prompt(t('Lý do bảo trì'));
                        if (note) void act(r, 'maintenance', { on: true, note }, t('Đã chuyển bảo trì'));
                      }}
                    >
                      {t('Bảo trì')}
                    </Button>
                  )
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
