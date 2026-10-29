import { _decorator, Component, Node } from 'cc';
import { BoardModel } from './board/BoardModel';
import { TileElement } from './board/BoardTypes';
import { UiTokens, elementColor } from '../ui/UiTokens';

const { ccclass, property } = _decorator;

/**
 * 棋盘视图占位：M0 用色块节点网格；逻辑由 BoardModel 驱动（后续接触摸交换）
 */
@ccclass('BoardView')
export class BoardView extends Component {
  @property(Node)
  tileRoot: Node | null = null;

  private model = new BoardModel({ rows: 8, cols: 8 });

  onLoad(): void {
    this.renderFromModel();
  }

  renderFromModel(): void {
    const board = this.model.getBoard();
    if (!this.tileRoot) {
      return;
    }
    const keys = ['fire', 'wind', 'dark', 'ice', 'light'] as const;
    this.tileRoot.children.forEach((child, idx) => {
      const r = Math.floor(idx / 8);
      const c = idx % 8;
      const cell = board[r]?.[c];
      const label = child.name;
      const el = cell?.element ?? TileElement.Fire;
      child.name = `Tile_${r}_${c}`;
      const colorHex = elementColor(keys[el] ?? 'fire');
      label; // keep node naming stable for hierarchy
      void colorHex;
      void UiTokens.shell.boardBg;
    });
  }
}
