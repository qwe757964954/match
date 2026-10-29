import {
  BoardCell,
  CascadeStep,
  GridPos,
  MatchGroup,
  SwapResult,
  TILE_ELEMENT_COUNT,
  TileElement,
} from './BoardTypes';

export interface BoardModelOptions {
  rows?: number;
  cols?: number;
  random?: () => number;
  seedBoard?: BoardCell[][];
}

/**
 * 纯逻辑三消棋盘：交换判定、三消、重力、补子。
 * 不依赖 Cocos 运行时，可在 Node 中单测。
 */
export class BoardModel {
  readonly rows: number;
  readonly cols: number;
  private readonly random: () => number;
  private grid: BoardCell[][];

  constructor(options: BoardModelOptions = {}) {
    this.rows = options.rows ?? 8;
    this.cols = options.cols ?? 8;
    this.random = options.random ?? Math.random;
    this.grid = options.seedBoard
      ? this.cloneGrid(options.seedBoard)
      : this.createInitialBoard();
  }

  getBoard(): BoardCell[][] {
    return this.cloneGrid(this.grid);
  }

  getCell(row: number, col: number): BoardCell | null {
    if (!this.inBounds(row, col)) {
      return null;
    }
    return { ...this.grid[row][col] };
  }

  trySwap(a: GridPos, b: GridPos): SwapResult {
    if (!this.areAdjacent(a, b)) {
      return { ok: false, reason: 'not_adjacent' };
    }
    const ca = this.grid[a.row][a.col];
    const cb = this.grid[b.row][b.col];
    if (ca.blocked || cb.blocked || ca.element === null || cb.element === null) {
      return { ok: false, reason: ca.blocked || cb.blocked ? 'blocked' : 'empty_cell' };
    }

    this.swapCells(a, b);
    const matches = this.findAllMatches();
    if (matches.length === 0) {
      this.swapCells(a, b);
      return { ok: false, reason: 'no_match' };
    }

    this.resolveMatches(matches);
    return { ok: true, matches, board: this.getBoard() };
  }

  resolveCascade(): CascadeStep[] {
    const steps: CascadeStep[] = [];
    let matches = this.findAllMatches();
    while (matches.length > 0) {
      steps.push(this.applyOneCascadeStep(matches));
      matches = this.findAllMatches();
    }
    return steps;
  }

  findAllMatches(): MatchGroup[] {
    const mark = Array.from({ length: this.rows }, () =>
      Array<boolean>(this.cols).fill(false),
    );

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const el = this.grid[r][c].element;
        if (el === null || this.grid[r][c].blocked) {
          continue;
        }
        const horizontal = this.scanLine(r, c, 0, 1);
        if (horizontal.length >= 3) {
          horizontal.forEach((p) => {
            mark[p.row][p.col] = true;
          });
        }
        const vertical = this.scanLine(r, c, 1, 0);
        if (vertical.length >= 3) {
          vertical.forEach((p) => {
            mark[p.row][p.col] = true;
          });
        }
      }
    }

    const cells: GridPos[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (mark[r][c]) {
          cells.push({ row: r, col: c });
        }
      }
    }
    if (cells.length === 0) {
      return [];
    }
    const element = this.grid[cells[0].row][cells[0].col].element!;
    return [{ element, cells }];
  }

  private applyOneCascadeStep(matches: MatchGroup[]): CascadeStep {
    const cleared = this.collectCells(matches);
    cleared.forEach(({ row, col }) => {
      if (!this.grid[row][col].blocked) {
        this.grid[row][col] = { element: null, blocked: false };
      }
    });
    const fell = this.applyGravity();
    const spawned = this.refill();
    return { cleared, fell, spawned };
  }

  private scanLine(
    row: number,
    col: number,
    dRow: number,
    dCol: number,
  ): GridPos[] {
    const el = this.grid[row][col].element;
    if (el === null) {
      return [];
    }
    const line: GridPos[] = [{ row, col }];

    let r = row - dRow;
    let c = col - dCol;
    while (
      this.inBounds(r, c) &&
      !this.grid[r][c].blocked &&
      this.grid[r][c].element === el
    ) {
      line.unshift({ row: r, col: c });
      r -= dRow;
      c -= dCol;
    }

    r = row + dRow;
    c = col + dCol;
    while (
      this.inBounds(r, c) &&
      !this.grid[r][c].blocked &&
      this.grid[r][c].element === el
    ) {
      line.push({ row: r, col: c });
      r += dRow;
      c += dCol;
    }

    return line;
  }

  private resolveMatches(matches: MatchGroup[]): void {
    let next = matches;
    while (next.length > 0) {
      this.applyOneCascadeStep(next);
      next = this.findAllMatches();
    }
  }

  private collectCells(groups: MatchGroup[]): GridPos[] {
    const key = (p: GridPos) => `${p.row},${p.col}`;
    const map = new Map<string, GridPos>();
    groups.forEach((g) =>
      g.cells.forEach((p) => {
        map.set(key(p), p);
      }),
    );
    return [...map.values()];
  }

  private applyGravity(): Array<{ from: GridPos; to: GridPos }> {
    const moves: Array<{ from: GridPos; to: GridPos }> = [];
    for (let c = 0; c < this.cols; c++) {
      let write = this.rows - 1;
      for (let r = this.rows - 1; r >= 0; r--) {
        const cell = this.grid[r][c];
        if (cell.blocked) {
          write = r - 1;
          continue;
        }
        if (cell.element !== null) {
          if (r !== write) {
            this.grid[write][c] = cell;
            this.grid[r][c] = { element: null, blocked: false };
            moves.push({ from: { row: r, col: c }, to: { row: write, col: c } });
          }
          write--;
        }
      }
    }
    return moves;
  }

  private refill(): GridPos[] {
    const spawned: GridPos[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.grid[r][c];
        if (!cell.blocked && cell.element === null) {
          this.grid[r][c] = { element: this.randomElement(), blocked: false };
          spawned.push({ row: r, col: c });
        }
      }
    }
    return spawned;
  }

  private createInitialBoard(): BoardCell[][] {
    const grid: BoardCell[][] = [];
    for (let r = 0; r < this.rows; r++) {
      const row: BoardCell[] = [];
      for (let c = 0; c < this.cols; c++) {
        row.push({ element: this.randomElementWithoutMatch(grid, r, c) });
      }
      grid.push(row);
    }
    return grid;
  }

  private randomElementWithoutMatch(
    partial: BoardCell[][],
    row: number,
    col: number,
  ): TileElement {
    const forbidden = new Set<TileElement>();
    if (col >= 2) {
      const a = partial[row][col - 1].element!;
      const b = partial[row][col - 2].element!;
      if (a === b) {
        forbidden.add(a);
      }
    }
    if (row >= 2) {
      const a = partial[row - 1][col].element!;
      const b = partial[row - 2][col].element!;
      if (a === b) {
        forbidden.add(a);
      }
    }
    let el = this.randomElement();
    let guard = 0;
    while (forbidden.has(el) && guard++ < 20) {
      el = this.randomElement();
    }
    return el;
  }

  private randomElement(): TileElement {
    const n = Math.floor(this.random() * TILE_ELEMENT_COUNT);
    return n as TileElement;
  }

  private areAdjacent(a: GridPos, b: GridPos): boolean {
    const dr = Math.abs(a.row - b.row);
    const dc = Math.abs(a.col - b.col);
    return (dr === 1 && dc === 0) || (dr === 0 && dc === 1);
  }

  private swapCells(a: GridPos, b: GridPos): void {
    const t = this.grid[a.row][a.col];
    this.grid[a.row][a.col] = this.grid[b.row][b.col];
    this.grid[b.row][b.col] = t;
  }

  private inBounds(row: number, col: number): boolean {
    return row >= 0 && row < this.rows && col >= 0 && col < this.cols;
  }

  private cloneGrid(src: BoardCell[][]): BoardCell[][] {
    return src.map((row) => row.map((cell) => ({ ...cell })));
  }
}

/** 构造无三连的固定小盘，供单测使用 */
export function createTestBoard(rows: number, cols: number, fill: TileElement): BoardCell[][] {
  const grid: BoardCell[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: BoardCell[] = [];
    for (let c = 0; c < cols; c++) {
      const alt = ((r + c) % TILE_ELEMENT_COUNT) as TileElement;
      row.push({ element: alt === fill ? ((alt + 1) % TILE_ELEMENT_COUNT) as TileElement : alt });
    }
    grid.push(row);
  }
  return grid;
}
