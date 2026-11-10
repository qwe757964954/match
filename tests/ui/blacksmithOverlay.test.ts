import { afterEach, describe, expect, it } from 'vitest';
import { director, flushDirectorFrame, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { BlacksmithOverlay } from '../../assets/scripts/lobby/BlacksmithOverlay';
import { SceneNames } from '../../assets/scripts/lobby/SceneNames';
import layout from '../../assets/scripts/ui/p0Layout.json';
import { P0_BTN_SKIN, P0_SMITH, P0_SPRITE_LIB_NODE } from '../../assets/scripts/ui/p0UiMap';

const BUTTONS = ['Btn_SmithGo', 'Btn_SmithSkip', 'Btn_SmithClose'] as const;

function installLibrary(root: Node): Map<string, SpriteFrame> {
  const frames = new Map<string, SpriteFrame>();
  const refs = new Node(P0_SPRITE_LIB_NODE);
  root.addChild(refs);
  const files = [P0_SMITH.panel, P0_SMITH.go, P0_SMITH.skip, P0_SMITH.buffExtraStep, P0_SMITH.buffStartBomb, P0_BTN_SKIN.secondary];
  for (const file of files) {
    const ref = new Node(file);
    const sprite = ref.addComponent(Sprite);
    const frame = new SpriteFrame();
    sprite.spriteFrame = frame;
    frames.set(file, frame);
    refs.addChild(ref);
  }
  return frames;
}

function mountOverlay(): { overlay: BlacksmithOverlay; frames: Map<string, SpriteFrame> } {
  const root = new Node('Canvas');
  const frames = installLibrary(root);
  const overlay = new BlacksmithOverlay();
  root.addChild(overlay.node);
  return { overlay, frames };
}

function button(overlay: BlacksmithOverlay, name: string): Node | null {
  return overlay.node.getChildByName(name);
}

function activeButtons(overlay: BlacksmithOverlay): string[] {
  return BUTTONS.filter((name) => button(overlay, name)?.active === true);
}

function caption(node: Node | null): string {
  const cap = node?.getChildByName('Caption');
  if (!cap?.active) {
    return '';
  }
  return cap.getComponent(Label)?.string ?? '';
}

describe('blacksmith overlay camp close', () => {
  const originalLoad = director.loadScene;
  const loaded: string[] = [];

  afterEach(() => {
    director.loadScene = originalLoad;
    flushDirectorFrame();
    loaded.length = 0;
  });

  it('hides the gold button and shows only a secondary 关闭 control from the lobby', () => {
    director.loadScene = (name: string) => {
      loaded.push(name);
    };
    const { overlay, frames } = mountOverlay();
    overlay.showFromLobby();

    expect(button(overlay, 'Btn_SmithGo')?.active).toBe(false);
    expect(button(overlay, 'Btn_SmithSkip')?.active).toBe(false);
    expect(activeButtons(overlay)).toEqual(['Btn_SmithClose']);
    const close = button(overlay, 'Btn_SmithClose');
    expect(close?.getComponent(Sprite)?.spriteFrame).toBe(frames.get(P0_BTN_SKIN.secondary));
    expect(close?.getComponent(Sprite)?.spriteFrame).not.toBe(frames.get(P0_SMITH.go));
    expect(close?.getComponent(Sprite)?.spriteFrame).not.toBe(frames.get(P0_SMITH.skip));
    expect(caption(close)).toBe('关闭');
    expect(close?.position.x).toBe(layout.smith.skip[0]);
    expect(close?.position.y).toBe(layout.smith.skip[1]);
    expect(button(overlay, 'Btn_SmithGo')?.position.y).toBe(layout.smith.go[1]);
    expect(overlay.node.getComponent(UITransform)?.contentSize).toEqual({ width: 640, height: 520 });

    close?.emit(Node.EventType.TOUCH_END);
    expect(overlay.node.active).toBe(false);
    flushDirectorFrame();
    expect(loaded).toEqual([]);

    overlay.show();
    expect(activeButtons(overlay)).toEqual(['Btn_SmithGo', 'Btn_SmithSkip']);
    expect(button(overlay, 'Btn_SmithGo')?.getComponent(Sprite)?.spriteFrame).toBe(frames.get(P0_SMITH.go));
    expect(button(overlay, 'Btn_SmithSkip')?.getComponent(Sprite)?.spriteFrame).toBe(frames.get(P0_SMITH.skip));
    expect(caption(button(overlay, 'Btn_SmithGo'))).toBe('');
    expect(caption(button(overlay, 'Btn_SmithSkip'))).toBe('');
    expect(button(overlay, 'Btn_SmithClose')?.active).toBe(false);
  });

  it('keeps baked 确认 and 跳过 on defeat and pre-battle', () => {
    director.loadScene = (name: string) => {
      loaded.push(name);
    };
    const { overlay, frames } = mountOverlay();

    overlay.showFromDefeat();
    expect(activeButtons(overlay)).toEqual(['Btn_SmithGo', 'Btn_SmithSkip']);
    expect(button(overlay, 'Btn_SmithGo')?.getComponent(Sprite)?.spriteFrame).toBe(frames.get(P0_SMITH.go));
    expect(button(overlay, 'Btn_SmithSkip')?.getComponent(Sprite)?.spriteFrame).toBe(frames.get(P0_SMITH.skip));
    expect(caption(button(overlay, 'Btn_SmithGo'))).toBe('');
    expect(caption(button(overlay, 'Btn_SmithSkip'))).toBe('');
    expect(caption(button(overlay, 'Btn_SmithClose'))).toBe('');

    overlay.show();
    expect(activeButtons(overlay)).toEqual(['Btn_SmithGo', 'Btn_SmithSkip']);
    expect(button(overlay, 'Btn_SmithGo')?.getComponent(Sprite)?.spriteFrame).toBe(frames.get(P0_SMITH.go));
    expect(button(overlay, 'Btn_SmithSkip')?.getComponent(Sprite)?.spriteFrame).toBe(frames.get(P0_SMITH.skip));
    expect(button(overlay, 'Btn_SmithClose')?.active ?? false).toBe(false);

    button(overlay, 'Btn_SmithGo')?.emit(Node.EventType.TOUCH_END);
    flushDirectorFrame();
    expect(loaded).toEqual([SceneNames.Battle]);
  });
});
