/**
 * 木金壳 + 五系色 + 文案色（TECH-BRIEF / 效果图）
 */
export const UiTokens = {
  shell: {
    wood: '#C4A574',
    woodDark: '#6B4F2A',
    stone: '#A8A29E',
    cta: '#E8B84A',
    bg: '#F5EDE0',
    boardBg: '#EBE6DE',
  },
  text: {
    primary: '#3D3429',
    secondary: '#7A6F63',
    inverse: '#FFFFFF',
  },
  element: {
    fire: '#FF6B5B',
    ice: '#4EC6E8',
    wind: '#5ECF8A',
    light: '#FFE566',
    dark: '#7B6BE8',
  },
  layout: {
    designWidth: 720,
    designHeight: 1280,
    tabBarHeight: 112,
    headerHeight: 160,
    safeTopDefault: 88,
    safeBottomDefault: 34,
  },
  radius: {
    shell: 24,
    card: 20,
    tile: 12,
    pill: 999,
  },
} as const;

export type ElementKey = keyof typeof UiTokens.element;

export function elementColor(key: ElementKey): string {
  return UiTokens.element[key];
}
