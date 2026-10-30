export type PlatformKind = 'wechat' | 'douyin' | 'editor';

export interface PlatformUser {
  openId: string;
  nickName?: string;
  avatarUrl?: string;
}

export interface SharePayload {
  title: string;
  imageUrl?: string;
  query?: string;
}

export interface CloudSavePayload {
  version: number;
  updatedAt: number;
  progress: PlayerProgressSnapshot;
}

export interface PlayerProgressSnapshot {
  level: number;
  wood: number;
  ore: number;
  unlockedHeroIds: string[];
  selectedHeroIds: string[];
  mainlineStage: number;
  firstDefeatBlacksmithUsed: boolean;
  /** 兵营等级；关 3 强制引导升到至少 1。 */
  barracksLevel: number;
  /** 关 3 兵营-only 引导已完成。 */
  barracksTutorialDone: boolean;
  /** 通关 main_03 后待做的兵营-only 强制访营。 */
  pendingBarracksOnly: boolean;
  /** 关 10 通关铁匠兑现叙事已播。 */
  smithNarrativeSeen: boolean;
}

export interface ConfigVersionResult {
  configVersion: number;
  forceUpdate?: boolean;
}

export interface PlatformAdapter {
  readonly kind: PlatformKind;
  login(): Promise<PlatformUser>;
  loadCloud(): Promise<CloudSavePayload | null>;
  saveCloud(payload: CloudSavePayload): Promise<void>;
  share(payload: SharePayload): Promise<boolean>;
  vibrateShort?(): void;
  getLaunchQuery(): Record<string, string>;
  /** MVP：GET /v1/config/version；失败返回 null。 */
  fetchConfigVersion?(): Promise<ConfigVersionResult | null>;
}

export const SAVE_STORAGE_KEY = 'hero_camp_match3_save_v1';

export function createDefaultProgress(): PlayerProgressSnapshot {
  return {
    level: 8,
    wood: 1200,
    ore: 340,
    unlockedHeroIds: ['jinrui'],
    selectedHeroIds: [],
    mainlineStage: 1,
    firstDefeatBlacksmithUsed: false,
    barracksLevel: 0,
    barracksTutorialDone: false,
    pendingBarracksOnly: false,
    smithNarrativeSeen: false,
  };
}
