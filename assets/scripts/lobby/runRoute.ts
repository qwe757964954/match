import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { createDefaultProgress } from '../platform/PlatformTypes';
import { readLocalSaveMirror, writeLocalSaveMirror } from '../platform/HttpCloudApi';
import { visualForLevel } from '../ui/levelNodeVisual';
import { P0_SETTLE } from '../ui/p0UiMap';
import { getCampaignLevel } from './campaignLevels';
import { giftHeroOnWin } from './giftHeroCard';
import { completeBarracksTutorial, completeShortCampBarracks, completeShortCampPalace, resolveWinFlow, type CampForceMode } from './campFlow';
import { resolveDefeatFlow, withSmithOfferConsumed } from './DefeatFlow';

export type RunPhase = 'lobby' | 'heroSelect' | 'battle' | 'settleLose' | 'settleWin' | 'smith';

export type LobbyLanding = 'adventure' | 'camp';

export interface RunState {
  phase: RunPhase;
  levelId: string | null;
  progress: PlayerProgressSnapshot;
  settleTitle: string | null;
  /** 本局失败触发了首败铁匠，关闭浮层时才记已用。 */
  smithOffer: boolean;
  /** 通关后强制进营地（兵营-only）。 */
  forceCamp: CampForceMode;
  /** 结算叙事文案（关 10 铁匠兑现等）。 */
  clearNarrative: string | null;
  /** 关 10 通关铁匠叙事标记（本局结算展示用）。 */
  smithNarrative: boolean;
  /** 进大厅落在哪一 Tab。强制访营会覆盖为营地；用完后清回冒险。 */
  lobbyLanding: LobbyLanding;
  /** 选将层关闭后回到大厅时，重新打开这关的出战简报。 */
  pendingLevelBriefId: string | null;
  /** 首次通关赠英雄：收下获得卡前先展示。 */
  pendingGiftHeroId: string | null;
}

export function createRun(progress: PlayerProgressSnapshot = createDefaultProgress()): RunState {
  return {
    phase: 'lobby',
    levelId: null,
    progress,
    settleTitle: null,
    smithOffer: false,
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
    lobbyLanding: 'adventure',
    pendingLevelBriefId: null,
    pendingGiftHeroId: null,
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
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
    pendingLevelBriefId: null,
    pendingGiftHeroId: null,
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
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
    pendingLevelBriefId: null,
    pendingGiftHeroId: null,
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
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
    progress: {
      ...state.progress,
      mainlineStage: flow.mainlineStage,
      level: flow.level,
      wood: flow.wood,
      ore: flow.ore,
      firstDefeatBlacksmithUsed: flow.firstDefeatBlacksmithUsed,
    },
    pendingGiftHeroId: null,
  };
}

export function winBattle(state: RunState): RunState {
  const level = getCampaignLevel(state.levelId);
  const pendingGiftHeroId = giftHeroOnWin(state.progress, level);
  const flow = resolveWinFlow(state.progress, level);
  return {
    ...state,
    phase: 'settleWin',
    settleTitle: P0_SETTLE.titleWin,
    smithOffer: false,
    forceCamp: flow.forceCamp,
    clearNarrative: flow.clearNarrative,
    smithNarrative: flow.smithNarrative,
    progress: flow.progress,
    pendingGiftHeroId,
  };
}

export function acceptGiftHero(state: RunState): RunState {
  if (!state.pendingGiftHeroId) {
    return state;
  }
  return {
    ...state,
    pendingGiftHeroId: null,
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
  const level = getCampaignLevel(state.levelId);
  const progress = state.smithOffer ? withSmithOfferConsumed(state.progress, level) : state.progress;
  return {
    ...state,
    progress,
    phase: retry ? 'battle' : 'lobby',
    smithOffer: false,
    settleTitle: null,
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
  };
}

/** 兵营-only：升完兵营，清强制访营，回冒险相位仍是 lobby（由壳切 Tab）。 */
export function finishBarracksTutorial(state: RunState): RunState {
  if (!state.progress.pendingBarracksOnly && state.progress.barracksTutorialDone) {
    return state;
  }
  return {
    ...state,
    phase: 'lobby',
    progress: completeBarracksTutorial(state.progress),
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
    settleTitle: null,
  };
}

export function finishShortCampBarracks(state: RunState): RunState {
  return {
    ...state,
    phase: 'lobby',
    progress: completeShortCampBarracks(state.progress),
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
    settleTitle: null,
  };
}

export function finishShortCampPalace(state: RunState): RunState {
  return {
    ...state,
    phase: 'lobby',
    progress: completeShortCampPalace(state.progress),
    forceCamp: null,
    clearNarrative: null,
    smithNarrative: false,
    settleTitle: null,
  };
}

/** 选将层点关闭：回大厅并带上当前关的出战简报，不要让玩家再点一次节点。 */
export function closeDeployToBrief(state: RunState): RunState {
  return {
    ...state,
    phase: 'lobby',
    lobbyLanding: 'adventure',
    pendingLevelBriefId: state.levelId,
  };
}

/** 大厅加载时取出并清掉待打开的出战简报。 */
export function consumePendingLevelBrief(state: RunState): { levelId: string | null; next: RunState } {
  return {
    levelId: state.pendingLevelBriefId,
    next: { ...state, pendingLevelBriefId: null },
  };
}

/** 下次进大厅落在营地或冒险。强制访营仍优先生效。 */
export function requestLobbyLanding(state: RunState, landing: LobbyLanding): RunState {
  return { ...state, lobbyLanding: landing };
}

/** 进大厅时的 Tab：强制访营、短回营或结算「回营地」落营地，其余走冒险。 */
export function resolveLobbyLanding(state: RunState): { tab: LobbyLanding; next: RunState } {
  const forced = state.progress.pendingBarracksOnly || !!state.progress.pendingShortCamp;
  const tab: LobbyLanding = forced || state.lobbyLanding === 'camp' ? 'camp' : 'adventure';
  return { tab, next: { ...state, lobbyLanding: 'adventure' } };
}

let current = createRun(readLocalSaveMirror()?.progress);
let onProgressChanged: ((next: RunState) => void) | undefined;

export function observeRunProgress(listener?: (next: RunState) => void): void {
  onProgressChanged = listener;
}

export function getRun(): RunState {
  return current;
}

export function resetRun(progress?: PlayerProgressSnapshot): RunState {
  current = createRun(progress);
  return current;
}

export function commitRun(next: RunState, reason?: 'barracksUpgrade'): RunState {
  const changed = current.progress !== next.progress;
  if (changed && reason === 'barracksUpgrade' && !onProgressChanged) {
    // Standalone playable builds have no account save listener.
    const previous = readLocalSaveMirror();
    writeLocalSaveMirror({ version: previous?.version ?? 1, updatedAt: Date.now(), progress: next.progress });
  }
  current = next;
  if (changed) onProgressChanged?.(next);
  return current;
}
