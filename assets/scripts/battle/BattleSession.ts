import type { LevelConfig, ResonanceElement } from '../domain/LevelTypes';
import { resonanceToTile } from '../domain/LevelTypes';
import { battleObjectiveText } from '../lobby/campaignLevels';
import type { SkillAction } from './battleSkill';
import { rageMaxForHero, skillButtonText, type HeroBattleSpec } from './battleSkill';
import { BoardModel } from './board/BoardModel';
import { TileElement, type BoardCell, type CascadeStep, type GridPos, type ObstacleKind } from './board/BoardTypes';
import { countObstacleUnits, placeObstacles } from './board/placeObstacles';
import { floatScoresForSteps } from './matchFeel';

const ELEMENT_NAME: Record<TileElement, ResonanceElement> = {
  [TileElement.Fire]: 'fire',
  [TileElement.Wind]: 'wind',
  [TileElement.Dark]: 'dark',
  [TileElement.Ice]: 'ice',
  [TileElement.Light]: 'light',
};

export type BattleStatus = 'playing' | 'win' | 'lose';

export interface BattleHeroView {
  heroId: string;
  name: string;
  element: ResonanceElement;
  rage: number;
  rageMax: number;
  active: boolean;
}

export interface SkillCastFx {
  heroId: string;
  impacts: GridPos[];
  breaks?: Array<{ row: number; col: number; kind: ObstacleKind }>;
}

export interface BattleViewState {
  status: BattleStatus;
  movesLeft: number;
  collectedFire: number;
  bossHp: number | null;
  bossPercent: boolean;
  skillReleased: boolean;
  skillReady: boolean;
  skillText: string;
  heroes: BattleHeroView[];
  board: BoardCell[][];
  objective: { kind: 'flame' | 'ice' | 'clear' | 'boss'; current: number; target: number };
  skillHeroId: string;
  rageRatio: number;
  objectiveText: string;
  moveText: string;
  bossText: string;
}

export interface BattleSessionOptions {
  random?: () => number;
  seedBoard?: BoardCell[][];
  heroElements?: ResonanceElement[];
  skill?: SkillAction;
  heroes?: HeroBattleSpec[];
  startingRage?: number;
}

interface HeroSlot {
  heroId: string;
  name: string;
  element: ResonanceElement;
  skillName: string;
  skill: SkillAction;
  rage: number;
  rageMax: number;
}

/** 三消一颗推荐色宝石造成的 Boss 伤害。按步数摊到每步约 3 颗，保证步数内有一条打完的路径。 */
export function bossDamagePerGem(maxHp: number, moveLimit: number): number {
  const moves = Math.max(1, moveLimit);
  return Math.max(1, Math.ceil(maxHp / (moves * 3)));
}

/**
 * 一局对局：成功交换扣 1 步，目标达成即胜，步数耗尽未达成即败。
 * 怒气按英雄分开。共鸣色 +1，其他色 +0.25。满槽才能放手动技能。
 */
export class BattleSession {
  private readonly level: LevelConfig;
  private readonly model: BoardModel;
  private readonly heroes: HeroSlot[];
  private readonly perGem: number;
  private readonly bossMax: number;
  private readonly bossPercent: boolean;
  private status: BattleStatus = 'playing';
  private movesLeft: number;
  private movesUsed = 0;
  private bossHp: number | null;
  private activeIndex = 0;
  private skillReleased = false;
  private readonly collected: Partial<Record<ResonanceElement, number>> = {};
  private readonly obstacleUnitsStart: number;
  private obstaclesCleared = 0;

  constructor(level: LevelConfig, options: BattleSessionOptions = {}) {
    this.level = level;
    const random = options.random ?? Math.random;
    const rows = options.seedBoard?.length ?? level.board.rows;
    const cols = options.seedBoard?.[0]?.length ?? level.board.cols;
    this.model = new BoardModel({
      rows,
      cols,
      random,
      seedBoard: options.seedBoard,
      breakPortals: level.objectives.some((objective) => objective.type === 'clearObstacle'),
    });
    if (!options.seedBoard) {
      this.model.setBoard(placeObstacles(this.model.getBoard(), level, random));
    }
    this.model.reshuffleUntilPlayable();
    this.obstacleUnitsStart = countObstacleUnits(this.model.getBoard());
    this.heroes = buildHeroSlots(level, options);
    this.movesLeft = level.moveLimit;
    const boss = level.objectives.find((objective) => objective.type === 'defeatBoss');
    if (!boss) {
      this.bossHp = null;
      this.bossMax = 0;
      this.bossPercent = false;
      this.perGem = 0;
      return;
    }
    if (typeof boss.bossHp === 'number') {
      this.bossHp = boss.bossHp;
      this.bossMax = boss.bossHp;
      this.bossPercent = false;
    } else {
      const percent = boss.bossHpPercentStart ?? 100;
      this.bossHp = percent;
      this.bossMax = percent;
      this.bossPercent = true;
    }
    this.perGem = bossDamagePerGem(this.bossMax, level.moveLimit);
  }

  getState(): BattleViewState {
    return this.view();
  }

  /** 一对可提示的交换；无则 null。不改局内状态。 */
  findHintSwap(): { a: GridPos; b: GridPos } | null {
    if (this.status !== 'playing') {
      return null;
    }
    return this.model.findHintSwap();
  }

  setActiveHero(heroId: string): BattleViewState {
    const index = this.heroes.findIndex((hero) => hero.heroId === heroId);
    if (index >= 0) {
      this.activeIndex = index;
    }
    return this.view();
  }

  /** ok=false 表示未换成功（未扣步），视图未变。 */
  swap(a: GridPos, b: GridPos): BattleViewState & {
    ok: boolean;
    steps?: CascadeStep[];
    boardAfterSwap?: BoardCell[][];
    floatScores?: number[];
    skillCast?: SkillCastFx;
    breaks?: Array<{ row: number; col: number; kind: ObstacleKind }>;
  } {
    if (this.status !== 'playing') {
      return { ...this.view(), ok: false };
    }
    const result = this.model.trySwap(a, b);
    if (!result.ok) {
      return { ...this.view(), ok: false };
    }
    this.movesLeft -= 1;
    this.movesUsed += 1;
    const steps = result.steps ?? [];
    const floatScores = floatScoresForSteps(steps, {
      recommended: this.level.recommendedResonance,
      perGem: this.perGem,
      bossHp: this.bossHp,
    });
    this.applyRemoved(result.removed ?? []);
    const breaks = this.model.takeLastBreaks();
    this.model.reshuffleUntilPlayable();
    const skillCast = this.maybeForceSkill();
    this.evaluate();
    return {
      ...this.view(),
      ok: true,
      steps,
      boardAfterSwap: result.boardAfterSwap,
      floatScores,
      skillCast,
      breaks,
    };
  }

  releaseSkill(): BattleViewState & { skillCast?: SkillCastFx } {
    if (this.status !== 'playing') {
      return this.view();
    }
    const hero = this.heroes[this.activeIndex];
    if (!hero || hero.rage < hero.rageMax) {
      return this.view();
    }
    hero.rage -= hero.rageMax;
    const skillCast = this.castSkill(hero.skill);
    this.model.reshuffleUntilPlayable();
    this.evaluate();
    return { ...this.view(), skillCast };
  }

  private maybeForceSkill(): SkillCastFx | undefined {
    const at = this.level.teaching?.forceSkillOnMove ?? 0;
    if (at > 0 && this.movesUsed >= at && !this.skillReleased) {
      const hero = this.heroes[this.activeIndex];
      if (hero) {
        return this.castSkill(hero.skill);
      }
    }
    return undefined;
  }

  private castSkill(skill: SkillAction): SkillCastFx {
    this.skillReleased = true;
    const heroId = this.heroes[this.activeIndex]?.heroId ?? '';
    let impacts: GridPos[] = [];
    if (skill.type === 'clearElement') {
      this.applyRemoved(this.model.clearElement(resonanceToTile(skill.element), skill.count));
      impacts = this.model.takeLastImpacts();
    } else if (skill.type === 'directDamage' && this.bossHp !== null) {
      const dealt = Math.max(1, Math.floor((this.bossMax * skill.percentHp) / 100));
      this.bossHp = Math.max(0, this.bossHp - dealt);
    } else if (skill.type === 'breakObstacle') {
      this.applyRemoved(this.model.chipObstacles(skill.obstacle));
      impacts = this.model.takeLastImpacts();
    }
    return { heroId, impacts, breaks: this.model.takeLastBreaks() };
  }

  private applyRemoved(elements: TileElement[]): void {
    elements.forEach((element) => {
      const name = ELEMENT_NAME[element];
      this.collected[name] = (this.collected[name] ?? 0) + 1;
      this.heroes.forEach((hero) => {
        hero.rage += hero.element === name ? 1 : 0.25;
      });
      if (this.bossHp !== null && name === this.level.recommendedResonance) {
        this.bossHp = Math.max(0, this.bossHp - this.perGem);
      }
    });
  }

  private refreshObstaclesCleared(): void {
    this.obstaclesCleared = Math.max(0, this.obstacleUnitsStart - countObstacleUnits(this.model.getBoard()));
  }

  private evaluate(): void {
    this.refreshObstaclesCleared();
    if (this.objectivesMet()) {
      this.status = 'win';
      return;
    }
    if (this.movesLeft <= 0) {
      this.status = 'lose';
    }
  }

  private objectivesMet(): boolean {
    return this.level.objectives.every((objective) => {
      if (objective.type === 'collectElement') {
        const element = objective.element ?? 'fire';
        return (this.collected[element] ?? 0) >= (objective.count ?? 0);
      }
      if (objective.type === 'defeatBoss') {
        return this.bossHp !== null && this.bossHp <= 0;
      }
      if (objective.type === 'tutorialRage') {
        const force = this.level.teaching?.forceSkillOnMove ?? 0;
        return force > 0 ? this.skillReleased : this.heroes.some((hero) => hero.rage > 0);
      }
      if (objective.type === 'clearObstacle') {
        return this.obstaclesCleared >= (objective.count ?? 0);
      }
      return true;
    });
  }

  private view(): BattleViewState {
    const active = this.heroes[this.activeIndex] ?? this.heroes[0];
    const skillReady = !!active && active.rage >= active.rageMax;
    const goal = this.level.objectives[0];
    const objective: BattleViewState['objective'] = goal?.type === 'defeatBoss'
      ? { kind: 'boss', current: this.bossHp ?? 0, target: this.bossMax }
      : goal?.type === 'clearObstacle'
        ? { kind: 'clear', current: this.obstaclesCleared, target: goal.count ?? 0 }
        : { kind: goal?.element === 'ice' ? 'ice' : 'flame',
          current: this.collected[goal?.element ?? 'fire'] ?? 0, target: goal?.count ?? 0 };
    return {
      objective,
      skillHeroId: active?.heroId ?? '',
      rageRatio: active ? Math.max(0, Math.min(1, active.rage / Math.max(1, active.rageMax))) : 0,
      status: this.status,
      movesLeft: this.movesLeft,
      collectedFire: this.collected.fire ?? 0,
      bossHp: this.bossHp,
      bossPercent: this.bossPercent,
      skillReleased: this.skillReleased,
      skillReady,
      skillText: active ? skillButtonText(active.name, active.skillName) : '技能',
      heroes: this.heroes.map((hero, index) => ({
        heroId: hero.heroId,
        name: hero.name,
        element: hero.element,
        rage: hero.rage,
        rageMax: hero.rageMax,
        active: index === this.activeIndex,
      })),
      board: this.model.getBoard(),
      objectiveText: battleObjectiveText(this.level, {
        collected: { ...this.collected, obstacle: this.obstaclesCleared },
        bossHp: this.bossHp,
        bossMax: this.bossMax,
      }),
      moveText: `步数 ${this.movesLeft}`,
      bossText: '',
    };
  }
}

function buildHeroSlots(level: LevelConfig, options: BattleSessionOptions): HeroSlot[] {
  const rage = options.startingRage ?? 0;
  if (options.heroes && options.heroes.length > 0) {
    return options.heroes.map((hero) => ({
      heroId: hero.heroId,
      name: hero.name,
      element: hero.element,
      skillName: hero.skillName,
      skill: hero.skill,
      rage,
      rageMax: rageMaxForHero(hero.heroId, hero.rarity),
    }));
  }
  const elements =
    options.heroElements && options.heroElements.length > 0 ? options.heroElements : [level.recommendedResonance];
  const skill = options.skill ?? { type: 'none' };
  return elements.map((element, index) => ({
    heroId: `hero_${index}`,
    name: '英雄',
    element,
    skillName: '技能',
    skill,
    rage,
    rageMax: 8,
  }));
}
