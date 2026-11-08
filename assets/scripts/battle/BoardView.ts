import { _decorator, Color, Component, EventTouch, Node, Sprite, Tween, UIOpacity, Vec3, tween } from 'cc';
import { applySpriteBox, captureSpriteLibrary, ensureNode } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { tileVisual } from './board/boardSprites';
import type { BoardCell, GridPos } from './board/BoardTypes';
import { neighborFromSwipe } from './board/swipeNeighbor';

const { ccclass, property } = _decorator;

const BOARD_PX = 640;
const FOLLOW_THRESHOLD = 6;
const SWIPE_THRESHOLD = 16;
const SWAP_TWEEN_S = 0.18;
const BOUNCE_TWEEN_S = 0.12;
const LIFT_SCALE = 1.08;

/**
 * 棋盘视图：TileRoot 下每格一块宝石，冰/锁链叠在上面，箱子和成对传送门用障碍图。
 * 滑动跟手 + 短交换缓动；非法交换弹回。只用 TOUCH_*。
 */
@ccclass('BoardView')
export class BoardView extends Component {
  @property(Node)
  tileRoot: Node | null = null;

  private onSwap: ((a: GridPos, b: GridPos) => boolean) | null = null;
  private selected: GridPos | null = null;
  private drag: { row: number; col: number; x: number; y: number } | null = null;
  private cellSize = BOARD_PX / 8;
  private busy = false;
  private hintNodes: Node[] = [];

  onLoad(): void {
    this.ensureTileRoot();
  }

  setSwapHandler(handler: (a: GridPos, b: GridPos) => boolean): void {
    this.onSwap = handler;
  }

  renderBoard(board: BoardCell[][]): void {
    this.clearHint();
    this.busy = false;
    this.prepareSprites();
    const root = this.ensureTileRoot();
    const rows = board.length;
    const cols = board[0]?.length ?? 0;
    if (rows === 0 || cols === 0) {
      return;
    }
    const library = this.spriteLibrary();
    const cell = Math.min(BOARD_PX / cols, BOARD_PX / rows);
    this.cellSize = cell;
    const originX = -((cols - 1) * cell) / 2;
    const originY = ((rows - 1) * cell) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const current = board[r]?.[c];
        if (!current) {
          continue;
        }
        this.paintTile(root, r, c, current, originX + c * cell, originY - r * cell, cell, library);
      }
    }
  }

  private paintTile(
    root: Node,
    row: number,
    col: number,
    cellData: BoardCell,
    x: number,
    y: number,
    cell: number,
    library: SpriteLibrary,
  ): void {
    const name = `Tile_${row}_${col}`;
    const existing = root.getChildByName(name);
    const spritePx = Math.max(24, Math.floor(cell * 0.9));
    const tile = ensureNode(root, name, x, y, cell, cell);
    const gem = ensureNode(tile, 'Gem', 0, 0, spritePx, spritePx);
    const overlay = ensureNode(tile, 'Overlay', 0, 0, spritePx, spritePx);
    Tween.stopAllByTarget(gem);
    gem.setPosition(new Vec3(0, 0, 0));
    gem.setScale(new Vec3(1, 1, 1));
    if (existing) {
      tile.setPosition(new Vec3(x, y, 0));
    }
    this.bindTileInput(tile, row, col);
    this.bindTileInput(gem, row, col);
    this.bindTileInput(overlay, row, col);
    const visual = tileVisual(cellData);
    gem.active = visual.gem !== null;
    if (visual.gem) {
      applySpriteBox(gem, visual.gem, library, spritePx, spritePx);
    }
    overlay.active = visual.overlay !== null;
    if (visual.overlay) {
      applySpriteBox(overlay, visual.overlay, library, spritePx, spritePx);
    }
  }

  prepareSprites(): void {
    const refs = this.node.parent?.getChildByName('BoardSpriteRefs') ?? null;
    if (!refs) {
      return;
    }
    refs.active = true;
    refs.setPosition(new Vec3(0, 3200, 0));
    if (typeof this.node.layer === 'number') {
      refs.layer = this.node.layer;
    }
  }

  onDestroy(): void {
    const root = this.tileRoot ?? this.node.getChildByName('TileRoot');
    const tiles = root?.children;
    if (!tiles) {
      return;
    }
    for (const tile of tiles) {
      this.unbindTileInput(tile);
      this.unbindTileInput(tile.getChildByName('Gem'));
      this.unbindTileInput(tile.getChildByName('Overlay'));
    }
  }

  private bindTileInput(node: Node | null, row: number, col: number): void {
    if (!node || node.active === false) {
      return;
    }
    const onStart = (event: EventTouch) => {
      if (this.busy) {
        return;
      }
      const loc = event.getUILocation();
      this.drag = { row, col, x: loc.x, y: loc.y };
      this.liftGem(row, col);
    };
    const onMove = (event: EventTouch) => {
      this.tryFollowDrag(event);
      this.tryFinishDrag(event, false);
    };
    const onFinish = (event: EventTouch) => {
      this.tryFinishDrag(event, true);
    };
    for (const type of [
      Node.EventType.TOUCH_START,
      Node.EventType.TOUCH_MOVE,
      Node.EventType.TOUCH_END,
      Node.EventType.TOUCH_CANCEL,
    ]) {
      node.off(type);
    }
    node.on(Node.EventType.TOUCH_START, onStart);
    node.on(Node.EventType.TOUCH_MOVE, onMove);
    node.on(Node.EventType.TOUCH_END, onFinish);
    node.on(Node.EventType.TOUCH_CANCEL, onFinish);
  }

  private tryFinishDrag(event: EventTouch, isEnd: boolean): void {
    const start = this.drag;
    if (!start || this.busy) {
      return;
    }
    const loc = event.getUILocation();
    const dx = loc.x - start.x;
    const dy = loc.y - start.y;
    const neighbor = neighborFromSwipe(start, dx, dy, SWIPE_THRESHOLD);
    if (neighbor && this.onSwap) {
      this.drag = null;
      this.selected = null;
      this.commitSwap(start, neighbor);
      return;
    }
    if (isEnd) {
      this.drag = null;
      this.snapGemHome(start.row, start.col);
      this.onTap(start.row, start.col);
    }
  }

  private tryFollowDrag(event: EventTouch): void {
    const start = this.drag;
    if (!start || this.busy) {
      return;
    }
    const loc = event.getUILocation();
    const dx = loc.x - start.x;
    const dy = loc.y - start.y;
    if (Math.abs(dx) < FOLLOW_THRESHOLD && Math.abs(dy) < FOLLOW_THRESHOLD) {
      return;
    }
    const gem = this.gemAt(start.row, start.col);
    if (!gem) {
      return;
    }
    const max = this.cellSize * 0.48;
    const ox = Math.max(-max, Math.min(max, dx));
    const oy = Math.max(-max, Math.min(max, dy));
    gem.setPosition(new Vec3(ox, oy, 0));
  }

  private commitSwap(a: GridPos, b: GridPos): void {
    if (!this.onSwap) {
      return;
    }
    const gemA = this.gemAt(a.row, a.col);
    const gemB = this.gemAt(b.row, b.col);
    if (!gemA || !gemB) {
      this.onSwap(a, b);
      return;
    }
    this.busy = true;
    // 用格子像素偏移，不依赖 world/inverseTransform（UI 层级下常算出接近 0 的位移）。
    const dx = (b.col - a.col) * this.cellSize;
    const dy = (a.row - b.row) * this.cellSize;
    const toA = new Vec3(dx, dy, 0);
    const toB = new Vec3(-dx, -dy, 0);
    Tween.stopAllByTarget(gemA);
    Tween.stopAllByTarget(gemB);
    let done = 0;
    const finish = () => {
      done += 1;
      if (done < 2) {
        return;
      }
      const ok = this.onSwap?.(a, b) ?? false;
      if (ok) {
        // 成功交换后 paint/renderBoard 会重建格子；这里只收尾 scale。
        gemA.setScale(new Vec3(1, 1, 1));
        gemB.setScale(new Vec3(1, 1, 1));
        return;
      }
      this.bounceHome(gemA, gemB);
    };
    tween(gemA)
      .to(SWAP_TWEEN_S, { position: toA }, { easing: 'sineOut' })
      .call(finish)
      .start();
    tween(gemB)
      .to(SWAP_TWEEN_S, { position: toB }, { easing: 'sineOut' })
      .call(finish)
      .start();
  }

  private bounceHome(gemA: Node, gemB: Node): void {
    const home = new Vec3(0, 0, 1);
    home.z = 0;
    let done = 0;
    const finish = () => {
      done += 1;
      if (done < 2) {
        return;
      }
      gemA.setScale(new Vec3(1, 1, 1));
      gemB.setScale(new Vec3(1, 1, 1));
      this.busy = false;
    };
    const shakeA = new Vec3(-8, 0, 0);
    const shakeB = new Vec3(8, 0, 0);
    tween(gemA)
      .to(BOUNCE_TWEEN_S * 0.4, { position: shakeA }, { easing: 'sineOut' })
      .to(BOUNCE_TWEEN_S * 0.6, { position: new Vec3(0, 0, 0) }, { easing: 'backOut' })
      .call(finish)
      .start();
    tween(gemB)
      .to(BOUNCE_TWEEN_S * 0.4, { position: shakeB }, { easing: 'sineOut' })
      .to(BOUNCE_TWEEN_S * 0.6, { position: new Vec3(0, 0, 0) }, { easing: 'backOut' })
      .call(finish)
      .start();
  }

  private liftGem(row: number, col: number): void {
    const gem = this.gemAt(row, col);
    if (!gem) {
      return;
    }
    Tween.stopAllByTarget(gem);
    gem.setPosition(new Vec3(0, 0, 0));
    gem.setScale(new Vec3(LIFT_SCALE, LIFT_SCALE, 1));
  }

  private snapGemHome(row: number, col: number): void {
    const gem = this.gemAt(row, col);
    if (!gem) {
      return;
    }
    Tween.stopAllByTarget(gem);
    tween(gem)
      .to(
        BOUNCE_TWEEN_S,
        { position: new Vec3(0, 0, 0), scale: new Vec3(1, 1, 1) },
        { easing: 'backOut' },
      )
      .start();
  }

  private gemAt(row: number, col: number): Node | null {
    return this.tileAt(row, col)?.getChildByName('Gem') ?? null;
  }

  private tileAt(row: number, col: number): Node | null {
    const root = this.ensureTileRoot();
    return root.getChildByName(`Tile_${row}_${col}`);
  }

  private unbindTileInput(node: Node | null): void {
    if (!node) {
      return;
    }
    for (const type of [
      Node.EventType.TOUCH_START,
      Node.EventType.TOUCH_MOVE,
      Node.EventType.TOUCH_END,
      Node.EventType.TOUCH_CANCEL,
    ]) {
      node.off(type);
    }
  }

  private onTap(row: number, col: number): void {
    if (!this.onSwap || this.busy) {
      return;
    }
    if (!this.selected) {
      this.selected = { row, col };
      this.liftGem(row, col);
      return;
    }
    const previous = this.selected;
    this.selected = null;
    if (previous.row === row && previous.col === col) {
      this.snapGemHome(row, col);
      return;
    }
    this.commitSwap(previous, { row, col });
  }


  /** 高亮可换两格：呼吸 2–3 下 + 中间滑向；不自动交换。 */
  showHint(a: GridPos, b: GridPos): void {
    this.clearHint();
    const tileA = this.tileAt(a.row, a.col);
    const tileB = this.tileAt(b.row, b.col);
    const gemA = this.gemAt(a.row, a.col);
    const gemB = this.gemAt(b.row, b.col);
    if (!tileA || !tileB || !gemA || !gemB) {
      return;
    }
    const library = this.spriteLibrary();
    const pulsePx = Math.max(36, Math.floor(this.cellSize * 1.05));
    for (const tile of [tileA, tileB]) {
      const pulse = ensureNode(tile, 'HintPulse', 0, 0, pulsePx, pulsePx);
      pulse.setSiblingIndex(0);
      applySpriteBox(pulse, 'fx_hint_pulse.png', library, pulsePx, pulsePx);
      if (!library.get('fx_hint_pulse.png')) {
        const sp = pulse.getComponent(Sprite);
        if (sp) {
          sp.color = new Color(255, 220, 120, 180);
        }
      }
      let opacity = pulse.getComponent(UIOpacity);
      if (!opacity) {
        opacity = pulse.addComponent(UIOpacity);
      }
      opacity.opacity = 80;
      Tween.stopAllByTarget(opacity);
      tween(opacity)
        .to(0.35, { opacity: 220 }, { easing: 'sineInOut' })
        .to(0.35, { opacity: 80 }, { easing: 'sineInOut' })
        .to(0.35, { opacity: 220 }, { easing: 'sineInOut' })
        .to(0.35, { opacity: 80 }, { easing: 'sineInOut' })
        .to(0.35, { opacity: 200 }, { easing: 'sineInOut' })
        .delay(0.2)
        .call(() => {
          pulse.active = false;
        })
        .start();
      this.hintNodes.push(pulse);
    }
    const midX = (tileA.position.x + tileB.position.x) / 2;
    const midY = (tileA.position.y + tileB.position.y) / 2;
    const root = this.ensureTileRoot();
    const swipeW = Math.max(48, Math.floor(this.cellSize * 0.9));
    const swipeH = Math.max(24, Math.floor(this.cellSize * 0.35));
    const swipe = ensureNode(root, 'HintSwipe', midX, midY, swipeW, swipeH);
    applySpriteBox(swipe, 'fx_hint_swipe.png', library, swipeW, swipeH);
    const angle =
      a.row === b.row
        ? b.col > a.col
          ? 0
          : 180
        : b.row > a.row
          ? -90
          : 90;
    swipe.setRotationFromEuler(0, 0, angle);
    let sop = swipe.getComponent(UIOpacity);
    if (!sop) {
      sop = swipe.addComponent(UIOpacity);
    }
    sop.opacity = 255;
    Tween.stopAllByTarget(sop);
    tween(sop)
      .delay(1.4)
      .to(0.25, { opacity: 0 })
      .call(() => {
        swipe.active = false;
      })
      .start();
    this.hintNodes.push(swipe);
    // 轻抬两颗珠，增强可读
    for (const gem of [gemA, gemB]) {
      Tween.stopAllByTarget(gem);
      tween(gem)
        .to(0.2, { scale: new Vec3(1.1, 1.1, 1) }, { easing: 'sineOut' })
        .to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'sineIn' })
        .to(0.2, { scale: new Vec3(1.1, 1.1, 1) }, { easing: 'sineOut' })
        .to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'sineIn' })
        .start();
    }
  }

  clearHint(): void {
    for (const node of this.hintNodes) {
      if (!node || !node.isValid) {
        continue;
      }
      Tween.stopAllByTarget(node);
      const op = node.getComponent(UIOpacity);
      if (op) {
        Tween.stopAllByTarget(op);
      }
      node.destroy();
    }
    this.hintNodes = [];
  }

  private ensureTileRoot(): Node {
    if (!this.tileRoot) {
      this.tileRoot = this.node.getChildByName('TileRoot');
    }
    if (!this.tileRoot) {
      this.tileRoot = ensureNode(this.node, 'TileRoot', 0, 0, BOARD_PX, BOARD_PX);
    }
    return this.tileRoot;
  }

  private spriteLibrary(): SpriteLibrary {
    const refs = this.node.parent?.getChildByName('BoardSpriteRefs') ?? null;
    return captureSpriteLibrary(refs);
  }
}
