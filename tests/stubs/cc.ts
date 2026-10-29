/** Vitest stub — BoardModel 单测不加载 Cocos 运行时 */
export const _decorator = {
  ccclass: () => (ctor: unknown) => ctor,
  property: () => () => undefined,
};

export class Component {}
export class Node {
  static EventType = { TOUCH_END: 'touch-end' };
  setSiblingIndex(_index: number): void {}
}
export class Label {}
export class SpriteFrame {}
export class Sprite {}
export class Color {
  fromHEX(_hex: string): this {
    return this;
  }
}
export class UITransform {
  setContentSize(_w: number, _h: number): void {}
}
export class Vec3 {
  constructor(public x = 0, public y = 0, public z = 0) {}
}
export const director = { loadScene: (_name: string) => undefined };
export const game = { frameRate: 60 };
