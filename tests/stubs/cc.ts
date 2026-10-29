/** Vitest stub — BoardModel 单测不加载 Cocos 运行时 */
export const _decorator = {
  ccclass: () => (ctor: unknown) => ctor,
  property: () => () => undefined,
};

export class Component {}
export class Node {
  static EventType = { TOUCH_END: 'touch-end' };
  active = true;
  setSiblingIndex(_index: number): void {}
  getComponent(_type: unknown): null {
    return null;
  }
  addComponent(_type: unknown): UITransform {
    return new UITransform();
  }
  on(_type: string, _handler: () => void): void {}
  off(_type: string): void {}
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
  contentSize = { width: 0, height: 0 };
  setContentSize(w: number, h: number): void {
    this.contentSize.width = w;
    this.contentSize.height = h;
  }
}
export class Vec3 {
  constructor(public x = 0, public y = 0, public z = 0) {}
}
const frameTasks: Array<() => void> = [];

export class Director {
  static EVENT_END_FRAME = 'director-end-frame';
}

export const director = {
  loadScene: (_name: string) => undefined,
  once: (_event: string, callback: () => void) => {
    frameTasks.push(callback);
  },
};

export function flushDirectorFrame(): void {
  const tasks = frameTasks.splice(0);
  tasks.forEach((callback) => callback());
}

export const game = { frameRate: 60 };
