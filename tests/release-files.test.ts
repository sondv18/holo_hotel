// SPDX-License-Identifier: GPL-3.0-or-later
// Các file đi kèm bản phát hành không còn sót tên của khuôn dựng (HOLO Salon).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['THIRD_PARTY_LICENSES.txt', 'launcher/app.manifest', 'deploy/.env.example', 'docs/04-cai-dat-vps.md'].filter((f) => fs.existsSync(path.join(root, f)));

describe('file phát hành', () => {
  it.each(files)('%s không còn tên của khuôn (Salon)', (f) => {
    expect(read(f)).not.toMatch(/salon/i);
  });
  // Chữ của ngành khác sót từ khuôn (tiệm tóc, quán ăn, cửa hàng) trong những gì người dùng nhìn thấy:
  // hộp thoại cài / gỡ, hướng dẫn nhanh, tài liệu cài, cấu hình kèm theo.
  const userFacing = ['installer/HotelHoloAI.nsi', 'docs/HUONG-DAN-NHANH.txt', 'deploy/Caddyfile', 'deploy/install.sh', 'docs/04-cai-dat-vps.md', 'apps/web/index.html'].filter((f) =>
    fs.existsSync(path.join(root, f)),
  );
  it.each(userFacing)('%s không còn chữ của ngành khác (thợ, xoay tua, quán, món, bếp, thu ngân)', (f) => {
    const word = (w: string) => `(?<!\\p{L})${w}(?!\\p{L})`;
    const bad = new RegExp(['thợ', 'xoay tua', 'quán', 'món', 'bếp', 'thu ngân', 'cửa hàng'].map(word).join('|'), 'iu');
    expect(read(f)).not.toMatch(bad);
  });
  it('manifest của launcher mang tên HotelHoloAI', () => {
    expect(read('launcher/app.manifest')).toContain('name="HotelHoloAI.Launcher"');
  });
  it('file giấy phép bên thứ ba ghi tên HOLO Hotel', () => {
    expect(read('THIRD_PARTY_LICENSES.txt').split(/\r?\n/)[0]).toMatch(/^HOLO Hotel /);
  });
});
