import { z } from 'zod';

/** Aligns with client CloudSavePayload + V2 barracks flags (product-locked). */
export const PlayerProgressSchema = z
  .object({
    level: z.number().finite(),
    wood: z.number().finite(),
    ore: z.number().finite(),
    mainlineStage: z.number().finite(),
    unlockedHeroIds: z.array(z.string()),
    selectedHeroIds: z.array(z.string()),
    barracksLevel: z.number().finite().optional(),
    barracksTutorialDone: z.boolean().optional(),
    pendingBarracksOnly: z.boolean().optional(),
    firstDefeatBlacksmithUsed: z.boolean(),
    smithNarrativeSeen: z.boolean().optional(),
    rune: z.number().finite().optional(),
    palaceLevel: z.number().finite().optional(),
    warehouseLit: z.boolean().optional(),
    pendingShortCamp: z.enum(['warehouse', 'palace']).nullable().optional(),
    pendingBarracksLevelUp: z.boolean().optional(),
    frostLordBlacksmithUsed: z.boolean().optional(),
    frostEnterSeen: z.boolean().optional(),
    /** Reserved for material-dungeon daily caps; not enforced in MVP. */
    dailyLimits: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const CloudSavePayloadSchema = z
  .object({
    version: z.number().int().positive(),
    updatedAt: z.number().finite().positive(),
    progress: PlayerProgressSchema,
    /** Optional client checksum; validated only if present (phase-2 deeper anti-cheat). */
    checksum: z.string().optional(),
  })
  .strict();

export type PlayerProgressSnapshot = z.infer<typeof PlayerProgressSchema>;
export type CloudSavePayload = z.infer<typeof CloudSavePayloadSchema>;

export type Platform = 'wechat' | 'douyin';

export interface AuthTokenClaims {
  openId: string;
  platform: Platform;
}
