import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import { allMountedP0Files, P0_FROST_TITLE_PLATE } from '../../assets/scripts/ui/p0UiMap';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';
import layout from '../../assets/scripts/ui/p0Layout.json';
import {
  ADVENTURE_CHAPTER_BG_CH1,
  ADVENTURE_CHAPTER_BG_FROST,
  CHAPTER_TITLE_FILL,
  CHAPTER_TITLE_OUTLINE,
  CHAPTER_TITLE_OUTLINE_WIDTH,
  CHAPTER_TITLE_PLATE,
  CHAPTER_TITLE_PLATE_SIZE,
  FROST_ENTER_CROSSFADE,
  FROST_ENTER_DURATION,
  FROST_ENTER_FX_SIZE,
  adventureChapterBg,
  chapterTitleView,
  markFrostEnterSeen,
  shouldPlayFrostEnter,
} from '../../assets/scripts/lobby/frostMap';

const root = path.join(__dirname, '../..');

function sha256(rel: string): string {
  return createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex');
}

describe('frost map hanging', () => {
  it('swaps the adventure pad art and caption by chapter, reusing the ten slots', () => {
    expect(adventureChapterBg(1)).toBe(ADVENTURE_CHAPTER_BG_CH1);
    expect(adventureChapterBg(10)).toBe(ADVENTURE_CHAPTER_BG_CH1);
    expect(adventureChapterBg(11)).toBe(ADVENTURE_CHAPTER_BG_FROST);
    expect(adventureChapterBg(20)).toBe(ADVENTURE_CHAPTER_BG_FROST);
    const ch1 = chapterTitleView(1);
    expect(ch1.caption).toBe('营地初章');
    expect(ch1.plate).toBe(false);
    expect(ch1.outlineWidth).toBe(0);
    const frost = chapterTitleView(11);
    expect(frost.caption).toBe('霜原');
    expect(frost.plate).toBe(true);
    expect(frost.fill).toBe(CHAPTER_TITLE_FILL);
    expect(frost.outline).toBe(CHAPTER_TITLE_OUTLINE);
    expect(frost.outlineWidth).toBe(CHAPTER_TITLE_OUTLINE_WIDTH);
    expect(CHAPTER_TITLE_PLATE_SIZE).toEqual([320, 84]);
  });

  it('plays the enter cut only the first time the frost map is shown', () => {
    const fresh = createDefaultProgress();
    expect(fresh.frostEnterSeen).toBe(false);
    expect(shouldPlayFrostEnter({ ...fresh, mainlineStage: 10 })).toBe(false);
    expect(shouldPlayFrostEnter({ ...fresh, mainlineStage: 11 })).toBe(true);
    const seen = markFrostEnterSeen({ ...fresh, mainlineStage: 11 });
    expect(seen.frostEnterSeen).toBe(true);
    expect(shouldPlayFrostEnter(seen)).toBe(false);
    expect(markFrostEnterSeen(seen)).toBe(seen);
    expect(FROST_ENTER_DURATION).toBe(0.8);
    expect(FROST_ENTER_CROSSFADE).toBe(0.4);
    expect(FROST_ENTER_FX_SIZE).toEqual([720, 360]);
  });

  it('places all ten frost levels along the trail above the tab strip', () => {
    const points = layout.frostLevelNodes;
    expect(points).toHaveLength(10);
    for (const [index, [x, y]] of points.entries()) {
      expect(Math.abs(x) + 33).toBeLessThan(360);
      expect(y - 28).toBeGreaterThan(-500);
      if (index > 0) expect(y).toBeGreaterThan(points[index - 1][1]);
    }
  });

  it('mounts the delivered frost bg, snow title plate, and enter-band art', () => {
    const bg = 'assets/resources/textures/ui/bg_adventure_frost.jpg';
    const plate = 'assets/resources/textures/ui/ui_chapter_title_plate.png';
    const fx = 'assets/resources/textures/fx/fx_chapter_enter_frost.png';
    expect(sha256(fx)).toBe('eb9270d7aa56d5190dcae4006d6950b096e62e447dd0c263d6dd7800516c03dc');
    expect(spriteIndex['bg_adventure_frost.jpg']).toMatchObject({ width: 720, height: 1280, bytes: fs.statSync(path.join(root, bg)).size });
    expect(spriteIndex[CHAPTER_TITLE_PLATE]).toMatchObject({ width: 320, height: 84, bytes: fs.statSync(path.join(root, plate)).size });
    expect(allMountedP0Files()).toContain(CHAPTER_TITLE_PLATE);
    expect(allMountedP0Files()).toContain(P0_FROST_TITLE_PLATE);
    const lobby = fs.readFileSync(path.join(root, 'assets/bundles/lobby/LobbyView.prefab'), 'utf8');
    expect(lobby).toContain(spriteIndex[P0_FROST_TITLE_PLATE].spriteFrame);
    expect(allMountedP0Files()).not.toContain(ADVENTURE_CHAPTER_BG_FROST);
    const chapterMeta = JSON.parse(fs.readFileSync(path.join(root, `${bg}.meta`), 'utf8'));
    expect(chapterMeta.uuid).toBe(spriteIndex['bg_adventure_frost.jpg'].uuid);
    const plateMeta = JSON.parse(fs.readFileSync(path.join(root, `${plate}.meta`), 'utf8'));
    expect(plateMeta.uuid).toBe(spriteIndex[CHAPTER_TITLE_PLATE].uuid);
    const frostFrame = spriteIndex['bg_adventure_frost.jpg'].spriteFrame;
    const plateFrame = spriteIndex[CHAPTER_TITLE_PLATE].spriteFrame;
    for (const rel of [
      'assets/bundles/lobby/LobbyView.prefab',
      'assets/bundles/hero/HeroSelectView.prefab',
      'assets/bundles/battle/BattleView.prefab',
    ]) {
      const text = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(text).toContain(frostFrame);
      expect(text).toContain(plateFrame);
    }
  });
});
