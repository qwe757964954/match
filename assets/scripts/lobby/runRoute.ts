import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { createDefaultProgress } from '../platform/PlatformTypes';
import { visualForLevel } from '../ui/levelNodeVisual';
import { P0_SETTLE } from '../ui/p0UiMap';
import { getCampaignLevel } from './campaignLevels';
import { resolveDefeatFlow, withSmithOfferConsumed } from './DefeatFlow';

export type RunPhase = 'lobby' | 'heroSelect' | 'battle' | 'settleLose' | 'settleWin' | 'smith';

export interface RunState {
  phase: RunPhase;
  levelId: string | null;
  progress: PlayerProgressSnapshot;
  settleTitle: string | null;
  /** 本局失败触发了首败铁匠，关闭浮层时才记已用。 */
  smithOffer: boolean;
}

export function createRun(progress: PlayerProgressSnapshot = createDefaultProgress()): RunState {
  return {
    phase: 'lobby',
    levelId: null,
    progress,
    settleTitle: null,
    smithOffer: false,
  };
}

export function selectLevel(state: RunState, levelId: string): RunState {
  const level = getCampaignLevel(levelId);
  if (!level) {
    return state;
  }
  const visual = visualForLevel({
    mainlineIndex: level.mainlineIndex,
    progressStage: state.progress.mainlineStage,
    hasBossObjective: level.kind === 'boss',
  });
  if (visual === 'locked') {
    return state;
  }
  return {
    ...state,
    phase: 'heroSelect',
    levelId: level.id,
    settleTitle: null,
    smithOffer: false,
  };
}

export function confirmDeploy(state: RunState, heroIds: readonly string[]): RunState {
  if (!state.levelId || heroIds.length === 0) {
    return state;
  }
  return {
    ...state,
    phase: 'battle',
    progress: {
      ...state.progress,
      selectedHeroIds: [...heroIds],
    },
    settleTitle: null,
    smithOffer: false,
  };
}

/** 败结算。进度、等级、木材、矿石保持进入结算前的值。 */
export function loseBattle(state: RunState): RunState {
  const level = getCampaignLevel(state.levelId);
  const flow = resolveDefeatFlow(state.progress, level);
  return {
    ...state,
    phase: 'settleLose',
    settleTitle: flow.settleTitle,
    smithOffer: flow.openBlacksmith,
    progress: {
      mainlineStage: flow.mainlineStage,
      level: flow.level,
      wood: flow.wood,
      ore: flow.ore,
      firstDefeatBlacksmithUsed: flow.firstDefeatBlacksmithUsed,
      unlockedHeroIds: state.progress.unlockedHeroIds,
      selectedHeroIds: state.progress.selectedHeroIds,
    },
  };
}

export function winBattle(state: RunState): RunState {
  const level = getCampaignLevel(state.levelId);
  const stage = state.progress.mainlineStage;
  const mainlineStage = level && level.mainlineIndex >= stage ? level.mainlineIndex + 1 : stage;
  return {
    ...state,
    phase: 'settleWin',
    settleTitle: P0_SETTLE.titleWin,
    smithOffer: false,
    progress: {
      ...state.progress,
      mainlineStage,
    },
  };
}

export function openSmith(state: RunState): RunState {
  if (state.phase !== 'settleLose' && state.phase !== 'settleWin' && state.phase !== 'smith') {
    return state;
  }
  return {
    ...state,
    phase: 'smith',
  };
}

export function dismissSmith(state: RunState, retry: boolean): RunState {
  const progress = state.smithOffer ? withSmithOfferConsumed(state.progress) : state.progress;
  return {
    ...state,
    progress,
    phase: retry ? 'battle' : 'lobby',
    smithOffer: false,
    settleTitle: null,
  };
}

let current = createRun();

export function getRun(): RunState {
  return current;
}

export function resetRun(progress?: PlayerProgressSnapshot): RunState {
  current = createRun(progress);
  return current;
}

export function commitRun(next: RunState): RunState {
  current = next;
  return current;
}
