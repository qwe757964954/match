import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { campaignChapterId, campaignChapterName } from './campaignLevels';

/** 初章冒险底图；霜原章切到 bg_adventure_frost.jpg，并使用对应地图的节点槽位。 */
export const ADVENTURE_CHAPTER_BG_CH1 = 'bg_adventure_ch1.jpg';
export const ADVENTURE_CHAPTER_BG_FROST = 'bg_adventure_frost.jpg';
export const CHAPTER_TITLE_PLATE = 'ui_chapter_title_plate.png';
export const FROST_TITLE_PLATE_SIZE = [424, 95] as const;
export const FROST_ENTER_FX = 'textures/fx/fx_chapter_enter_frost';
export const CHAPTER_TITLE_PLATE_SIZE = [320, 84] as const;
export const FROST_ENTER_FX_SIZE = [720, 360] as const;
export const FROST_ENTER_DURATION = 0.8;
export const FROST_ENTER_CROSSFADE = 0.4;
export const CHAPTER_TITLE_FILL = '#F4FBFF';
export const CHAPTER_TITLE_OUTLINE = '#653A16';
export const CHAPTER_TITLE_OUTLINE_WIDTH = 3;

export function isFrostChapter(mainlineStage = 1): boolean {
  return campaignChapterId(mainlineStage) === 2;
}

export function adventureChapterBg(mainlineStage = 1): string {
  return isFrostChapter(mainlineStage) ? ADVENTURE_CHAPTER_BG_FROST : ADVENTURE_CHAPTER_BG_CH1;
}

/** 通关第 10 关后第一次看见霜原地图时播进章短切；之后进出不重播。 */
export function shouldPlayFrostEnter(
  progress: Pick<PlayerProgressSnapshot, 'mainlineStage'> & { frostEnterSeen?: boolean },
): boolean {
  return isFrostChapter(progress.mainlineStage) && !progress.frostEnterSeen;
}

export function markFrostEnterSeen(progress: PlayerProgressSnapshot): PlayerProgressSnapshot {
  if (progress.frostEnterSeen) {
    return progress;
  }
  return { ...progress, frostEnterSeen: true };
}

export function chapterTitleView(mainlineStage = 1): {
  caption: string;
  plate: boolean;
  fill: string;
  outline: string;
  outlineWidth: number;
} {
  const frost = isFrostChapter(mainlineStage);
  return {
    caption: campaignChapterName(mainlineStage),
    plate: frost,
    fill: frost ? CHAPTER_TITLE_FILL : '',
    outline: frost ? CHAPTER_TITLE_OUTLINE : '',
    outlineWidth: frost ? CHAPTER_TITLE_OUTLINE_WIDTH : 0,
  };
}
