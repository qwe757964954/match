import { _decorator, Component, EventTouch, Node, Tween, Vec3, tween } from 'cc';
import { applySpriteBox, captureSpriteLibrary, ensureNode } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { tileVisual } from './board/boardSprites';
import type { BoardCell, GridPos } from './board/BoardTypes';
import { neighborFromSwipe } from './board/swipeNeighbor';

const { ccclass, property } = _decorator;

const BOARD_PX = 640;
/** 跟手时开始明显位移的像素；略低于提交阈值，先有反馈再提交 */
const FOLLOW_THRESHOLD = 6;
/** 提交交换的滑动阈值（原 24，略降让手感更跟手） */
const SWIPE_THRESHOLD = 16;
const SWAP_TWEEN_S = 0.12;

/**
 * 棋盘视图：TileRoot 下每格一块宝石，冰/锁链叠在上面，箱子和成对传送门用障碍图。
 * 支持滑动到相邻格交换，也支持点两格交换。
 * 只用 TOUCH_*：桌面 Chrome 预览里引擎会把鼠标转成触摸；再绑 MOUSE_* 会双触发冲掉 drag。
 * 滑动时宝石跟手偏移，过阈值后短 tween 再提交交换，避免硬切。
 */
@ccclass('BoardView')
export class BoardView extends Component {
  @property(Node)
  tileRoot: Node | null = null;

  private onSwap: ((a: GridPos, b: GridPos) => void) | null = null;
  private selected: GridPos | null = null;
  private drag: { row: number; col: number; x: number; y: number } | null = null;
  private cellSize = BOARD_PX / 8;
  private busy = false;

  onLoad(): void {
    this.ensureTileRoot();
  }

  setSwapHandler(handler: (a: GridPos, b: GridPos) => void): void {
    this.onSwap = handler;
  }

  renderBoard(board: BoardCell[][]): void {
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
    if (existing) {
      tile.setPosition(new Vec3(x, y, 0));
    }
    // Battle.scene 预挂了 Tile_*，每次渲染都重新绑输入。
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

  /** 隐藏图集必须处于激活，运行时新建的格子才读得到 SpriteFrame。层跟父节点，避免掉进相机不画的 DEFAULT。 */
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
    // 切场景时 TileRoot/children 可能已先被拆掉，children 会成 null。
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
      this.resetGemOffset(row, col);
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

  /**
   * 以 this.drag 起点为准（不依赖 END 落在哪一格）。
   * MOVE 过阈值就交换；END 未过阈值则点选。
   */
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
      this.resetGemOffset(start.row, start.col);
      this.onTap(start.row, start.col);
    }
  }

  /** 拖动中宝石跟手偏移，让滑动看起来丝滑。 */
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
    const tileA = this.tileAt(a.row, a.col);
    const tileB = this.tileAt(b.row, b.col);
    if (!gemA || !gemB || !tileA || !tileB) {
      this.onSwap(a, b);
      return;
    }
    this.busy = true;
    const worldA = tileA.worldPosition.clone();
    const worldB = tileB.worldPosition.clone();
    const localToA = new Vec3();
    const localToB = new Vec3();
    tileA.inverseTransformPoint(localToA, worldB);
    tileB.inverseTransformPoint(localToB, worldA);
    let done = 0;
    const finish = () => {
      done += 1;
      if (done < 2) {
        return;
      }
      this.onSwap?.(a, b);
    };
    tween(gemA)
      .to(SWAP_TWEEN_S, { position: localToA }, { easing: 'sineOut' })
      .call(finish)
      .start();
    tween(gemB)
      .to(SWAP_TWEEN_S, { position: localToB }, { easing: 'sineOut' })
      .call(finish)
      .start();
  }

  private gemAt(row: number, col: number): Node | null {
    return this.tileAt(row, col)?.getChildByName('Gem') ?? null;
  }

  private tileAt(row: number, col: number): Node | null {
    const root = this.ensureTileRoot();
    return root.getChildByName(`Tile_${row}_${col}`);
  }

  private resetGemOffset(row: number, col: number): void {
    const gem = this.gemAt(row, col);
    if (!gem) {
      return;
    }
    Tween.stopAllByTarget(gem);
    gem.setPosition(new Vec3(0, 0, 0));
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
      return;
    }
    const previous = this.selected;
    this.selected = null;
    if (previous.row === row && previous.col === col) {
      return;
    }
    this.commitSwap(previous, { row, col });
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
