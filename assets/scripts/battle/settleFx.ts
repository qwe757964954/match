export type SettleOutcome = 'win' | 'lose';

export const SETTLE_FX_FILES = {
  win: 'fx_settle_win.png',
  lose: 'fx_settle_lose.png',
  panelGlow: 'fx_settle_panel_glow.png',
} as const;

export const SETTLE_FX_DURATION = {
  banner: 0.35,
} as const;

export const SETTLE_FX_SCALE = {
  banner: { from: 0.85, to: 1.05 },
} as const;

export const SETTLE_FX_SIZE = {
  banner: { width: 720, height: 200 },
  glow: { width: 640, height: 720 },
} as const;

export function settleBannerFile(outcome: SettleOutcome): string {
  return outcome === 'lose' ? SETTLE_FX_FILES.lose : SETTLE_FX_FILES.win;
}
