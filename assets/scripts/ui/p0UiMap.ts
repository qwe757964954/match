/** P0 切图挂点。文件名与 assets/textures/ui 一致，不含关卡数值。 */

export const P0_HEADER_RESOURCES = [
  { id: 'level', icon: 'icon_res_level.png', caption: '等级' },
  { id: 'wood', icon: 'icon_res_wood.png', caption: '木材' },
  { id: 'ore', icon: 'icon_res_ore.png', caption: '矿石' },
] as const;

export const P0_PILL_BG = 'ui_pill_res_bg.png';

export const P0_TABS = {
  adventure: { on: 'ui_tab_adventure_on.png', off: 'ui_tab_adventure_off.png', caption: '冒险' },
  camp: { on: 'ui_tab_camp_on.png', off: 'ui_tab_camp_off.png', caption: '营地' },
  hero: { on: 'ui_tab_hero_on.png', off: 'ui_tab_hero_off.png', caption: '英雄' },
} as const;

export const P0_TAB_ORDER = ['adventure', 'camp', 'hero'] as const;

export const P0_HERO_CARDS = {
  normal: 'ui_card_hero_normal.png',
  selected: 'ui_card_hero_selected.png',
  locked: 'ui_card_hero_locked.png',
  lockIcon: 'icon_lock.png',
  confirm: 'ui_btn_confirm_deploy.png',
  confirmDisabled: 'ui_btn_confirm_deploy_disabled.png',
} as const;

export const P0_ELEMENT_BADGES = {
  fire: 'badge_element_fire.png',
  ice: 'badge_element_ice.png',
  wind: 'badge_element_wind.png',
  light: 'badge_element_light.png',
  dark: 'badge_element_dark.png',
} as const;

/** 对局头像。文件在 assets/textures/ui，和徽章同一套索引。 */
export const P0_PORTRAIT = {
  jinrui: 'portrait_jinrui.png',
} as const;

export const P0_SMITH = {
  panel: 'ui_panel_smith.png',
  go: 'ui_btn_smith_go.png',
  skip: 'ui_btn_smith_skip.png',
  buffExtraStep: 'icon_buff_extra_step.png',
  buffStartBomb: 'icon_buff_start_bomb.png',
} as const;

export const P0_SETTLE = {
  panel: 'ui_settle_panel.png',
  titleWin: 'ui_settle_title_win.png',
  titleLose: 'ui_settle_title_lose.png',
  dropExp: 'icon_drop_exp.png',
  dropShard: 'icon_drop_shard.png',
  dropWood: 'icon_drop_wood.png',
  dropOre: 'icon_drop_ore.png',
  nextLevel: 'ui_btn_next_level.png',
  toCamp: 'ui_btn_to_camp.png',
  toUpgrade: 'ui_btn_to_upgrade.png',
  collectFlameHint: 'ui_hint_collect_flame.png',
} as const;

export const P0_LEVEL_NODES = {
  locked: 'ui_level_node_locked.png',
  current: 'ui_level_node_current.png',
  cleared: 'ui_level_node_cleared.png',
  boss: 'ui_level_node_boss.png',
} as const;

export const P0_SPRITE_LIB_NODE = 'P0SpriteRefs';

export type LevelNodeVisual = keyof typeof P0_LEVEL_NODES;
export type HeroCardVisual = 'normal' | 'selected' | 'locked';
export type ElementBadge = keyof typeof P0_ELEMENT_BADGES;

export function levelNodeSprite(state: LevelNodeVisual): string {
  return P0_LEVEL_NODES[state];
}

export function heroCardSprite(state: HeroCardVisual): string {
  return P0_HERO_CARDS[state];
}

export function tabSprite(tab: keyof typeof P0_TABS, active: keyof typeof P0_TABS): string {
  const entry = P0_TABS[tab];
  return tab === active ? entry.on : entry.off;
}

/** 顶栏只允许等级 / 木材 / 矿石图标与胶囊底。 */
export function headerResourceFiles(): string[] {
  return [...P0_HEADER_RESOURCES.map((item) => item.icon), P0_PILL_BG];
}

export function allMountedP0Files(): string[] {
  const files = new Set<string>();
  headerResourceFiles().forEach((file) => files.add(file));
  Object.values(P0_TABS).forEach((tab) => {
    files.add(tab.on);
    files.add(tab.off);
  });
  Object.values(P0_HERO_CARDS).forEach((file) => files.add(file));
  Object.values(P0_ELEMENT_BADGES).forEach((file) => files.add(file));
  Object.values(P0_PORTRAIT).forEach((file) => files.add(file));
  Object.values(P0_SMITH).forEach((file) => files.add(file));
  Object.values(P0_SETTLE).forEach((file) => files.add(file));
  Object.values(P0_LEVEL_NODES).forEach((file) => files.add(file));
  return [...files].sort();
}
