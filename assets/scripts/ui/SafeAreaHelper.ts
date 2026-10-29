import { UiTokens } from './UiTokens';

export interface SafeAreaInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** 微信/抖音胶囊与安全区；M0 提供合理默认 + 可注入 */
export class SafeAreaHelper {
  static resolve(insets?: Partial<SafeAreaInsets>): SafeAreaInsets {
    return {
      top: insets?.top ?? UiTokens.layout.safeTopDefault,
      bottom: insets?.bottom ?? UiTokens.layout.safeBottomDefault,
      left: insets?.left ?? 0,
      right: insets?.right ?? 0,
    };
  }

  /** 从 wx.getSystemInfoSync / tt.getSystemInfoSync 映射（运行时调用） */
  static fromMiniGameSystemInfo(info: {
    statusBarHeight?: number;
    safeArea?: { top?: number; bottom?: number; left?: number; right?: number };
    screenHeight?: number;
  }): SafeAreaInsets {
    const sa = info.safeArea;
    const screenH = info.screenHeight ?? UiTokens.layout.designHeight;
    const bottomInset = sa?.bottom != null ? Math.max(0, screenH - sa.bottom) : UiTokens.layout.safeBottomDefault;
    return {
      top: sa?.top ?? info.statusBarHeight ?? UiTokens.layout.safeTopDefault,
      bottom: bottomInset,
      left: sa?.left ?? 0,
      right: sa?.right ?? 0,
    };
  }
}
