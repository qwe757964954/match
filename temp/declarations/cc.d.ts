/** 占位：Creator 打开工程后会覆盖/扩充 cc 类型声明 */
declare module 'cc' {
  export const _decorator: {
    ccclass: (name?: string) => ClassDecorator;
    property: PropertyDecorator & ((options?: unknown) => PropertyDecorator);
  };
  export class Component {
    node: Node;
    onLoad?(): void | Promise<void>;
  }
  export class Node {
    name: string;
    active: boolean;
    parent: Node | null;
    children: Node[];
    constructor(name?: string);
    setPosition(v: Vec3): void;
    on(type: string, cb: () => void): void;
    getChildByName(name: string): Node | null;
    addChild(child: Node): void;
    setSiblingIndex(index: number): void;
    getComponent<T>(ctor: new (...args: any[]) => T): T | null;
    addComponent<T>(ctor: new (...args: any[]) => T): T;
    static EventType: { TOUCH_END: string };
  }
  export class Label {
    string: string;
    fontSize: number;
    lineHeight: number;
    color: Color;
    horizontalAlign: number;
    verticalAlign: number;
    overflow: number;
    enableWrapText: boolean;
  }
  export class SpriteFrame {}
  export class Sprite {
    spriteFrame: SpriteFrame | null;
    sizeMode: number;
    type: number;
    color: Color;
  }
  export class Color {
    fromHEX(hex: string): this;
  }
  export class UITransform {
    setContentSize(w: number, h: number): void;
  }
  export class Vec3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
  }
  export const director: { loadScene(name: string): void };
  export const game: { frameRate: number };
}
