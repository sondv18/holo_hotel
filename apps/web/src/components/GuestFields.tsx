// SPDX-License-Identifier: GPL-3.0-or-later
// Thông tin khách lưu trú cần thiết để thông báo lưu trú: họ tên, giấy tờ, ngày sinh, quốc tịch, địa chỉ.
import { t } from '../lib/i18n.ts';
import { Field, Input, Select } from './ui.tsx';

export interface GuestForm {
  fullName: string;
  phone: string;
  idType: 'cccd' | 'passport' | 'other';
  idNo: string;
  dob: string;
  gender: '' | 'male' | 'female' | 'other';
  nationality: string;
  address: string;
  primary: boolean;
}

export const emptyGuest = (primary = false): GuestForm => ({ fullName: '', phone: '', idType: 'cccd', idNo: '', dob: '', gender: '', nationality: 'Việt Nam', address: '', primary });

export function GuestFields({ value: g, onChange }: { value: GuestForm; onChange: (g: GuestForm) => void }) {
  const set = (p: Partial<GuestForm>) => onChange({ ...g, ...p });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t('Họ tên khách')}>
        <Input value={g.fullName} onChange={(e) => set({ fullName: e.target.value })} autoFocus />
      </Field>
      <Field label={t('Số điện thoại')}>
        <Input value={g.phone} onChange={(e) => set({ phone: e.target.value })} />
      </Field>
      <Field label={t('Loại giấy tờ')}>
        <Select value={g.idType} onChange={(e) => set({ idType: e.target.value as GuestForm['idType'] })}>
          <option value="cccd">{t('Căn cước / CCCD')}</option>
          <option value="passport">{t('Hộ chiếu')}</option>
          <option value="other">{t('Khác')}</option>
        </Select>
      </Field>
      <Field label={t('Số giấy tờ')}>
        <Input value={g.idNo} onChange={(e) => set({ idNo: e.target.value.trim() })} />
      </Field>
      <Field label={t('Ngày sinh')}>
        <Input type="date" value={g.dob} onChange={(e) => set({ dob: e.target.value })} />
      </Field>
      <Field label={t('Giới tính')}>
        <Select value={g.gender} onChange={(e) => set({ gender: e.target.value as GuestForm['gender'] })}>
          <option value="">—</option>
          <option value="male">{t('Nam')}</option>
          <option value="female">{t('Nữ')}</option>
          <option value="other">{t('Khác')}</option>
        </Select>
      </Field>
      <Field label={t('Quốc tịch')}>
        <Input value={g.nationality} onChange={(e) => set({ nationality: e.target.value })} />
      </Field>
      <Field label={t('Địa chỉ thường trú')}>
        <Input value={g.address} onChange={(e) => set({ address: e.target.value })} />
      </Field>
    </div>
  );
}
