import { _decorator, Component, Node, Vec3 } from 'cc';
import { applySpriteBox, bindTap, captureSpriteLibrary, ensureNode, unbindTap } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { tileVisual } from './board/boardSprites';
import type { BoardCell, GridPos } from './board/BoardTypes';

const { ccclass, property } = _decorator;

const BOARD_PX = 640;

/**
 * 棋盘视图：TileRoot 下每格一块宝石，冰/锁链叠在上面，箱子和成对传送门用障碍图。
 * 触摸相邻两格交给对局会话交换。
 */
@ccclass('BoardView')
export class BoardView extends Component {
  @property(Node)
  tileRoot: Node | null = null;

  private onSwap: ((a: GridPos, b: GridPos) => void) | null = null;
  private selected: GridPos | null = null;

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
    if (!existing) {
      const tap = () => this.onTap(row, col);
      bindTap(tile, tap);
      bindTap(gem, tap);
      bindTap(overlay, tap);
    } else {
      tile.setPosition(new Vec3(x, y, 0));
    }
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
    const root = this.tileRoot ?? this.node.getChildByName('TileRoot');
    root?.children.forEach((tile) => {
      unbindTap(tile);
      unbindTap(tile.getChildByName('Gem'));
      unbindTap(tile.getChildByName('Overlay'));
    });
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
    return captureSpriteLibrary(this.node.parent?.getChildByName('BoardSpriteRefs') ?? null);
  }
}
