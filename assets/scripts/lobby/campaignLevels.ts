import levelIndex from '../../configs/levels/index.json';
import main01 from '../../configs/levels/main_01.json';
import main02 from '../../configs/levels/main_02.json';
import main03 from '../../configs/levels/main_03.json';
import main04 from '../../configs/levels/main_04.json';
import main05 from '../../configs/levels/main_05.json';
import main06 from '../../configs/levels/main_06.json';
import main07 from '../../configs/levels/main_07.json';
import main08 from '../../configs/levels/main_08.json';
import main09 from '../../configs/levels/main_09.json';
import main10 from '../../configs/levels/main_10.json';
import type { LevelConfig } from '../domain/LevelTypes';

export interface CampaignLevel extends LevelConfig {
  kind: 'normal' | 'boss';
}

const FILES: LevelConfig[] = [
  main01 as LevelConfig,
  main02 as LevelConfig,
  main03 as LevelConfig,
  main04 as LevelConfig,
  main05 as LevelConfig,
  main06 as LevelConfig,
  main07 as LevelConfig,
  main08 as LevelConfig,
  main09 as LevelConfig,
  main10 as LevelConfig,
];

const KIND = new Map(levelIndex.levels.map((entry) => [entry.id, entry.kind]));

export function campaignChapterName(): string {
  return levelIndex.chapterName;
}

export function listCampaignLevels(): CampaignLevel[] {
  return FILES.map((level) => ({
    ...level,
    kind: KIND.get(level.id) === 'boss' ? 'boss' : 'normal',
  }));
}

export function getCampaignLevel(id: string | null | undefined): CampaignLevel | null {
  if (!id) {
    return null;
  }
  return listCampaignLevels().find((level) => level.id === id) ?? null;
}

export function nextCampaignLevel(id: string | null | undefined): CampaignLevel | null {
  const levels = listCampaignLevels();
  const index = levels.findIndex((level) => level.id === id);
  if (index < 0 || index + 1 >= levels.length) {
    return null;
  }
  return levels[index + 1] ?? null;
}

export function levelCollectsFlame(level: LevelConfig | null): boolean {
  if (!level) {
    return false;
  }
  return level.objectives.some((objective) => objective.type === 'collectElement' && objective.element === 'fire');
}

const ELEMENT_LABEL: Record<string, string> = {
  fire: '火',
  ice: '冰',
  wind: '风',
  light: '光',
  dark: '暗',
};

const BIAS_LABEL: Record<string, string> = {
  ice: '冰',
  fire: '火',
  wind: '风',
};

export function heroSelectHint(level: LevelConfig | null): string {
  if (!level) {
    return '选择出战英雄';
  }
  const parts: string[] = [];
  if (level.obstacleBias && level.obstacleBias !== 'none') {
    const bias = BIAS_LABEL[level.obstacleBias];
    if (bias) {
      parts.push(`本关障碍偏${bias}`);
    }
  }
  const resonance = ELEMENT_LABEL[level.recommendedResonance];
  if (resonance) {
    parts.push(`推荐${resonance}系共鸣`);
  }
  return parts.join(' · ') || '选择出战英雄';
}

export function objectiveCaption(level: LevelConfig | null): string {
  if (!level) {
    return '请从冒险选择关卡';
  }
  const lines = level.objectives.map((objective) => objective.description).filter((line): line is string => !!line);
  return lines.join('\n') || level.name;
}

export function bossHpCaption(level: LevelConfig | null): string {
  const boss = level?.objectives.find((objective) => objective.type === 'defeatBoss');
  if (!boss) {
    return '';
  }
  if (typeof boss.bossHp === 'number') {
    return `HP ${boss.bossHp}`;
  }
  if (typeof boss.bossHpPercentStart === 'number') {
    return `HP ${boss.bossHpPercentStart}%`;
  }
  return '';
}
