export const SceneNames = {
  Lobby: 'Lobby',
  HeroSelect: 'HeroSelect',
  Battle: 'Battle',
} as const;

export type SceneName = (typeof SceneNames)[keyof typeof SceneNames];

/** 单场景 Main 下，三个界面所在的 Asset Bundle 与预制体。 */
export const ViewBundles: Record<SceneName, { bundle: string; prefab: string; persist: boolean }> = {
  Lobby: { bundle: 'lobby', prefab: 'LobbyView', persist: true },
  HeroSelect: { bundle: 'hero', prefab: 'HeroSelectView', persist: false },
  Battle: { bundle: 'battle', prefab: 'BattleView', persist: false },
};

export const MAIN_SCENE = 'Main';

export type LobbyTabId = 'adventure' | 'camp' | 'hero';
