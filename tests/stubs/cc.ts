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
  name: string;
  active = true;
  layer = 0;
  parent: Node | null = null;
  children: Node[] = [];
  position = new Vec3();
  scale = new Vec3(1, 1, 1);
  setScale(value: Vec3): void { this.scale = value; }
  private components: unknown[] = [];
  private listeners = new Map<string, Array<() => void>>();

  constructor(name = '') {
    this.name = name;
  }

  getChildByName(name: string): Node | null {
    return this.children.find((child) => child.name === name) ?? null;
  }

  addChild(child: Node): void {
    child.parent = this;
    this.children.push(child);
  }

  setPosition(pos: Vec3): void {
    this.position = pos;
  }

  setSiblingIndex(_index: number): void {}
  getSiblingIndex(): number { return this.parent?.children.indexOf(this) ?? 0; }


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

  getComponent<T>(type: new (...args: never[]) => T): T | null {
    return (this.components.find((comp) => comp instanceof type) as T | undefined) ?? null;
  }

  addComponent<T>(type: new () => T): T {
    const created = new type();
    if (typeof created === 'object' && created !== null && 'node' in created) {
      (created as { node: Node }).node = this;
    }
    this.components.push(created);
    return created;
  }

  on(type: string, handler: () => void): void {
    if (this.destroyed) {
      throw new TypeError("Cannot read properties of null (reading 'on')");
    }
    const list = this.listeners.get(type) ?? [];
    list.push(handler);
    this.listeners.set(type, list);
  }

  off(type: string): void {
    if (this.destroyed) {
      throw new TypeError("Cannot read properties of null (reading 'off')");
    }
    this.listeners.delete(type);
  }

  emit(type: string): void {
    const list = this.listeners.get(type);
    if (!list) {
      return;
    }
    for (const handler of [...list]) {
      handler();
    }
  }
}
export class Prefab {}
export function instantiate(_prefab: Prefab): Node {
  return new Node();
}
export class Label {
  string = '';
  fontSize = 0;
  lineHeight = 0;
  color: Color | null = null;
  horizontalAlign = 0;
  verticalAlign = 0;
  overflow = 0;
  enableWrapText = false;
  node: Node | null = null;
}
export class SpriteFrame {
  name = '';
}
export class Sprite {
  fillCenter = { set: (_x: number, _y: number) => undefined };
  type = 0;
  sizeMode = 0;
  spriteFrame: SpriteFrame | null = null;
  color: Color | null = null;
}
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
  hitTest: (_screenPoint?: unknown, _windowId?: number) => boolean = () => true;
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

export const resources = {
  load: (
    _path: string,
    typeOrCb: unknown,
    maybeCb?: (err: Error | null, asset: SpriteFrame) => void,
  ) => {
    const cb = !maybeCb && typeof typeOrCb === 'function' ? (typeOrCb as (err: Error | null, asset: SpriteFrame) => void) : maybeCb;
    cb?.(null, new SpriteFrame());
  },
  loadDir: (
    _path: string,
    typeOrCb: unknown,
    maybeCb?: (err: Error | null, assets: SpriteFrame[]) => void,
  ) => {
    const cb = !maybeCb && typeof typeOrCb === 'function' ? (typeOrCb as (err: Error | null, assets: SpriteFrame[]) => void) : maybeCb;
    cb?.(null, []);
  },
};
