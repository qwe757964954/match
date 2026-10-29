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
}

export interface PlatformAdapter {
  readonly kind: PlatformKind;
  login(): Promise<PlatformUser>;
  loadCloud(): Promise<CloudSavePayload | null>;
  saveCloud(payload: CloudSavePayload): Promise<void>;
  share(payload: SharePayload): Promise<boolean>;
  vibrateShort?(): void;
  getLaunchQuery(): Record<string, string>;
}

export const SAVE_STORAGE_KEY = 'hero_camp_match3_save_v1';

export function createDefaultProgress(): PlayerProgressSnapshot {
  return {
    level: 8,
    wood: 1200,
    ore: 340,
    unlockedHeroIds: ['jinrui', 'yanren', 'shuangling', 'shuangyu', 'fengxing', 'langge', 'yaoguang'],
    selectedHeroIds: [],
    mainlineStage: 1,
    firstDefeatBlacksmithUsed: false,
  };
}
