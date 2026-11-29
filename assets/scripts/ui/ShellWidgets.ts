import { Color, Label, Node, Sprite, SpriteFrame, UITransform, Vec3, isValid } from 'cc';
import spriteIndex from './p0SpriteIndex.json';
import { UiTokens } from './UiTokens';

type SpriteEntry = { width: number; height: number };

const SIZES = spriteIndex as Record<string, SpriteEntry>;

export type SpriteLibrary = Map<string, SpriteFrame>;

export function captureSpriteLibrary(refRoot: Node | null): SpriteLibrary {
  const library: SpriteLibrary = new Map();
  if (!refRoot) {
    return library;
  }
  for (const child of refRoot.children) {
    const frame = child.getComponent(Sprite)?.spriteFrame ?? null;
    if (frame) {
      library.set(child.name, frame);
    }
  }
  return library;
}

export function spriteSize(file: string): { width: number; height: number } {
  return SIZES[file] ?? { width: 64, height: 64 };
}

export function ensureNode(parent: Node, name: string, x: number, y: number, w: number, h: number): Node {
  let node = parent.getChildByName(name);
  if (!node) {
    node = new Node(name);
    node.active = true;
    if (typeof parent.layer === 'number') {
      node.layer = parent.layer;
    }
    parent.addChild(node);
  }
  node.setPosition(new Vec3(x, y, 0));
  const ui = node.getComponent(UITransform) ?? node.addComponent(UITransform);
  ui.setContentSize(w, h);
  return node;
}

/** 场景销毁中途 parent.children 可能已是 null，避免 getChildByName 抛错。 */
export function childByName(parent: Node | null | undefined, name: string): Node | null {
  if (!parent || !isValid(parent, true) || !parent.children) {
    return null;
  }
  const child = parent.getChildByName(name);
  return isValid(child, true) ? child : null;
}

/** 纯色块。不挂贴图文件，调用方场景里用引擎白图 + tint。 */
export function tintBlock(node: Node | null, hex: string, w: number, h: number): void {
  if (!node) {
    return;
  }
  const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite);
  sprite.type = 0;
  sprite.sizeMode = 0;
  sprite.color = new Color().fromHEX(hex);
  const ui = node.getComponent(UITransform) ?? node.addComponent(UITransform);
  ui.setContentSize(w, h);
}

export function applySpriteBox(node: Node | null, file: string, library: SpriteLibrary, w: number, h: number): void {
  applySprite(node, file, library);
  node?.getComponent(UITransform)?.setContentSize(w, h);
}

export function applySprite(node: Node | null, file: string, library: SpriteLibrary): void {
  if (!node) {
    return;
  }
  const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite);
  sprite.type = 0;
  sprite.sizeMode = 0;
  const frame = library.get(file);
  if (frame) {
    sprite.spriteFrame = frame;
  }
  const size = spriteSize(file);
  const ui = node.getComponent(UITransform) ?? node.addComponent(UITransform);
  ui.setContentSize(size.width, size.height);
}

export function ensureLabel(parent: Node, name: string, text: string, x: number, y: number, size = 20): Label {
  const node = ensureNode(parent, name, x, y, 280, size + 8);
  const label = node.getComponent(Label) ?? node.addComponent(Label);
  label.string = text;
  label.fontSize = size;
  label.lineHeight = size + 6;
  label.color = new Color().fromHEX(UiTokens.text.primary);
  label.horizontalAlign = 1;
  label.verticalAlign = 1;
  label.overflow = 1;
  label.enableWrapText = true;
  return label;
}

export function bindTap(node: Node | null, handler: () => void): void {
  if (!node || !isValid(node, true) || node.active === false) {
    return;
  }
  const ui = node.getComponent(UITransform) ?? node.addComponent(UITransform);
  const width = ui.contentSize?.width ?? 0;
  const height = ui.contentSize?.height ?? 0;
  if (width < 1 || height < 1) {
    ui.setContentSize(96, 48);
  }
  node.off(Node.EventType.TOUCH_END);
  node.on(Node.EventType.TOUCH_END, handler);
}

export function unbindTap(node: Node | null): void {
  if (!node || !isValid(node, true)) {
    return;
  }
  node.off(Node.EventType.TOUCH_END);
}
