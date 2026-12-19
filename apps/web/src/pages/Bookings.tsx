// SPDX-License-Identifier: GPL-3.0-or-later
// Danh sách đặt phòng: tìm theo tên không dấu / SĐT / số giấy tờ / mã / phòng, lọc trạng thái và khoảng
// ngày, xuất Excel (CSV), tạo đặt phòng mới.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Download, LogIn, Plus, Search } from 'lucide-react';
import { BOOKING_STATUS_LABELS, RATE_LABELS, type BookingListItemDto } from '@hotel/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime, fmtVnd } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { STATUS_COLOR } from '../lib/hotel.ts';
import { Badge, Button, Empty, Input, Loading, PageHeader, Select } from '../components/ui.tsx';
import { BookingForm } from '../components/BookingForm.tsx';

const FILTERS = [
  ['active', 'Đang hiệu lực'],
  ['', 'Tất cả'],
  ['hold', 'Giữ chỗ'],
  ['confirmed', 'Đã xác nhận'],
  ['checked_in', 'Đang ở'],
  ['checked_out', 'Đã trả phòng'],
  ['debt', 'Còn nợ'],
  ['cancelled', 'Đã hủy'],
  ['no_show', 'Không đến'],
] as const;

export default function Bookings() {
  const nav = useNavigate();
  const can = useApp((s) => s.can);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [form, setForm] = useState<'book' | 'walkin' | null>(null);
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
  const list = useQuery({ queryKey: ['bookings', params], queryFn: () => api.get<BookingListItemDto[]>(`/bookings?${params}`) });

  const exportCsv = async () => {
    try {
      await download(`/bookings/export?${params}`, 'dat-phong.csv');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Đặt phòng')}
        actions={
          <>
            {can('report.view') && (
              <Button variant="outline" onClick={exportCsv}>
                <Download size={16} /> {t('Xuất Excel')}
              </Button>
            )}
            {can('booking.create') && (
              <>
                <Button variant="outline" onClick={() => setForm('walkin')}>
                  <LogIn size={16} /> {t('Khách vãng lai')}
                </Button>
                <Button data-tour="bookings-new" onClick={() => setForm('book')}>
                  <Plus size={16} /> {t('Đặt phòng')}
                </Button>
              </>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search size={16} className="absolute top-3 left-3 text-slate-400" />
          <Input data-tour="bookings-search" className="pl-9" placeholder={t('Tìm tên, SĐT, số giấy tờ, mã, phòng…')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          {FILTERS.map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </Select>
        <Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} title={t('Từ ngày')} />
        <Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} title={t('Đến ngày')} />
      </div>
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty title={t('Không có đặt phòng phù hợp')} />
      ) : (
        <div data-tour="bookings-list" className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2">{t('Mã')}</th>
                <th className="px-3 py-2">{t('Khách')}</th>
                <th className="px-3 py-2">{t('Phòng')}</th>
                <th className="px-3 py-2">{t('Nhận')}</th>
                <th className="px-3 py-2">{t('Trả')}</th>
                <th className="px-3 py-2">{t('Trạng thái')}</th>
                <th className="px-3 py-2 text-right">{t('Tổng')}</th>
                <th className="px-3 py-2 text-right">{t('Còn lại')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((b) => (
                <tr key={b.id} className="cursor-pointer hover:bg-slate-50" onClick={() => nav(`/bookings/${b.id}`)}>
                  <td className="px-3 py-2 font-mono text-xs">{b.code}</td>
                  <td className="px-3 py-2">
                    <div className="font-semibold">{b.guestName}</div>
                    <div className="text-xs text-slate-500">{b.guestPhone}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div>{b.roomName || <span className="text-slate-400">{t('Chưa xếp')}</span>}</div>
                    <div className="text-xs text-slate-500">
                      {b.roomTypeName} · {t(RATE_LABELS[b.rateType])}
                    </div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDateTime(b.checkInAt ?? b.checkInPlan)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDateTime(b.checkOutAt ?? b.checkOutPlan)}</td>
                  <td className="px-3 py-2">
                    <Badge color={STATUS_COLOR[b.status]}>{t(BOOKING_STATUS_LABELS[b.status])}</Badge>
                    {b.holdExpired && (
                      <Badge color="red" className="ml-1">
                        {t('Hết hạn')}
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(b.total)}</td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${b.balance > 0 ? 'text-amber-700' : b.balance < 0 ? 'text-red-600' : 'text-slate-400'}`}>{fmtVnd(b.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {form && <BookingForm walkin={form === 'walkin'} preset={{}} onClose={() => setForm(null)} />}
    </div>
  );
}
