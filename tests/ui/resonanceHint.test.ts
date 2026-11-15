import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCampaignLevel, resonanceHintText } from '../../assets/scripts/lobby/campaignLevels';
import layout from '../../assets/scripts/ui/p0Layout.json';

const root = path.resolve(__dirname, '../..');
const jinrui = { name: '烬蕊', element: 'fire' };
const shuangling = { name: '霜铃', element: 'ice' };
const yanren = { name: '炎刃', element: 'fire' };

function noDigits(text: string): void {
  expect(text).not.toMatch(/\d/);
}

describe('hero select resonance hint', () => {
  it('tells a solo hero the resonance color and that dual play is closed', () => {
    const level = getCampaignLevel('main_01');
    const text = resonanceHintText(level, [jinrui], 1);
    expect(text).toBe('烬蕊 · 火 · 共鸣红 · 消红加速攒怒\n暂未开放双人共鸣');
    expect(text).not.toContain('点头像');
    expect(text).not.toMatch(/视想|遥视怒|消耗加速/);
    noDigits(text);
  });

  it('keeps the same readable line when the solo hero is off-element', () => {
    const level = getCampaignLevel('main_05');
    const text = resonanceHintText(level, [jinrui], 1);
    expect(text).toBe('烬蕊 · 火 · 共鸣红 · 消红加速攒怒\n暂未开放双人共鸣');
    noDigits(text);
  });

  it('does not pile obstacle jargon onto the resonance line', () => {
    const level = getCampaignLevel('main_04');
    const text = resonanceHintText(level, [jinrui], 1);
    expect(text).toContain('烬蕊 · 火 · 共鸣红');
    expect(text).toContain('暂未开放双人共鸣');
    expect(text).not.toContain('本关障碍');
    noDigits(text);
  });

  it('stays on the one hero when a dual slot is open but only one is selected', () => {
    const level = getCampaignLevel('main_08');
    const text = resonanceHintText(level, [jinrui], 2);
    expect(text).toBe('烬蕊 · 火 · 共鸣红 · 消红加速攒怒');
    expect(text).not.toContain('暂未开放');
    expect(text).not.toContain('点头像');
    noDigits(text);
  });

  it('names the main_08 pair without an avatar-switch instruction', () => {
    const level = getCampaignLevel('main_08');
    const text = resonanceHintText(level, [jinrui, shuangling], 2);
    expect(text).toContain('烬蕊 · 火 · 共鸣红');
    expect(text).toContain('霜铃 · 冰 · 共鸣蓝');
    expect(text).not.toContain('点头像');
    expect(text).not.toContain('暂未开放');
    noDigits(text);
  });

  it('names a same-element pair without an avatar-switch instruction', () => {
    const level = getCampaignLevel('main_10');
    const text = resonanceHintText(level, [jinrui, yanren], 2);
    expect(text).toContain('烬蕊 · 火 · 共鸣红');
    expect(text).toContain('炎刃 · 火 · 共鸣红');
    expect(text).not.toContain('点头像');
    expect(text).not.toContain('本关点头像');
    expect(text).not.toContain('暂未开放');
    noDigits(text);
  });

  it('falls back without a level or a hero', () => {
    expect(resonanceHintText(null, [], 1)).toBe('选择出战英雄\n暂未开放双人共鸣');
    expect(resonanceHintText(null, [jinrui], 1)).toBe('烬蕊 · 火 · 共鸣红 · 消红加速攒怒\n暂未开放双人共鸣');
  });
});

describe('hero select view copy', () => {
  it('bakes the approved rage line and not the misread skill phrase', () => {
    const text = fs.readFileSync(path.join(root, 'assets/bundles/hero/HeroSelectView.prefab'), 'utf8');
    expect(text).toContain('消红加速攒怒');
    expect(text).toContain('暂未开放双人共鸣');
    expect(text).toContain('通关第5关');
    expect(text).toContain('通关第25关');
    expect(text).not.toMatch(/视想|遥视怒|消红加遥视怒|引燃/);
  });
});

describe('resonance hint bar layout', () => {
  it('sits between the title and the status line, clear of confirm', () => {
    const select = layout.heroSelect;
    const barY = select.resonance[1];
    const barH = select.resonanceSize[1];
    const barTop = barY + barH / 2;
    const barBottom = barY - barH / 2;
    const titleBottom = select.title[1] - 19;
    const statusTop = select.status[1] + 15;
    const confirmTop = select.confirm[1] + 44;
    expect(select.resonanceColor).toBe('#E7D3B0');
    expect(select.resonanceSize[0]).toBeGreaterThanOrEqual(600);
    expect(barTop).toBeLessThan(titleBottom);
    expect(barBottom).toBeGreaterThan(statusTop);
    expect(barBottom).toBeGreaterThan(confirmTop);
    expect(barBottom).toBeGreaterThan(select.cards[0][1] + 140);
  });

  it('bakes the weak hint bar above confirm with the solo placeholder', () => {
    const scene = JSON.parse(fs.readFileSync(path.join(root, 'assets/bundles/hero/HeroSelectView.prefab'), 'utf8')) as {
      __type__?: string;
      _name?: string;
      _parent?: { __id__: number };
      node?: { __id__: number };
      _lpos?: { y: number };
      _string?: string;
      _color?: { r: number; g: number; b: number };
      _contentSize?: { width: number; height: number };
    }[];
    const byName = (name: string) => scene.find((obj) => obj._name === name);
    const bar = byName('ResonanceHint');
    const confirm = byName('Btn_Confirm');
    const hint = byName('HintLabel');
    expect(bar).toBeTruthy();
    const barId = scene.indexOf(bar!);
    const hintId = scene.indexOf(hint!);
    expect(hint?._parent?.__id__).toBe(barId);
    const label = scene.find((obj) => obj.__type__ === 'cc.Label' && obj.node?.__id__ === hintId);
    expect(label?._string).toBe(resonanceHintText(null, [jinrui], 1));
    expect(bar?._lpos?.y).toBe(layout.heroSelect.resonance[1]);
    expect((bar?._lpos?.y ?? 0) - layout.heroSelect.resonanceSize[1] / 2).toBeGreaterThan((confirm?._lpos?.y ?? 0) + 44);
    const sprite = scene.find((obj) => obj.__type__ === 'cc.Sprite' && obj.node?.__id__ === barId);
    const ui = scene.find((obj) => obj.__type__ === 'cc.UITransform' && obj.node?.__id__ === barId);
    expect(sprite?._color).toMatchObject({ r: 231, g: 211, b: 176 });
    expect(ui?._contentSize).toMatchObject({
      width: layout.heroSelect.resonanceSize[0],
      height: layout.heroSelect.resonanceSize[1],
    });
  });
});
