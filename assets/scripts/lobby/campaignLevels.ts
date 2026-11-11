import levelIndex from '../../resources/configs/levels/index.json';
import main01 from '../../resources/configs/levels/main_01.json';
import main02 from '../../resources/configs/levels/main_02.json';
import main03 from '../../resources/configs/levels/main_03.json';
import main04 from '../../resources/configs/levels/main_04.json';
import main05 from '../../resources/configs/levels/main_05.json';
import main06 from '../../resources/configs/levels/main_06.json';
import main07 from '../../resources/configs/levels/main_07.json';
import main08 from '../../resources/configs/levels/main_08.json';
import main09 from '../../resources/configs/levels/main_09.json';
import main10 from '../../resources/configs/levels/main_10.json';
import main11 from '../../resources/configs/levels/main_11.json';
import main12 from '../../resources/configs/levels/main_12.json';
import main13 from '../../resources/configs/levels/main_13.json';
import main14 from '../../resources/configs/levels/main_14.json';
import main15 from '../../resources/configs/levels/main_15.json';
import main16 from '../../resources/configs/levels/main_16.json';
import main17 from '../../resources/configs/levels/main_17.json';
import main18 from '../../resources/configs/levels/main_18.json';
import main19 from '../../resources/configs/levels/main_19.json';
import main20 from '../../resources/configs/levels/main_20.json';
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
  main11 as LevelConfig,
  main12 as LevelConfig,
  main13 as LevelConfig,
  main14 as LevelConfig,
  main15 as LevelConfig,
  main16 as LevelConfig,
  main17 as LevelConfig,
  main18 as LevelConfig,
  main19 as LevelConfig,
  main20 as LevelConfig,
];

const KIND = new Map(levelIndex.levels.map((entry) => [entry.id, entry.kind]));

export function campaignChapterId(mainlineStage: number): 1 | 2 {
  return mainlineStage >= 11 ? 2 : 1;
}

export function campaignChapterName(mainlineStage = 1): string {
  const chapters = (levelIndex as { chapters?: { id: number; name: string }[] }).chapters;
  const id = campaignChapterId(mainlineStage);
  const named = chapters?.find((chapter) => chapter.id === id)?.name;
  if (named) {
    return named;
  }
  return id === 2 ? '霜原' : levelIndex.chapterName;
}

export function listCampaignChapterLevels(mainlineStage: number): CampaignLevel[] {
  const chapter = campaignChapterId(mainlineStage);
  return listCampaignLevels().filter((level) => {
    const index = level.mainlineIndex;
    return chapter === 2 ? index >= 11 && index <= 20 : index >= 1 && index <= 10;
  });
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

const ELEMENT_WORD: Record<string, string> = {
  fire: '火',
  ice: '冰',
  wind: '风',
  light: '光',
  dark: '暗',
};

const RESONANCE_COLOR: Record<string, string> = {
  fire: '红',
  ice: '蓝',
  wind: '绿',
  light: '黄',
  dark: '紫',
};

const COLLECT_NOUN: Record<string, string> = {
  fire: '火焰',
  ice: '冰',
  wind: '风',
  light: '光',
  dark: '暗',
};

export interface ResonanceHintHero {
  name: string;
  element: string;
}

export interface BattleObjectiveSnapshot {
  collected: Partial<Record<string, number>>;
  bossHp: number | null;
  bossMax: number;
}

export function heroResonanceShort(hero: ResonanceHintHero): string {
  const word = ELEMENT_WORD[hero.element] ?? hero.element;
  const color = RESONANCE_COLOR[hero.element] ?? word;
  return `${hero.name} · ${word} · 共鸣${color}`;
}

function heroResonanceLine(hero: ResonanceHintHero): string {
  const color = RESONANCE_COLOR[hero.element] ?? ELEMENT_WORD[hero.element] ?? hero.element;
  return `${heroResonanceShort(hero)} · 消${color}加速攒怒`;
}

/**
 * 选将共鸣条。双人未开放时固定附「暂未开放双人共鸣」。
 * 双人已选出两名时提示点头像切换技能，不再写未开放。
 */
export function resonanceHintText(
  level: LevelConfig | null,
  selected: readonly ResonanceHintHero[],
  maxSlots: number,
): string {
  const dualOpen = maxSlots >= 2;
  if (dualOpen && selected.length >= 2) {
    const pair = selected
      .slice(0, 2)
      .map((hero) => {
        const word = ELEMENT_WORD[hero.element] ?? hero.element;
        const color = RESONANCE_COLOR[hero.element] ?? word;
        return `${hero.name} · ${word} · 共鸣${color}`;
      })
      .join('  ');
    const tip = level?.teaching?.teachAvatarSwitch ? '本关点头像切换技能' : '点头像切换技能';
    return `${pair}\n${tip}`;
  }
  const line = selected[0] ? heroResonanceLine(selected[0]) : '选择出战英雄';
  if (!dualOpen) {
    return `${line}\n暂未开放双人共鸣`;
  }
  return line;
}

export function heroSelectHint(level: LevelConfig | null): string {
  return resonanceHintText(level, [], 1);
}

export function battleTitle(level: LevelConfig | null): string {
  if (!level) {
    return '主线';
  }
  return `主线 · 第 ${level.mainlineIndex} 关`;
}

export function bossObjectiveTitle(level: LevelConfig | null): string {
  const boss = level?.objectives.find((objective) => objective.type === 'defeatBoss');
  if (!boss) {
    return '';
  }
  if (boss.label && boss.label.trim()) {
    return boss.label.trim();
  }
  const raw = boss.description ?? '';
  const cut = raw.split(/[（(；;]/)[0]?.trim() ?? '';
  if (cut.startsWith('击败')) {
    return cut;
  }
  return '击败目标';
}

/** 主目标（击败… + HP）在上，收集进度在下。没有目标时不单写 HP。 */
export function battleObjectiveText(level: LevelConfig | null, snap: BattleObjectiveSnapshot): string {
  if (!level) {
    return '请从冒险选择关卡';
  }
  const lines: string[] = [];
  const bossTitle = bossObjectiveTitle(level);
  if (bossTitle) {
    lines.push(bossTitle);
    if (snap.bossHp !== null && snap.bossMax > 0) {
      lines.push(`HP ${Math.max(0, Math.round(snap.bossHp))}/${Math.max(1, Math.round(snap.bossMax))}`);
    }
  }
  level.objectives.forEach((objective) => {
    if (objective.type !== 'collectElement') {
      return;
    }
    const element = objective.element ?? 'fire';
    const current = snap.collected[element] ?? 0;
    const noun =
      element === 'ice' && (level.mainlineIndex ?? 0) >= 11
        ? '冰晶'
        : (COLLECT_NOUN[element] ?? element);
    lines.push(`收集${noun} ${current}/${objective.count ?? 0}`);
  });
  level.objectives.forEach((objective) => {
    if (objective.type !== 'clearObstacle') {
      return;
    }
    const current = snap.collected['obstacle'] ?? 0;
    lines.push(`清除障碍 ${current}/${objective.count ?? 0}`);
  });
  if (lines.length > 0) {
    return lines.join('\n');
  }
  const note = level.objectives.map((objective) => objective.description).find((line) => !!line);
  return note || level.name;
}

export function initialObjectiveSnapshot(level: LevelConfig | null): BattleObjectiveSnapshot {
  const boss = level?.objectives.find((objective) => objective.type === 'defeatBoss');
  if (!boss) {
    return { collected: {}, bossHp: null, bossMax: 0 };
  }
  if (typeof boss.bossHp === 'number') {
    return { collected: {}, bossHp: boss.bossHp, bossMax: boss.bossHp };
  }
  const percent = boss.bossHpPercentStart ?? 100;
  return { collected: {}, bossHp: percent, bossMax: percent };
}

export function objectiveCaption(level: LevelConfig | null): string {
  return battleObjectiveText(level, initialObjectiveSnapshot(level));
}

/** 关卡浮层胜利目标：只要短标签，不要进度条或设计备注。 */
export function briefingObjectiveText(level: LevelConfig | null): string {
  if (!level) {
    return '';
  }
  const lines: string[] = [];
  const boss = bossObjectiveTitle(level);
  if (boss) {
    lines.push(boss);
  }
  level.objectives.forEach((objective) => {
    if (objective.type !== 'collectElement') {
      return;
    }
    const raw = (objective.label && objective.label.trim()) || objective.description || '';
    const cut = raw.split(/[（(；;]/)[0]?.trim() ?? '';
    if (cut) {
      if (objective.count && !/[×xX]\s*\d+/.test(cut)) {
        lines.push(`${cut} ×${objective.count}`);
      } else {
        lines.push(cut);
      }
    } else {
      const noun = COLLECT_NOUN[objective.element ?? 'fire'] ?? '元素';
      lines.push(`收集${noun} ×${objective.count ?? 0}`);
    }
  });
  level.objectives.forEach((objective) => {
    if (objective.type !== 'clearObstacle') {
      return;
    }
    const raw = (objective.label && objective.label.trim()) || '清除障碍';
    const count = objective.count ?? 0;
    if (count && !/[×xX]\s*\d+/.test(raw)) {
      lines.push(`${raw} ×${count}`);
    } else {
      lines.push(raw);
    }
  });
  return lines.join('\n') || level.name;
}

export function levelDeployCount(level: LevelConfig | null): number {
  if (!level) {
    return 1;
  }
  if (level.maxDeploy && level.maxDeploy > 0) {
    return level.maxDeploy;
  }
  return 1;
}

/** 直接进 Battle 场景时，用关卡表上的默认出战，而不是空编队。 */
export function deployParty(level: LevelConfig, selectedIds: readonly string[]): string[] {
  const cap = level.maxDeploy && level.maxDeploy > 0 ? level.maxDeploy : 2;
  const picked = selectedIds.filter((id) => id.length > 0).slice(0, cap);
  if (picked.length > 0) {
    return picked;
  }
  if (level.deployHeroIds && level.deployHeroIds.length > 0) {
    return level.deployHeroIds.slice(0, cap);
  }
  if (level.teaching?.soloHeroId) {
    return [level.teaching.soloHeroId];
  }
  if (level.defaultHeroId) {
    return [level.defaultHeroId];
  }
  return ['jinrui'];
}
