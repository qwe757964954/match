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

type OptionalCampField = 'barracksLevel' | 'barracksTutorialDone' | 'pendingBarracksOnly' | 'smithNarrativeSeen';

export interface CloudSavePayload<Progress = PlayerProgressSnapshot> {
  version: number;
  updatedAt: number;
  checksum?: string;
  progress: Progress;
}

export type StoredCloudSave = CloudSavePayload<
  Omit<PlayerProgressSnapshot, OptionalCampField> & Partial<Pick<PlayerProgressSnapshot, OptionalCampField>>
>;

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
  /** 符文库存；源表未给掉落数量，默认 0，不编造。 */
  rune?: number;
  /** 主殿等级；通关第 20 关点亮/升 1 级。 */
  palaceLevel?: number;
  /** 通关第 15 关后仓库已点亮，可进轻量页。 */
  warehouseLit?: boolean;
  /** 第 15 / 20 关短回营：点亮仓库或主殿期间先留在营地。 */
  pendingShortCamp?: 'warehouse' | 'palace' | null;
  /** 第 15 关短回营：引导再升兵营 1 级（点击，不自动）。 */
  pendingBarracksLevelUp?: boolean;
  /** 第 20 关霜原领主首败免费铁匠已用，与第 10 关额度分开。 */
  frostLordBlacksmithUsed?: boolean;
  /** 通关第 10 关后第一次看见霜原地图时已播过进章短切。 */
  frostEnterSeen?: boolean;
  dailyLimits?: Record<string, unknown>;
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
    rune: 0,
    palaceLevel: 0,
    warehouseLit: false,
    pendingShortCamp: null,
    pendingBarracksLevelUp: false,
    frostLordBlacksmithUsed: false,
    frostEnterSeen: false,
  };
}
