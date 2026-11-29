/** P0 切图挂点。文件名与 assets/resources/textures/ui 一致，不含关卡数值。 */

export const P0_HEADER_RESOURCES = [
  { id: 'level', icon: 'icon_res_level.png', caption: '等级' },
  { id: 'wood', icon: 'icon_res_wood.png', caption: '木材' },
  { id: 'ore', icon: 'icon_res_ore.png', caption: '矿石' },
] as const;

export const P0_PILL_BG = 'ui_pill_res_bg.png';

/** 营地主界面 HUD（DELIVER_CAMP_MAIN）：标题/出战已烤字，壳侧勿叠 Label。 */
export const P0_CAMP_MAIN = {
  title: 'ui_title_camp.png',
  battle: 'ui_btn_battle.png',
  battlePressed: 'ui_btn_battle_pressed.png',
  battleDisabled: 'ui_btn_battle_disabled.png',
  tabBarBg: 'ui_tab_bar_bg.png',
  tabSelected: 'ui_tab_selected.png',
  deploy: 'ui_btn_camp_deploy.png',
  lockGlow: 'icon_lock_glow.png',
  bldLabelBg: 'ui_bld_label_bg.png',
  bldUnlockHint: 'ui_bld_unlock_hint.png',
} as const;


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

/** 半身/立绘。文件在 assets/resources/textures/ui。 */
export const P0_PORTRAIT: Record<string, string> = {
  jinrui: 'portrait_jinrui.png',
  shuangling: 'portrait_shuangling.png',
  yanren: 'portrait_yanren.png',
};

/** HUD 半身裁切。 */
export const P0_BUST: Record<string, string> = {
  jinrui: 'bust_jinrui.png',
  shuangling: 'bust_shuangling.png',
  yanren: 'bust_yanren.png',
  fengxing: 'bust_fengxing.png',
  shuangyu: 'bust_shuangyu.png',
};

/** 8 英雄圆头像；无半身时禁空框占位。 */
export const P0_AVATAR: Record<string, string> = {
  jinrui: 'avatar_jinrui.png',
  yanren: 'avatar_yanren.png',
  shuangling: 'avatar_shuangling.png',
  shuangyu: 'avatar_shuangyu.png',
  fengxing: 'avatar_fengxing.png',
  langge: 'avatar_langge.png',
  yaoguang: 'avatar_yaoguang.png',
  yingren: 'avatar_yingren.png',
};

export const P0_BATTLE_BG = 'bg_battle.jpg';
export const P0_HERO_SELECT_BG = 'bg_hero_select.jpg';
export const P0_SETTLE_BG = 'bg_settle.jpg';

/** 表里的 id（如 yingren_blade）对到切图键（yingren）。 */
export function heroArtKey(heroId: string): string {
  if (heroId in P0_AVATAR || heroId in P0_PORTRAIT || heroId in P0_BUST) {
    return heroId;
  }
  const short = heroId.replace(/_blade$/, '');
  if (short in P0_AVATAR || short in P0_PORTRAIT || short in P0_BUST) {
    return short;
  }
  return 'jinrui';
}

/** 英雄 Tab 本轮只用头像，避免没立绘的人空框。 */
export function heroAvatarFace(heroId: string): string {
  const key = heroArtKey(heroId);
  return P0_AVATAR[key] ?? P0_AVATAR.jinrui;
}

/** 对局 HUD：bust > portrait > avatar。 */
export function heroHudFace(heroId: string): string {
  const key = heroArtKey(heroId);
  return P0_BUST[key] ?? P0_PORTRAIT[key] ?? P0_AVATAR[key] ?? P0_AVATAR.jinrui;
}

/** 选人/结算：portrait > avatar。 */
export function heroSelectFace(heroId: string): string {
  const key = heroArtKey(heroId);
  return P0_PORTRAIT[key] ?? P0_AVATAR[key] ?? P0_AVATAR.jinrui;
}

export const P0_SMITH = {
  panel: 'ui_panel_smith.png',
  go: 'ui_btn_smith_go.png',
  skip: 'ui_btn_smith_skip.png',
  /**
   * 营地关闭钮。暂用无字 ui_btn_secondary。
   * 美术补 ui_btn_smith_close.png（560×64，烤字「关闭」）后只改这一项。
   */
  campClose: 'ui_btn_secondary.png',
  buffExtraStep: 'icon_buff_extra_step.png',
  buffStartBomb: 'icon_buff_start_bomb.png',
} as const;

/** 营地关闭钮叠字。换成烤字 ui_btn_smith_close 时改为 ''，避免叠在烤字上。 */
export const P0_SMITH_CAMP_CLOSE_CAPTION: string = '关闭';

export const P0_BATTLE_OBJECTIVE = {
  plate: 'ui_hud_objective.png', fill: 'ui_hud_objective_fill.png',
} as const;

export const P0_SKILL_RING = {
  track: 'ui_skill_ring_track.png', fill: 'ui_skill_ring_fill.png', ready: 'ui_skill_ring_ready.png',
} as const;

export const P0_BATTLE_BTNS = {
  pause: 'ui_btn_pause.png',
  pausePressed: 'ui_btn_pause_pressed.png',
  pauseDisabled: 'ui_btn_pause_disabled.png',
  skill: 'ui_btn_skill.png',
} as const;

/** 无字九宫胶囊（中段可拉）；语义钮已烤字时优先用专用皮。 */
export const P0_BTN_SKIN = {
  primary: 'ui_btn_primary.png',
  primaryPressed: 'ui_btn_primary_pressed.png',
  primaryDisabled: 'ui_btn_primary_disabled.png',
  secondary: 'ui_btn_secondary.png',
  secondaryPressed: 'ui_btn_secondary_pressed.png',
  secondaryDisabled: 'ui_btn_secondary_disabled.png',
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
  retry: 'ui_btn_retry.png',
  collectFlameHint: 'ui_hint_collect_flame.png',
} as const;

export const P0_LEVEL_NODES = {
  locked: 'ui_level_node_locked.png',
  current: 'ui_level_node_current.png',
  cleared: 'ui_level_node_cleared.png',
  boss: 'ui_level_node_boss.png',
} as const;

export const P0_LEVEL_NUM_PLATE = 'ui_level_num_plate.png';

export const P0_LEVEL_NUM_PLATES = {
  locked: 'ui_level_num_plate_locked.png',
  current: 'ui_level_num_plate_current.png',
  cleared: 'ui_level_num_plate_cleared.png',
} as const;

export const P0_LEVEL_STARS_1 = 'ui_level_stars_1.png';

export const P0_LEVEL_STARS_SIZE = [72, 24] as const;

export const P0_LEVEL_BRIEF = {
  panel: 'ui_panel_level_brief.png',
  close: 'ui_btn_brief_close.png',
  badge: 'ui_brief_badge.png',
  divider: 'ui_brief_divider.png',
  movesIcon: 'icon_brief_moves.png',
  partyIcon: 'icon_brief_party.png',
} as const;

export const P0_GOAL_ICONS = {
  flame: 'icon_goal_flame.png',
  ice: 'icon_goal_ice.png',
  clear: 'icon_goal_clear.png',
  boss: 'icon_goal_boss.png',
} as const;

export const P0_TOAST_UNLOCK = 'ui_toast_unlock.png';

export const P0_DEPLOY_LAYER = {
  panel: 'ui_panel_deploy.png',
  slot: 'ui_deploy_slot.png',
  well: 'ui_deploy_slot_well.png',
  recommend: 'ui_deploy_slot_recommend.png',
  star: 'icon_deploy_recommend.png',
  pick: 'ui_deploy_pick.png',
  pickOn: 'ui_deploy_pick_on.png',
  check: 'icon_deploy_check.png',
  confirm: 'ui_btn_deploy_confirm.png',
} as const;


export const P0_GIFT_HERO = {
  panel: 'ui_panel_gift_hero.png',
  title: 'ui_title_hero_obtain.png',
  accept: 'ui_btn_gift_accept.png',
} as const;

export const P0_SKILL_ICONS: Record<string, string> = {
  jinrui: 'icon_skill_jinrui.png',
  langge: 'icon_skill_langge.png',
  yaoguang: 'icon_skill_yaoguang.png',
  yanren: 'icon_skill_yanren.png',
  yingren: 'icon_skill_yingren.png',
  shuangling: 'icon_skill_shuangling.png',
  fengxing: 'icon_skill_fengxing.png',
  shuangyu: 'icon_skill_shuangyu.png',
};

export const P0_CHAPTER_TITLE_PLATE = 'ui_chapter_title_plate.png';
export const P0_FROST_TITLE_PLATE = 'ui_chapter_title_frost.png';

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
  Object.values(P0_BUST).forEach((file) => files.add(file));
  Object.values(P0_AVATAR).forEach((file) => files.add(file));
  Object.values(P0_SMITH).forEach((file) => files.add(file));
  Object.values(P0_SETTLE).forEach((file) => files.add(file));
  Object.values(P0_BATTLE_BTNS).forEach((file) => files.add(file));
  Object.values(P0_BTN_SKIN).forEach((file) => files.add(file));
  Object.values(P0_LEVEL_NODES).forEach((file) => files.add(file));
  files.add(P0_LEVEL_NUM_PLATE);
  Object.values(P0_LEVEL_NUM_PLATES).forEach((file) => files.add(file));
  files.add(P0_LEVEL_STARS_1);
  Object.values(P0_LEVEL_BRIEF).forEach((file) => files.add(file));
  Object.values(P0_GOAL_ICONS).forEach((file) => files.add(file));
  files.add(P0_TOAST_UNLOCK);
  Object.values(P0_DEPLOY_LAYER).forEach((file) => files.add(file));
  Object.values(P0_CAMP_MAIN).forEach((file) => files.add(file));
  Object.values(P0_GIFT_HERO).forEach((file) => files.add(file));
  Object.values(P0_SKILL_ICONS).forEach((file) => files.add(file));
  Object.values(P0_BATTLE_OBJECTIVE).forEach((file) => files.add(file));
  Object.values(P0_SKILL_RING).forEach((file) => files.add(file));
  files.add(P0_CHAPTER_TITLE_PLATE);
  files.add(P0_FROST_TITLE_PLATE);
  return [...files].sort();
}
