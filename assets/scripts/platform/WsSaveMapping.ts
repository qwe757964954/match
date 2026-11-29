import type { StoredCloudSave } from './PlatformTypes';
import type { CloudSave } from './WsSchema';
import { fromUInt64, toUInt64 } from './WsCodec';

export function encodeSave({ version, updatedAt, checksum, progress }: StoredCloudSave): CloudSave {
  return {
    version,
    updated_at_ms: toUInt64(updatedAt),
    checksum,
    progress: {
      level: progress.level,
      wood: progress.wood,
      ore: progress.ore,
      mainline_stage: progress.mainlineStage,
      unlocked_hero_ids: progress.unlockedHeroIds,
      selected_hero_ids: progress.selectedHeroIds,
      first_defeat_blacksmith_used: progress.firstDefeatBlacksmithUsed,
      barracks_level: progress.barracksLevel,
      barracks_tutorial_done: progress.barracksTutorialDone,
      pending_barracks_only: progress.pendingBarracksOnly,
      smith_narrative_seen: progress.smithNarrativeSeen,
      rune: progress.rune,
      palace_level: progress.palaceLevel,
      warehouse_lit: progress.warehouseLit,
      pending_short_camp: progress.pendingShortCamp === null ? '' : progress.pendingShortCamp,
      pending_barracks_level_up: progress.pendingBarracksLevelUp,
      frost_lord_blacksmith_used: progress.frostLordBlacksmithUsed,
      frost_enter_seen: progress.frostEnterSeen,
      daily_limits_json: progress.dailyLimits === undefined ? undefined : JSON.stringify(progress.dailyLimits),
    },
  };
}

export function decodeSave(save?: CloudSave): StoredCloudSave {
  const progress = save?.progress;
  if (!progress || !save.version || progress.first_defeat_blacksmith_used === undefined) {
    throw new RangeError('missing save fields');
  }
  const level = progress.level ?? 0;
  const mainlineStage = progress.mainline_stage ?? 0;
  const wood = progress.wood ?? 0;
  const ore = progress.ore ?? 0;
  const unlockedHeroIds = progress.unlocked_hero_ids ?? [];
  const selectedHeroIds = progress.selected_hero_ids ?? [];
  const validIds = (ids: string[]) => ids.length <= 64 && ids.every(id => id.length >= 1 && id.length <= 64);
  if (level > 9999 || mainlineStage > 9999 || wood > 1e9 || ore > 1e9 ||
      (progress.barracks_level ?? 0) > 99 || (save.checksum?.length ?? 0) > 256 ||
      !validIds(unlockedHeroIds) || !validIds(selectedHeroIds)) throw new RangeError('save limits exceeded');

  const shortCamp = progress.pending_short_camp;
  if (shortCamp !== undefined && shortCamp !== '' && shortCamp !== 'warehouse' && shortCamp !== 'palace') {
    throw new RangeError('invalid camp state');
  }
  const daily = progress.daily_limits_json;
  const dailyLimits: unknown = daily === undefined ? undefined : JSON.parse(daily);
  if (daily !== undefined && (!dailyLimits || typeof dailyLimits !== 'object' || Array.isArray(dailyLimits))) {
    throw new RangeError('invalid daily limits');
  }
  return {
    version: save.version,
    updatedAt: fromUInt64(save.updated_at_ms),
    ...(save.checksum !== undefined && { checksum: save.checksum }),
    progress: {
      level, wood, ore, mainlineStage, unlockedHeroIds, selectedHeroIds,
      firstDefeatBlacksmithUsed: progress.first_defeat_blacksmith_used,
      ...(progress.barracks_level !== undefined && { barracksLevel: progress.barracks_level }),
      ...(progress.barracks_tutorial_done !== undefined && { barracksTutorialDone: progress.barracks_tutorial_done }),
      ...(progress.pending_barracks_only !== undefined && { pendingBarracksOnly: progress.pending_barracks_only }),
      ...(progress.smith_narrative_seen !== undefined && { smithNarrativeSeen: progress.smith_narrative_seen }),
      ...(progress.rune !== undefined && { rune: progress.rune }),
      ...(progress.palace_level !== undefined && { palaceLevel: progress.palace_level }),
      ...(progress.warehouse_lit !== undefined && { warehouseLit: progress.warehouse_lit }),
      ...(shortCamp !== undefined && { pendingShortCamp: shortCamp || null }),
      ...(progress.pending_barracks_level_up !== undefined && { pendingBarracksLevelUp: progress.pending_barracks_level_up }),
      ...(progress.frost_lord_blacksmith_used !== undefined && { frostLordBlacksmithUsed: progress.frost_lord_blacksmith_used }),
      ...(progress.frost_enter_seen !== undefined && { frostEnterSeen: progress.frost_enter_seen }),
      ...(daily !== undefined && { dailyLimits: dailyLimits as Record<string, unknown> }),
    },
  };
}
