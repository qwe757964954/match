import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import main01 from '../../assets/resources/configs/levels/main_01.json';
import main04 from '../../assets/resources/configs/levels/main_04.json';
import main05 from '../../assets/resources/configs/levels/main_05.json';
import main09 from '../../assets/resources/configs/levels/main_09.json';
import main10 from '../../assets/resources/configs/levels/main_10.json';
import { BattleSession, bossDamagePerGem } from '../../assets/scripts/battle/BattleSession';
import { heroBattleSpec, skillButtonText } from '../../assets/scripts/battle/battleSkill';
import { battleObjectiveText, battleTitle, initialObjectiveSnapshot } from '../../assets/scripts/lobby/campaignLevels';
import { BoardModel } from '../../assets/scripts/battle/board/BoardModel';
import { tileVisual } from '../../assets/scripts/battle/board/boardSprites';
import boardIndex from '../../assets/scripts/battle/boardSpriteIndex.json';
import uiIndex from '../../assets/scripts/ui/p0SpriteIndex.json';
import type { BoardCell } from '../../assets/scripts/battle/board/BoardTypes';
import { TileElement } from '../../assets/scripts/battle/board/BoardTypes';
import { skillActionForHero } from '../../assets/scripts/battle/battleSkill';
import type { LevelConfig } from '../../assets/scripts/domain/LevelTypes';
import { getCampaignLevel } from '../../assets/scripts/lobby/campaignLevels';
import { confirmDeploy, createRun, loseBattle, selectLevel, winBattle } from '../../assets/scripts/lobby/runRoute';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import { P0_SETTLE } from '../../assets/scripts/ui/p0UiMap';

const root = path.resolve(__dirname, '../..');

type SceneNode = {
  _name?: string;
  _active?: boolean;
  _children?: Array<{ __id__: number }>;
  _components?: Array<{ __id__: number }>;
  __type__?: string;
  _string?: string;
  _spriteFrame?: { __uuid__?: string };
};

function sceneChild(scene: SceneNode[], node: SceneNode | undefined, name: string): SceneNode | undefined {
  for (const ref of node?._children ?? []) {
    const next = scene[ref.__id__];
    if (next?._name === name) {
      return next;
    }
  }
  return undefined;
}

function sceneSprite(scene: SceneNode[], node: SceneNode | undefined): SceneNode | undefined {
  for (const ref of node?._components ?? []) {
    const comp = scene[ref.__id__];
    if (comp?.__type__ === 'cc.Sprite') {
      return comp;
    }
  }
  return undefined;
}

function sceneLabel(scene: SceneNode[], node: SceneNode | undefined): SceneNode | undefined {
  for (const ref of node?._components ?? []) {
    const comp = scene[ref.__id__];
    if (comp?.__type__ === 'cc.Label') {
      return comp;
    }
  }
  return undefined;
}

function cell(element: TileElement | null, extra: Partial<BoardCell> = {}): BoardCell {
  return { element, ...extra };
}

function portalLevel(portalCount: number, rows: number, cols: number): LevelConfig {
  return {
    id: 'spec_portal',
    name: 'portal',
    mainlineIndex: 9,
    moveLimit: 30,
    recommendedResonance: 'fire',
    board: { rows, cols },
    obstacles: { portalCount },
    objectives: [{ type: 'collectElement', element: 'fire', count: 12 }],
  };
}

function portalPairing(portals: BoardCell[]): Array<Array<'a' | 'b'>> {
  const groups = new Map<number, Array<'a' | 'b'>>();
  for (const item of portals) {
    const pair = item.portalPair ?? -1;
    const sides = groups.get(pair) ?? [];
    if (item.portalSide === 'a' || item.portalSide === 'b') {
      sides.push(item.portalSide);
    }
    groups.set(pair, sides);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, sides]) => [...sides].sort());
}

const GEM_FILES = [
  'gem_fire.png',
  'gem_ice.png',
  'gem_wind.png',
  'gem_light.png',
  'gem_dark.png',
  'gem_special_bomb.png',
  'gem_special_line_h.png',
  'gem_special_line_v.png',
] as const;

const OBSTACLE_FILES = [
  'obs_box.png',
  'obs_chain.png',
  'obs_ice_1.png',
  'obs_ice_2.png',
  'obs_portal.png',
  'obs_portal_a.png',
  'obs_portal_b.png',
] as const;

describe('board sprites', () => {
  it('maps gems, specials, and obstacle layers onto the shipped filenames', () => {
    expect(tileVisual(cell(TileElement.Fire)).gem).toBe('gem_fire.png');
    expect(tileVisual(cell(TileElement.Ice)).gem).toBe('gem_ice.png');
    expect(tileVisual(cell(TileElement.Wind)).gem).toBe('gem_wind.png');
    expect(tileVisual(cell(TileElement.Light)).gem).toBe('gem_light.png');
    expect(tileVisual(cell(TileElement.Dark)).gem).toBe('gem_dark.png');
    expect(tileVisual(cell(TileElement.Fire, { special: 'bomb' })).gem).toBe('gem_special_bomb.png');
    expect(tileVisual(cell(TileElement.Fire, { special: 'line_h' })).gem).toBe('gem_special_line_h.png');
    expect(tileVisual(cell(TileElement.Ice, { special: 'line_v' })).gem).toBe('gem_special_line_v.png');
    expect(tileVisual(cell(null, { blocked: true, obstacle: 'box', obstacleHp: 1 }))).toEqual({
      gem: 'obs_box.png',
      overlay: null,
      hpMark: null,
    });
    expect(tileVisual(cell(null, { blocked: true, obstacle: 'box', obstacleHp: 2 }))).toEqual({
      gem: 'obs_box.png',
      overlay: null,
      hpMark: '2',
    });
    expect(tileVisual(cell(TileElement.Fire, { blocked: true, obstacle: 'chain', obstacleHp: 1 })).overlay).toBe(
      'obs_chain.png',
    );
    expect(tileVisual(cell(TileElement.Ice, { blocked: true, obstacle: 'ice', obstacleHp: 2 })).overlay).toBe(
      'obs_ice_2.png',
    );
    expect(tileVisual(cell(TileElement.Ice, { blocked: true, obstacle: 'ice', obstacleHp: 1 })).overlay).toBe(
      'obs_ice_1.png',
    );
    expect(
      tileVisual(cell(null, { blocked: true, obstacle: 'portal', portalSide: 'a', portalPair: 0 })),
    ).toEqual({ gem: 'obs_portal_a.png', overlay: null });
    expect(
      tileVisual(cell(null, { blocked: true, obstacle: 'portal', portalSide: 'b', portalPair: 0 })),
    ).toEqual({ gem: 'obs_portal_b.png', overlay: null });
    expect(tileVisual(cell(null)).gem).toBeNull();
  });

  it('ships every gem and obstacle png as a sprite frame', () => {
    const gems = fs.readdirSync(path.join(root, 'assets/resources/textures/gems')).filter((name) => name.endsWith('.png')).sort();
    const obstacles = fs
      .readdirSync(path.join(root, 'assets/resources/textures/obstacles'))
      .filter((name) => name.endsWith('.png'))
      .sort();
    expect(gems).toEqual([...GEM_FILES].sort());
    expect(obstacles).toEqual([...OBSTACLE_FILES].sort());
    expect(Object.keys(boardIndex).sort()).toEqual([...gems, ...obstacles].sort());
    for (const name of Object.keys(boardIndex)) {
      const folder = name.startsWith('obs_') || name.startsWith('obstacle_') ? 'obstacles' : 'gems';
      const file = path.join(root, 'assets/resources/textures', folder, name);
      const meta = JSON.parse(fs.readFileSync(`${file}.meta`, 'utf8')) as {
        importer: string;
        uuid: string;
        userData: { type: string };
        subMetas: { f9941: { importer: string } };
      };
      expect(meta.importer).toBe('image');
      expect(meta.userData.type).toBe('sprite-frame');
      expect(meta.subMetas.f9941.importer).toBe('sprite-frame');
      expect(meta.uuid).toBe(boardIndex[name as keyof typeof boardIndex].uuid);
      expect(fs.statSync(file).size).toBe(boardIndex[name as keyof typeof boardIndex].bytes);
    }
  });
});

describe('BattleSession outcomes', () => {
  const fireMatch = (): BoardCell[][] => [
    [cell(TileElement.Fire), cell(TileElement.Fire), cell(TileElement.Dark), cell(TileElement.Wind)],
    [cell(TileElement.Light), cell(TileElement.Wind), cell(TileElement.Fire), cell(TileElement.Ice)],
    [cell(TileElement.Ice), cell(TileElement.Dark), cell(TileElement.Light), cell(TileElement.Wind)],
    [cell(TileElement.Light), cell(TileElement.Ice), cell(TileElement.Dark), cell(TileElement.Fire)],
  ];

  function session(level: LevelConfig, extra: Partial<ConstructorParameters<typeof BattleSession>[1]> = {}) {
    return new BattleSession(level, {
      seedBoard: fireMatch(),
      random: () => 0.45,
      heroElements: ['fire'],
      ...extra,
    });
  }

  it('spends a move only when the swap matches, and a failed swap stays in play', () => {
    const level: LevelConfig = {
      id: 'spec_moves',
      name: 'moves',
      mainlineIndex: 1,
      moveLimit: 2,
      recommendedResonance: 'fire',
      board: { rows: 4, cols: 4 },
      objectives: [{ type: 'collectElement', element: 'fire', count: 99 }],
    };
    const play = session(level);
    const failed = play.swap({ row: 0, col: 0 }, { row: 0, col: 2 });
    expect(failed.status).toBe('playing');
    expect(failed.movesLeft).toBe(2);
    const matched = play.swap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(matched.movesLeft).toBe(1);
    expect(matched.collectedFire).toBeGreaterThanOrEqual(3);
    expect(matched.status).toBe('playing');
  });

  it('wins when the collect goal is met and loses when moves run out first', () => {
    const winLevel: LevelConfig = {
      id: 'spec_win',
      name: 'win',
      mainlineIndex: 4,
      moveLimit: 2,
      recommendedResonance: 'fire',
      board: { rows: 4, cols: 4 },
      objectives: [{ type: 'collectElement', element: 'fire', count: 3 }],
    };
    const won = session(winLevel).swap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(won.status).toBe('win');
    expect(won.collectedFire).toBeGreaterThanOrEqual(3);

    const loseLevel: LevelConfig = {
      ...winLevel,
      id: 'spec_lose',
      objectives: [{ type: 'collectElement', element: 'fire', count: 99 }],
      moveLimit: 1,
    };
    const lost = session(loseLevel).swap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(lost.status).toBe('lose');
    expect(lost.movesLeft).toBe(0);
    expect(lost.collectedFire).toBeLessThan(99);
  });

  it('treats a killing blow on the last move as a win', () => {
    expect(bossDamagePerGem(6, 1)).toBe(2);
    expect(bossDamagePerGem(220, 18)).toBe(5);
    expect(bossDamagePerGem(100, 20)).toBe(2);
    const level: LevelConfig = {
      id: 'spec_boss',
      name: 'boss',
      mainlineIndex: 1,
      moveLimit: 1,
      recommendedResonance: 'fire',
      board: { rows: 4, cols: 4 },
      objectives: [{ type: 'defeatBoss', bossHp: 6, description: '木人' }],
    };
    const won = session(level).swap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(won.bossHp).toBe(0);
    expect(won.status).toBe('win');
  });

  it('loses when moves run out on matches that do not damage the boss', () => {
    const iceBoard: BoardCell[][] = [
      [cell(TileElement.Ice), cell(TileElement.Ice), cell(TileElement.Wind), cell(TileElement.Dark)],
      [cell(TileElement.Light), cell(TileElement.Wind), cell(TileElement.Ice), cell(TileElement.Fire)],
      [cell(TileElement.Fire), cell(TileElement.Dark), cell(TileElement.Light), cell(TileElement.Wind)],
      [cell(TileElement.Light), cell(TileElement.Dark), cell(TileElement.Wind), cell(TileElement.Fire)],
    ];
    const level: LevelConfig = {
      id: 'spec_boss_lose',
      name: 'boss lose',
      mainlineIndex: 10,
      moveLimit: 1,
      recommendedResonance: 'fire',
      board: { rows: 4, cols: 4 },
      objectives: [{ type: 'defeatBoss', bossHp: 220, description: '守卫' }],
    };
    const lost = session(level, { seedBoard: iceBoard, heroElements: ['fire'] }).swap(
      { row: 0, col: 2 },
      { row: 1, col: 2 },
    );
    expect(lost.bossHp).toBe(220);
    expect(lost.movesLeft).toBe(0);
    expect(lost.status).toBe('lose');
  });

  it('completes the forced-skill lesson by releasing the skill, then can still lose the boss', () => {
    const level: LevelConfig = {
      id: 'spec_rage',
      name: 'rage',
      mainlineIndex: 2,
      moveLimit: 1,
      recommendedResonance: 'fire',
      board: { rows: 4, cols: 4 },
      teaching: { forceSkillOnMove: 1 },
      objectives: [
        { type: 'tutorialRage', description: '怒气满后强制释放一次技能' },
        { type: 'defeatBoss', bossHp: 500, description: '守卫' },
      ],
    };
    const iceBoard: BoardCell[][] = [
      [cell(TileElement.Ice), cell(TileElement.Ice), cell(TileElement.Wind), cell(TileElement.Dark)],
      [cell(TileElement.Light), cell(TileElement.Wind), cell(TileElement.Ice), cell(TileElement.Wind)],
      [cell(TileElement.Dark), cell(TileElement.Light), cell(TileElement.Dark), cell(TileElement.Wind)],
      [cell(TileElement.Light), cell(TileElement.Dark), cell(TileElement.Wind), cell(TileElement.Light)],
    ];
    const play = session(level, {
      seedBoard: iceBoard,
      heroElements: ['ice'],
      skill: { type: 'clearElement', element: 'fire', count: 6 },
    });
    expect(play.releaseSkill().skillReleased).toBe(false);
    const after = play.swap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(after.skillReleased).toBe(true);
    expect(after.status).toBe('lose');
  });

  it('places obstacle counts from the level file and pairs portals from portalCount', () => {
    const steady = () => 0.2;
    const ice = new BattleSession(main04 as LevelConfig, { random: steady }).getState();
    expect(ice.board.flat().filter((item) => item.obstacle === 'ice' && item.obstacleHp === 2)).toHaveLength(9);
    expect(ice.board.flat().some((item) => item.obstacle === 'chain' || item.obstacle === 'box')).toBe(false);
    expect(ice.board.flat().some((item) => item.obstacle === 'portal')).toBe(false);

    const empty = new BattleSession(main05 as LevelConfig, { random: steady }).getState();
    expect(empty.board.flat().every((item) => !item.obstacle)).toBe(true);

    const mixed = new BattleSession(main09 as LevelConfig, { random: steady }).getState();
    const flat = mixed.board.flat();
    expect(flat.filter((item) => item.obstacle === 'ice')).toHaveLength(3);
    expect(flat.filter((item) => item.obstacle === 'chain')).toHaveLength(2);
    expect(flat.filter((item) => item.obstacle === 'box')).toHaveLength(0);
    expect(portalPairing(flat.filter((item) => item.obstacle === 'portal'))).toEqual([
      ['a', 'b'],
      ['a', 'b'],
      ['a', 'b'],
    ]);
    expect(flat.filter((item) => item.obstacle === 'portal').every((item) => item.blocked && item.element === null)).toBe(
      true,
    );

    const chapter = new BattleSession(main10 as LevelConfig, { random: steady }).getState();
    expect(chapter.board.flat().some((item) => item.obstacle === 'portal')).toBe(false);
    expect(chapter.board.flat().filter((item) => item.obstacle === 'ice').length).toBe(0);

    expect(main01.moveLimit).toBe(20);
    expect(main01.objectives[0]).toMatchObject({ type: 'collectElement', element: 'fire', count: 8 });
    expect(main09.moveLimit).toBe(19);
    expect(main09.obstacles?.portalCount).toBe(3);
    expect(main09.objectives[0]?.count).toBe(12);
    expect(main10.moveLimit).toBe(22);
    expect(main10.obstacles?.portalCount).toBe(0);
    expect(main10.objectives[0]?.bossHp).toBe(18);
  });

  it('caps portal pairs at 3 and never leaves a lone portal', () => {
    const steady = () => 0.2;
    const over = new BattleSession(portalLevel(9, 8, 8), { random: steady }).getState();
    expect(portalPairing(over.board.flat().filter((item) => item.obstacle === 'portal'))).toEqual([
      ['a', 'b'],
      ['a', 'b'],
      ['a', 'b'],
    ]);

    const tight = new BattleSession(portalLevel(1, 1, 1), { random: steady }).getState();
    expect(tight.board.flat().some((item) => item.obstacle === 'portal')).toBe(false);

    const onePair = new BattleSession(portalLevel(4, 1, 2), { random: steady }).getState();
    expect(portalPairing(onePair.board.flat().filter((item) => item.obstacle === 'portal'))).toEqual([['a', 'b']]);
  });
});

describe('battle HUD copy and rage gate', () => {
  it('uses the level table for the title and objective, not a bare HP line', () => {
    expect(battleTitle(main01 as LevelConfig)).toBe('主线 · 第 1 关');
    const opening = new BattleSession(main01 as LevelConfig, { random: () => 0.2 }).getState();
    expect(opening.objectiveText).toBe('收集火焰 0/8');
    expect(opening.bossText).toBe('');
    expect(opening.objectiveText).not.toContain('HP');
    const chapter = battleObjectiveText(main10 as LevelConfig, initialObjectiveSnapshot(main10 as LevelConfig));
    expect(chapter).toContain('击败冰霜守卫');
    expect(chapter).toContain('HP 18/18');
    expect(chapter).not.toBe('HP 100%');
    expect(battleObjectiveText(getCampaignLevel('main_03'), initialObjectiveSnapshot(getCampaignLevel('main_03')))).toContain(
      '击败营地入侵者',
    );
  });

  it('keeps the skill button dark until rage is full and switches it from the portrait', () => {
    const jinrui = heroBattleSpec('jinrui');
    const shuangling = heroBattleSpec('shuangling');
    expect(jinrui?.name).toBe('烬蕊');
    expect(skillButtonText('烬蕊', '火花弹')).toBe('烬蕊技能 · 火花弹');
    const early = new BattleSession(main01 as LevelConfig, {
      random: () => 0.2,
      heroes: jinrui ? [jinrui] : [],
      startingRage: 3,
    });
    expect(early.getState().skillReady).toBe(false);
    expect(early.releaseSkill().skillReleased).toBe(false);
    const ready = new BattleSession(main01 as LevelConfig, {
      random: () => 0.2,
      heroes: jinrui ? [jinrui] : [],
      startingRage: 8,
    });
    expect(ready.getState().skillText).toBe('烬蕊技能 · 火花弹');
    expect(ready.getState().skillReady).toBe(true);
    expect(ready.releaseSkill().skillReleased).toBe(true);
    const pair = new BattleSession(main01 as LevelConfig, {
      random: () => 0.2,
      heroes: jinrui && shuangling ? [jinrui, shuangling] : [],
    });
    expect(pair.getState().heroes).toHaveLength(2);
    expect(pair.getState().skillText).toBe('烬蕊技能 · 火花弹');
    expect(pair.setActiveHero('shuangling').skillText).toBe('霜铃技能 · 碎冰');
  });
});

describe('BoardModel obstacles and specials', () => {
  it('chips ice to the cracked layer and clears a chain or box beside a match', () => {
    const seed: BoardCell[][] = [
      [cell(TileElement.Fire), cell(TileElement.Fire), cell(TileElement.Dark)],
      [
        cell(TileElement.Light, { blocked: true, obstacle: 'ice', obstacleHp: 2 }),
        cell(TileElement.Wind),
        cell(TileElement.Fire),
      ],
      [cell(TileElement.Ice), cell(TileElement.Dark), cell(TileElement.Light)],
    ];
    let roll = 0;
    const refill = () => [0.01, 0.25, 0.85, 0.4, 0.6][roll++] ?? 0.4;
    const iced = new BoardModel({ rows: 3, cols: 3, seedBoard: seed, random: refill });
    expect(iced.trySwap({ row: 0, col: 2 }, { row: 1, col: 2 }).ok).toBe(true);
    expect(iced.getCell(1, 0)).toMatchObject({ obstacle: 'ice', obstacleHp: 1 });
    expect(tileVisual(iced.getCell(1, 0)!).overlay).toBe('obs_ice_1.png');

    roll = 0;
    seed[1][0] = cell(TileElement.Light, { blocked: true, obstacle: 'chain', obstacleHp: 1 });
    const chained = new BoardModel({ rows: 3, cols: 3, seedBoard: seed, random: refill });
    chained.trySwap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(chained.getCell(1, 0)?.obstacle ?? null).toBeNull();

    roll = 0;
    seed[1][0] = cell(null, { blocked: true, obstacle: 'box', obstacleHp: 1 });
    const boxed = new BoardModel({ rows: 3, cols: 3, seedBoard: seed, random: refill });
    boxed.trySwap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(boxed.getCell(1, 0)?.obstacle ?? null).toBeNull();
  });

  it('keeps a portal pair on the board when a match lands beside it', () => {
    const seed: BoardCell[][] = [
      [cell(TileElement.Fire), cell(TileElement.Fire), cell(TileElement.Dark)],
      [
        cell(null, { blocked: true, obstacle: 'portal', portalSide: 'a', portalPair: 0 }),
        cell(TileElement.Wind),
        cell(TileElement.Fire),
      ],
      [
        cell(TileElement.Ice),
        cell(TileElement.Dark),
        cell(null, { blocked: true, obstacle: 'portal', portalSide: 'b', portalPair: 0 }),
      ],
    ];
    const model = new BoardModel({ rows: 3, cols: 3, seedBoard: seed, random: () => 0.45 });
    expect(model.trySwap({ row: 0, col: 2 }, { row: 1, col: 2 }).ok).toBe(true);
    expect(model.getCell(1, 0)).toMatchObject({
      obstacle: 'portal',
      portalSide: 'a',
      portalPair: 0,
      blocked: true,
    });
    expect(model.getCell(2, 2)).toMatchObject({
      obstacle: 'portal',
      portalSide: 'b',
      portalPair: 0,
      blocked: true,
    });
    expect(tileVisual(model.getCell(1, 0)!).gem).toBe('obs_portal_a.png');
    expect(tileVisual(model.getCell(2, 2)!).gem).toBe('obs_portal_b.png');
  });

  it('turns a 4-match into a line gem and a 5-match into a bomb', () => {
    const line: BoardCell[][] = [
      [cell(TileElement.Fire), cell(TileElement.Fire), cell(TileElement.Wind), cell(TileElement.Fire)],
      [cell(TileElement.Ice), cell(TileElement.Dark), cell(TileElement.Fire), cell(TileElement.Wind)],
      [cell(TileElement.Light), cell(TileElement.Ice), cell(TileElement.Dark), cell(TileElement.Ice)],
    ];
    const lined = new BoardModel({ rows: 3, cols: 4, seedBoard: line, random: () => 0.45 });
    expect(lined.trySwap({ row: 0, col: 2 }, { row: 1, col: 2 }).ok).toBe(true);
    expect(lined.getBoard().flat().some((item) => item.special === 'line_h')).toBe(true);
    expect(lined.getBoard().flat().some((item) => item.special === 'bomb')).toBe(false);

    const bomb: BoardCell[][] = [
      [
        cell(TileElement.Fire),
        cell(TileElement.Fire),
        cell(TileElement.Wind),
        cell(TileElement.Fire),
        cell(TileElement.Fire),
      ],
      [cell(TileElement.Ice), cell(TileElement.Dark), cell(TileElement.Fire), cell(TileElement.Wind), cell(TileElement.Dark)],
      [cell(TileElement.Light), cell(TileElement.Ice), cell(TileElement.Dark), cell(TileElement.Ice), cell(TileElement.Wind)],
    ];
    const bombed = new BoardModel({ rows: 3, cols: 5, seedBoard: bomb, random: () => 0.45 });
    expect(bombed.trySwap({ row: 0, col: 2 }, { row: 1, col: 2 }).ok).toBe(true);
    expect(bombed.getBoard().flat().some((item) => item.special === 'bomb')).toBe(true);
  });

  it('detonates a line gem without requiring a color match', () => {
    const seed: BoardCell[][] = [
      [cell(TileElement.Dark), cell(TileElement.Light), cell(TileElement.Wind)],
      [cell(TileElement.Ice), cell(TileElement.Fire, { special: 'line_h' }), cell(TileElement.Dark)],
      [cell(TileElement.Light), cell(TileElement.Wind), cell(TileElement.Ice)],
    ];
    const model = new BoardModel({ rows: 3, cols: 3, seedBoard: seed, random: () => 0.45 });
    const result = model.trySwap({ row: 1, col: 1 }, { row: 2, col: 1 });
    expect(result.ok).toBe(true);
    expect(result.removed?.length).toBeGreaterThanOrEqual(3);
  });
});

describe('settlement route', () => {
  it('advances the frontier on a win and keeps a replay from skipping ahead', () => {
    const base = createDefaultProgress();
    let state = createRun(base);
    state = selectLevel(state, 'main_01');
    state = confirmDeploy(state, ['jinrui']);
    const won = winBattle(state);
    expect(won.phase).toBe('settleWin');
    expect(won.settleTitle).toBe(P0_SETTLE.titleWin);
    expect(won.smithOffer).toBe(false);
    expect(won.progress.mainlineStage).toBe(2);
    expect(won.progress.wood).toBe(base.wood);
    expect(won.progress.ore).toBe(base.ore);
    expect(won.progress.level).toBe(base.level);

    const replay = winBattle(
      confirmDeploy(selectLevel(createRun({ ...base, mainlineStage: 5 }), 'main_03'), ['jinrui']),
    );
    expect(replay.phase).toBe('settleWin');
    expect(replay.progress.mainlineStage).toBe(5);
  });

  it('still opens the first-defeat smith when level 10 runs out of moves', () => {
    const progress = { ...createDefaultProgress(), mainlineStage: 10 };
    const battle = confirmDeploy(selectLevel(createRun(progress), 'main_10'), ['jinrui', 'shuangling']);
    const level = getCampaignLevel('main_10');
    expect(level?.moveLimit).toBe(22);
    expect(level?.loseFlow).toEqual({ openBlacksmith: true, preserveProgress: true });
    const lost = loseBattle(battle);
    expect(lost.phase).toBe('settleLose');
    expect(lost.settleTitle).toBe(P0_SETTLE.titleLose);
    expect(lost.smithOffer).toBe(true);
    expect(lost.progress.mainlineStage).toBe(10);
    expect(lost.progress.wood).toBe(progress.wood);
    expect(lost.progress.ore).toBe(progress.ore);
    expect(skillActionForHero('jinrui')).toEqual({ type: 'clearElement', element: 'fire', count: 6 });
    expect(skillActionForHero('yingren_blade')).toEqual({ type: 'directDamage', percentHp: 8 });
    expect(skillActionForHero('shuangling')).toEqual({ type: 'breakObstacle', obstacle: 'ice' });
  });

  it('mounts board frames on the battle view and drives settlement from the session', () => {
    const battle = fs.readFileSync(path.join(root, 'assets/bundles/battle/BattleView.prefab'), 'utf8');
    expect(battle).toContain('TileRoot');
    expect(battle).toContain('Tile_0_0');
    expect(battle).toContain('BoardSpriteRefs');
    expect(battle).toContain('主线 · 第 1 关');
    expect(battle).toContain('收集火焰 0/8');
    expect(battle).toContain('烬蕊技能 · 火花弹');
    expect(battle).toContain('怒气 0/8');
    expect(battle).toContain('暂停');
    expect(battle).toContain('RageTrack');
    expect(battle).toContain('Tile_7_7');
    expect(battle).not.toContain('Tile_8_0');
    expect(battle).not.toContain('引燃');
    const scene = JSON.parse(battle) as SceneNode[];
    expect(scene.find((obj) => obj._name === 'Hint_CollectFlame')?._active).toBe(false);
    expect(scene.find((obj) => obj._name === 'HeroAvatar_Left')?._active).toBe(true);
    expect(scene.find((obj) => obj._name === 'Btn_Pause')?._active).toBe(true);
    const left = scene.find((obj) => obj._name === 'HeroAvatar_Left');
    const portrait = sceneChild(scene, left, 'Portrait');
    const face = uiIndex['portrait_jinrui.png'].spriteFrame;
    const blank = uiIndex['ui_card_hero_selected.png'].spriteFrame;
    const portraitFile = path.join(root, 'assets/resources/textures/ui/portrait_jinrui.png');
    expect(fs.existsSync(portraitFile)).toBe(true);
    expect(fs.statSync(portraitFile).size).toBeGreaterThan(400);
    expect(portrait?._active).toBe(true);
    expect(sceneSprite(scene, portrait)?._spriteFrame?.__uuid__).toBe(face);
    expect(sceneSprite(scene, portrait)?._spriteFrame?.__uuid__).not.toBe(blank);
    const childNames = (left?._children ?? []).map((ref) => scene[ref.__id__]?._name);
    expect(childNames.indexOf('Portrait')).toBeGreaterThan(childNames.indexOf('Frame'));
    expect(sceneLabel(scene, sceneChild(scene, left, 'Name'))?._string).toBe('烬蕊');
    const right = scene.find((obj) => obj._name === 'HeroAvatar_Right');
    expect(right?._active).toBe(false);
    expect(sceneChild(scene, right, 'Portrait')?._active).toBe(false);
    expect(battle).toContain('portrait_jinrui.png');
    expect(battle).not.toContain('HP 100%');
    expect(battle).not.toContain('非正式训练副本');
    expect(battle).not.toContain('换位');
    expect(battle).not.toContain('技能 0.01');
    for (const file of Object.keys(boardIndex)) {
      expect(battle).toContain(boardIndex[file as keyof typeof boardIndex].spriteFrame);
    }
    const view = fs.readFileSync(path.join(root, 'assets/scripts/battle/BoardView.ts'), 'utf8');
    expect(view).toContain('tileVisual');
    expect(view).toContain('BoardSpriteRefs');
    const hud = fs.readFileSync(path.join(root, 'assets/scripts/battle/BattleHudController.ts'), 'utf8');
    expect(hud).toContain("state.status === 'win'");
    expect(hud).toContain('this.presentVictory()');
    expect(hud).toContain("state.status === 'lose'");
    expect(hud).toContain('this.presentDefeat()');
    const lobby = fs.readFileSync(path.join(root, 'assets/bundles/lobby/LobbyView.prefab'), 'utf8');
    expect(lobby).not.toMatch(/bigmap|chapter_map|map_bg/);
  });
});
