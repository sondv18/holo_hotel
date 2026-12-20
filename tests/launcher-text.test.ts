// SPDX-License-Identifier: GPL-3.0-or-later
// Mô tả launcher (thuộc tính file .exe) và package.json đúng ngành của app, không sót mô tả của khuôn dựng.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const cs = fs.readdirSync(path.join(root, 'launcher')).filter((f) => f.endsWith('.cs'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { description: string };

describe('mô tả phần mềm', () => {
  it.each(cs)('launcher/%s không mang mô tả của khuôn', (f) => {
    const src = fs.readFileSync(path.join(root, 'launcher', f), 'utf8');
    expect(src).not.toMatch(/cat toc|quan an|san xuat noi dung/i);
    expect(src).toMatch(/AssemblyDescription\("[^"]+ - GPL-3\.0-or-later"\)/);
  });
  it('launcher mô tả đúng ngành khách sạn', () => {
    const all = cs.map((f) => fs.readFileSync(path.join(root, 'launcher', f), 'utf8')).join('\n');
    expect(all).toMatch(/AssemblyDescription\("Quan ly khach san, nha nghi - GPL-3\.0-or-later"\)/);
  });
  it('package.json không mang mô tả của khuôn', () => {
    expect(pkg.description).not.toMatch(/cắt tóc|tóc|quán ăn|cho thuê ô tô/);
  });
});
