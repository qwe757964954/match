import { _decorator, Component, EventTouch, Node, Vec3 } from 'cc';
import { applySpriteBox, captureSpriteLibrary, ensureNode } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { tileVisual } from './board/boardSprites';
import type { BoardCell, GridPos } from './board/BoardTypes';
import { neighborFromSwipe } from './board/swipeNeighbor';

const { ccclass, property } = _decorator;

const BOARD_PX = 640;
const SWIPE_THRESHOLD = 24;

/**
 * 棋盘视图：TileRoot 下每格一块宝石，冰/锁链叠在上面，箱子和成对传送门用障碍图。
 * 支持滑动到相邻格交换，也支持点两格交换。
 * 只用 TOUCH_*：桌面 Chrome 预览里引擎会把鼠标转成触摸；再绑 MOUSE_* 会双触发冲掉 drag。
 */
@ccclass('BoardView')
export class BoardView extends Component {
  @property(Node)
  tileRoot: Node | null = null;

  private onSwap: ((a: GridPos, b: GridPos) => void) | null = null;
  private selected: GridPos | null = null;
  private drag: { row: number; col: number; x: number; y: number } | null = null;

  onLoad(): void {
    this.ensureTileRoot();
  }

  setSwapHandler(handler: (a: GridPos, b: GridPos) => void): void {
    this.onSwap = handler;
  }

  renderBoard(board: BoardCell[][]): void {
    this.prepareSprites();
    const root = this.ensureTileRoot();
    const rows = board.length;
    const cols = board[0]?.length ?? 0;
    if (rows === 0 || cols === 0) {
      return;
    }
    const library = this.spriteLibrary();
    const cell = Math.min(BOARD_PX / cols, BOARD_PX / rows);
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
      const loc = event.getUILocation();
      this.drag = { row, col, x: loc.x, y: loc.y };
    };
    const onMove = (event: EventTouch) => {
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
    if (!start) {
      return;
    }
    const loc = event.getUILocation();
    const neighbor = neighborFromSwipe(start, loc.x - start.x, loc.y - start.y, SWIPE_THRESHOLD);
    if (neighbor && this.onSwap) {
      this.drag = null;
      this.selected = null;
      this.onSwap(start, neighbor);
      return;
    }
    if (isEnd) {
      this.drag = null;
      this.onTap(start.row, start.col);
    }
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
    if (!this.onSwap) {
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
    this.onSwap(previous, { row, col });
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
