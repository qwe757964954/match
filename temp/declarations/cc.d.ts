/** 占位：Creator 打开工程后会覆盖/扩充 cc 类型声明 */
declare module 'cc' {
  export const _decorator: {
    ccclass: (name?: string) => ClassDecorator;
    property: (options?: unknown) => PropertyDecorator;
  };
  export class Component {
    node: Node;
    onLoad?(): void | Promise<void>;
  }
  export class Node {
    name: string;
    active: boolean;
    children: Node[];
    setPosition(v: Vec3): void;
    on(type: string, cb: () => void): void;
    getComponent<T>(ctor: new () => T): T | null;
    addComponent<T>(ctor: new () => T): T;
  }
  export class Label {
    string: string;
    fontSize: number;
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
