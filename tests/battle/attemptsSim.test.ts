/**
 * Headless Attempts probe for main_01–10 (local/playable tip after #19 nerf).
 * Attempts ≈ 1 / winRate when each run is one independent clear attempt.
 * Day-1 funnel: sequential clears with retries until fail-cap or L10.
 */
import { describe, it, expect } from 'vitest';
import { BattleSession } from '../../assets/scripts/battle/BattleSession';
import { heroBattleSpec } from '../../assets/scripts/battle/battleSkill';
import { BoardModel } from '../../assets/scripts/battle/board/BoardModel';
import type { GridPos, BoardCell } from '../../assets/scripts/battle/board/BoardTypes';
import { TileElement } from '../../assets/scripts/battle/board/BoardTypes';
import { listCampaignLevels } from '../../assets/scripts/lobby/campaignLevels';
import type { LevelConfig } from '../../assets/scripts/domain/LevelTypes';
import type { HeroBattleSpec } from '../../assets/scripts/battle/battleSkill';

const TRIALS = 200;
const DAY1_PLAYERS = 200;
const MAX_STEPS_GUARD = 80;
const MAX_RETRIES_PER_LEVEL = 20;

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function heroesForLevel(level: LevelConfig): HeroBattleSpec[] {
  const ids =
    level.deployHeroIds && level.deployHeroIds.length > 0
      ? level.deployHeroIds.slice(0, level.maxDeploy ?? level.deployHeroIds.length)
      : level.teaching?.soloHeroId
        ? [level.teaching.soloHeroId]
        : level.defaultHeroId
          ? [level.defaultHeroId]
          : ['jinrui'];
  const specs = ids.map((id) => heroBattleSpec(id)).filter((h): h is HeroBattleSpec => !!h);
  if (specs.length === 0) {
    const fallback = heroBattleSpec('jinrui');
    return fallback ? [fallback] : [];
  }
  return specs;
}

function cloneBoard(board: BoardCell[][]): BoardCell[][] {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}

/** Prefer swaps that remove recommended resonance gems. */
function findBestSwap(
  board: BoardCell[][],
  preferred: TileElement,
  random: () => number,
): [GridPos, GridPos] | null {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
  ];
  // Isolated RNG so search does not burn the live session seed.
  const probeRand = mulberry32(0xC0FFEE ^ Math.floor(random() * 1e9));
  let best: { a: GridPos; b: GridPos; score: number } | null = null;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dr, dc] of dirs) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (r2 >= rows || c2 >= cols) continue;
        const a = { row: r, col: c };
        const b = { row: r2, col: c2 };
        const model = new BoardModel({
          rows,
          cols,
          seedBoard: cloneBoard(board),
          random: probeRand,
        });
        const result = model.trySwap(a, b);
        if (!result.ok) continue;
        const removed = result.removed ?? [];
        const pref = removed.filter((el) => el === preferred).length;
        const score = pref * 10 + removed.length + (result.matches?.length ?? 0);
        if (!best || score > best.score || (score === best.score && probeRand() < 0.5)) {
          best = { a, b, score };
        }
      }
    }
  }
  return best ? [best.a, best.b] : null;
}

const ELEMENT_TILE: Record<string, TileElement> = {
  fire: TileElement.Fire,
  wind: TileElement.Wind,
  dark: TileElement.Dark,
  ice: TileElement.Ice,
  light: TileElement.Light,
};

function playOnce(level: LevelConfig, seed: number): 'win' | 'lose' | 'stuck' {
  const random = mulberry32(seed);
  const heroes = heroesForLevel(level);
  const session = new BattleSession(level, { random, heroes });
  const preferred = ELEMENT_TILE[level.recommendedResonance] ?? TileElement.Fire;
  let guard = 0;
  while (session.getState().status === 'playing' && guard++ < MAX_STEPS_GUARD) {
    const state = session.getState();
    if (state.skillReady) {
      session.releaseSkill();
      if (session.getState().status !== 'playing') break;
    }
    const swap = findBestSwap(state.board, preferred, random);
    if (!swap) {
      return 'stuck';
    }
    const after = session.swap(swap[0], swap[1]);
    if (!after.ok) {
      return 'stuck';
    }
  }
  const end = session.getState().status;
  if (end === 'win') return 'win';
  if (end === 'lose') return 'lose';
  return 'stuck';
}

interface LevelStats {
  id: string;
  index: number;
  trials: number;
  wins: number;
  loses: number;
  stuck: number;
  winRate: number;
  attempts: number;
}

function measureLevel(level: LevelConfig, trials: number, seedBase: number): LevelStats {
  let wins = 0;
  let loses = 0;
  let stuck = 0;
  for (let i = 0; i < trials; i++) {
    const outcome = playOnce(level, seedBase + i * 9973);
    if (outcome === 'win') wins++;
    else if (outcome === 'lose') loses++;
    else stuck++;
  }
  const winRate = wins / trials;
  const attempts = winRate > 0 ? 1 / winRate : Number.POSITIVE_INFINITY;
  return {
    id: level.id,
    index: level.mainlineIndex,
    trials,
    wins,
    loses,
    stuck,
    winRate,
    attempts,
  };
}

describe('Attempts probe main_01–10', () => {
  it('reports per-level Attempts and day-1 funnel', () => {
    const levels = listCampaignLevels().filter((l) => l.mainlineIndex >= 1 && l.mainlineIndex <= 10);
    expect(levels.length).toBe(10);

    const tipMeta = {
      tip: '87b9b816ee16ec9ab321607131fa22db373129f0',
      pr: 'PR#23 二砍',
      trials: TRIALS,
      ai: 'greedy-legal-swap+skill-when-ready',
      checked: {
        L3: 'move19/bossHp16',
        L7: 'move19/box3',
        L10: 'move20/bossHp26/icePercent5(=3cells)',
        shuffle: 'reshuffleUntilPlayable after swap/skill',
      },
    };

    const perLevel: LevelStats[] = levels.map((level, i) =>
      measureLevel(level, TRIALS, 1000 + i * 100000),
    );

    // Day-1 funnel: each player plays sequentially; on lose retry up to cap then stop.
    let reachCamp = 0; // cleared L3
    let reachL5 = 0; // cleared L4 → can play L5 / 「≥关5」
    let reachL10 = 0;
    const clearAttemptsSum = Array.from({ length: 10 }, () => 0);
    const clearCount = Array.from({ length: 10 }, () => 0);

    for (let p = 0; p < DAY1_PLAYERS; p++) {
      let highestCleared = 0;
      for (let li = 0; li < levels.length; li++) {
        const level = levels[li]!;
        let cleared = false;
        let attemptsUsed = 0;
        for (let retry = 0; retry < MAX_RETRIES_PER_LEVEL; retry++) {
          attemptsUsed++;
          const outcome = playOnce(level, 500000 + p * 10007 + li * 131 + retry * 17);
          if (outcome === 'win') {
            cleared = true;
            break;
          }
        }
        if (!cleared) break;
        highestCleared = level.mainlineIndex;
        clearAttemptsSum[li]! += attemptsUsed;
        clearCount[li]! += 1;
      }
      if (highestCleared >= 3) reachCamp++;
      if (highestCleared >= 5) reachL5++;
      if (highestCleared >= 10) reachL10++;
    }

    const report = {
      tipMeta,
      levels: perLevel.map((s) => ({
        level: s.index,
        id: s.id,
        wins: s.wins,
        loses: s.loses,
        stuck: s.stuck,
        winRate: Number(s.winRate.toFixed(4)),
        attempts: Number(s.attempts.toFixed(3)),
        gate:
          s.index <= 9
            ? s.attempts <= 1.15
              ? 'PASS≈1.1'
              : s.attempts <= 1.25
                ? 'SOFT'
                : 'FAIL'
            : s.attempts <= 1.3
              ? 'PASS≤1.3'
              : 'FAIL',
      })),
      day1: {
        players: DAY1_PLAYERS,
        reachCamp_ge1_rate: Number((reachCamp / DAY1_PLAYERS).toFixed(4)),
        reachL5_rate: Number((reachL5 / DAY1_PLAYERS).toFixed(4)),
        reachL10_rate: Number((reachL10 / DAY1_PLAYERS).toFixed(4)),
        meanAttemptsToClearWhenCleared: clearCount.map((n, i) =>
          n > 0 ? Number((clearAttemptsSum[i]! / n).toFixed(3)) : null,
        ),
      },
      gates: {
        L1_9_target: '≈1.1',
        L10_target: '≤1.3',
        day1_L5: '≥关5 可行?',
        day1_camp: '进营≥1 可行?',
      },
    };

    // eslint-disable-next-line no-console
    console.log('ATTEMPTS_REPORT_JSON=' + JSON.stringify(report));
    expect(perLevel.length).toBe(10);
  }, 120_000);
});
