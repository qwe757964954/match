import type { LevelConfig, ResonanceElement } from '../domain/LevelTypes';
import { resonanceToTile } from '../domain/LevelTypes';
import type { SkillAction } from './battleSkill';
import { BoardModel } from './board/BoardModel';
import { TileElement, type BoardCell, type GridPos } from './board/BoardTypes';
import { placeObstacles } from './board/placeObstacles';

const ELEMENT_NAME: Record<TileElement, ResonanceElement> = {
  [TileElement.Fire]: 'fire',
  [TileElement.Wind]: 'wind',
  [TileElement.Dark]: 'dark',
  [TileElement.Ice]: 'ice',
  [TileElement.Light]: 'light',
};

const ELEMENT_LABEL: Record<ResonanceElement, string> = {
  fire: '火焰',
  ice: '冰',
  wind: '风',
  light: '光',
  dark: '暗',
};

export type BattleStatus = 'playing' | 'win' | 'lose';

export interface BattleViewState {
  status: BattleStatus;
  movesLeft: number;
  collectedFire: number;
  bossHp: number | null;
  bossPercent: boolean;
  skillReleased: boolean;
  board: BoardCell[][];
  objectiveText: string;
  moveText: string;
  bossText: string;
}

export interface BattleSessionOptions {
  random?: () => number;
  seedBoard?: BoardCell[][];
  heroElements?: ResonanceElement[];
  skill?: SkillAction;
}

/** 三消一颗推荐色宝石造成的 Boss 伤害。按步数摊到每步约 3 颗，保证步数内有一条打完的路径。 */
export function bossDamagePerGem(maxHp: number, moveLimit: number): number {
  const moves = Math.max(1, moveLimit);
  return Math.max(1, Math.ceil(maxHp / (moves * 3)));
}

/**
 * 一局对局：成功交换扣 1 步，目标达成即胜，步数耗尽未达成即败。
 * 最后一步刚好打完目标时记胜。
 */
export class BattleSession {
  private readonly level: LevelConfig;
  private readonly model: BoardModel;
  private readonly heroElements: ResonanceElement[];
  private readonly skill: SkillAction;
  private readonly perGem: number;
  private readonly bossMax: number;
  private readonly bossPercent: boolean;
  private status: BattleStatus = 'playing';
  private movesLeft: number;
  private movesUsed = 0;
  private bossHp: number | null;
  private rage = 0;
  private skillReleased = false;
  private readonly collected: Partial<Record<ResonanceElement, number>> = {};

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
    });
    if (!options.seedBoard) {
      this.model.setBoard(placeObstacles(this.model.getBoard(), level, random));
    }
    this.heroElements =
      options.heroElements && options.heroElements.length > 0 ? options.heroElements : [level.recommendedResonance];
    this.skill = options.skill ?? { type: 'none' };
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

  swap(a: GridPos, b: GridPos): BattleViewState {
    if (this.status !== 'playing') {
      return this.view();
    }
    const result = this.model.trySwap(a, b);
    if (!result.ok) {
      return this.view();
    }
    this.movesLeft -= 1;
    this.movesUsed += 1;
    this.applyRemoved(result.removed ?? []);
    this.maybeForceSkill();
    this.evaluate();
    return this.view();
  }

  releaseSkill(): BattleViewState {
    if (this.status !== 'playing' || this.skillReleased || this.rage < 1) {
      return this.view();
    }
    this.performSkill();
    this.evaluate();
    return this.view();
  }

  private maybeForceSkill(): void {
    const at = this.level.teaching?.forceSkillOnMove ?? 0;
    if (at > 0 && this.movesUsed >= at) {
      this.performSkill();
    }
  }

  private performSkill(): void {
    if (this.skillReleased) {
      return;
    }
    this.skillReleased = true;
    if (this.skill.type === 'clearElement') {
      this.applyRemoved(this.model.clearElement(resonanceToTile(this.skill.element), this.skill.count));
      return;
    }
    if (this.skill.type === 'directDamage' && this.bossHp !== null) {
      const dealt = Math.max(1, Math.floor((this.bossMax * this.skill.percentHp) / 100));
      this.bossHp = Math.max(0, this.bossHp - dealt);
      return;
    }
    if (this.skill.type === 'breakObstacle') {
      this.applyRemoved(this.model.chipObstacles(this.skill.obstacle));
    }
  }

  private applyRemoved(elements: TileElement[]): void {
    elements.forEach((element) => {
      const name = ELEMENT_NAME[element];
      this.collected[name] = (this.collected[name] ?? 0) + 1;
      if (this.heroElements.includes(name)) {
        this.rage += 1;
      }
      if (this.bossHp !== null && name === this.level.recommendedResonance) {
        this.bossHp = Math.max(0, this.bossHp - this.perGem);
      }
    });
  }

  private evaluate(): void {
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
        return force > 0 ? this.skillReleased : this.rage > 0;
      }
      return true;
    });
  }

  private view(): BattleViewState {
    const lines = this.level.objectives
      .map((objective) => objective.description)
      .filter((line): line is string => !!line);
    this.level.objectives.forEach((objective) => {
      if (objective.type !== 'collectElement' || !objective.element) {
        return;
      }
      const current = this.collected[objective.element] ?? 0;
      lines.push(`${ELEMENT_LABEL[objective.element]} ${current}/${objective.count ?? 0}`);
    });
    const bossText =
      this.bossHp === null ? '' : this.bossPercent ? `HP ${this.bossHp}%` : `HP ${this.bossHp}`;
    return {
      status: this.status,
      movesLeft: this.movesLeft,
      collectedFire: this.collected.fire ?? 0,
      bossHp: this.bossHp,
      bossPercent: this.bossPercent,
      skillReleased: this.skillReleased,
      board: this.model.getBoard(),
      objectiveText: lines.join('\n'),
      moveText: `步数 ${this.movesLeft}`,
      bossText,
    };
  }
}
