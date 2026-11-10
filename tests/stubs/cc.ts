/** Vitest stub — BoardModel 单测不加载 Cocos 运行时 */
export const _decorator = {
  ccclass: () => (ctor: unknown) => ctor,
  property: () => () => undefined,
};

export class Component {
  node = new Node();
  scheduleOnce(_callback: () => void, _delay?: number): void {}
  getComponent(_type: unknown): null { return null; }
  addComponent(_type: unknown): unknown { return new AudioSource(); }
}
export class EventTouch {
  getUILocation(): { x: number; y: number } { return { x: 0, y: 0 }; }
}
export class Node {
  static EventType = { TOUCH_START: 'touch-start', TOUCH_MOVE: 'touch-move', TOUCH_END: 'touch-end', TOUCH_CANCEL: 'touch-cancel' };
  name = '';
  active = true;
  parent: Node | null = null;
  children: Node[] = [];
  setSiblingIndex(_index: number): void {}
  addChild(child: Node): void {
    child.parent = this;
    this.children.push(child);
  }
  removeFromParent(): void {
    if (!this.parent) {
      return;
    }
    this.parent.children = this.parent.children.filter((node) => node !== this);
    this.parent = null;
  }
  destroyed = false;
  destroy(): void {
    this.removeFromParent();
    this.active = false;
    this.destroyed = true;
  }
  getChildByName(name: string): Node | null {
    return this.children.find((node) => node.name === name) ?? null;
  }
  getComponent(_type: unknown): null {
    return null;
  }
  addComponent(_type: unknown): UITransform {
    return new UITransform();
  }
  on(_type: string, _handler: () => void): void {}
  off(_type: string): void {}
}
export class Prefab {}
export function instantiate(_prefab: Prefab): Node {
  return new Node();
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

export class AudioClip {}
export class AudioSource {
  playOnAwake = false;
  volume = 1;
  clip: AudioClip | null = null;
  play(): void {}
  stop(): void {}
}
export const assetManager = {
  loadAny: (_uuid: unknown, cb: (err: Error | null, asset: unknown) => void) => cb(null, new AudioClip()),
  loadBundle: (_name: string, cb: (err: Error | null, bundle: unknown) => void) => cb(null, {
    load: (_path: string, _type: unknown, done: (err: Error | null, asset: unknown) => void) => done(null, new Prefab()),
  }),
};
export class UIOpacity {
  opacity = 255;
}
export class Tween {
  static stopAllByTarget(_t: unknown): void {}
}
export function tween(_target: unknown): {
  to: (..._args: unknown[]) => ReturnType<typeof tween>;
  delay: (..._args: unknown[]) => ReturnType<typeof tween>;
  call: (..._args: unknown[]) => ReturnType<typeof tween>;
  start: () => void;
} {
  const api = {
    to: () => api,
    delay: () => api,
    call: () => api,
    start: () => undefined,
  };
  return api;
}
export function isValid(obj: unknown, _deep?: boolean): boolean {
  if (!obj) {
    return false;
  }
  if (typeof obj === 'object' && obj !== null && 'destroyed' in obj) {
    return (obj as { destroyed?: boolean }).destroyed !== true;
  }
  return true;
}
