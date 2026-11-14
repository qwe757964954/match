import {
  BoardCell,
  CascadeStep,
  GemSpecial,
  GridPos,
  MatchGroup,
  ObstacleKind,
  SwapResult,
  TILE_ELEMENT_COUNT,
  TileElement,
} from './BoardTypes';

export interface BoardModelOptions {
  rows?: number;
  cols?: number;
  random?: () => number;
  seedBoard?: BoardCell[][];
  /** 清障关允许邻消打掉传送门（每端 hp 1）。初章传送门仍不可打。 */
  breakPortals?: boolean;
}

/**
 * 纯逻辑三消棋盘：交换判定、三消、重力、补子。
 * 不依赖 Cocos 运行时，可在 Node 中单测。
 */
export class BoardModel {
  private lastImpacts: GridPos[] = [];
  private lastBreaks: Array<{ row: number; col: number; kind: ObstacleKind }> = [];
  readonly rows: number;
  readonly cols: number;
  private readonly random: () => number;
  private readonly breakPortals: boolean;
  private grid: BoardCell[][];

  constructor(options: BoardModelOptions = {}) {
    this.rows = options.rows ?? 8;
    this.cols = options.cols ?? 8;
    this.random = options.random ?? Math.random;
    this.breakPortals = options.breakPortals === true;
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

  setBoard(grid: BoardCell[][]): void {
    this.grid = this.cloneGrid(grid);
  }

  /** 扫一对相邻、交换后能出三消（或特珠）的格子；不改盘面。 */
  findHintSwap(): { a: GridPos; b: GridPos } | null {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const a: GridPos = { row: r, col: c };
        for (const b of [
          { row: r, col: c + 1 },
          { row: r + 1, col: c },
        ] as GridPos[]) {
          if (!this.inBounds(b.row, b.col) || !this.areAdjacent(a, b)) {
            continue;
          }
          const ca = this.grid[a.row][a.col];
          const cb = this.grid[b.row][b.col];
          if (ca.blocked || cb.blocked || ca.element === null || cb.element === null) {
            continue;
          }
          this.swapCells(a, b);
          const specialHit = !!(this.grid[a.row][a.col].special || this.grid[b.row][b.col].special);
          const matched = this.findAllMatches().length > 0;
          this.swapCells(a, b);
          if (specialHit || matched) {
            return { a, b };
          }
        }
      }
    }
    return null;
  }

  /** 是否存在至少一步可成消的相邻交换（忽略被障碍锁住的格）。 */
  hasValidSwap(): boolean {
    return this.findHintSwap() !== null;
  }

  /**
   * 无解时洗牌：只重排可交换格上的颜色，保留障碍/特殊珠。
   * 多次失败后强制在左上角摆一个可消三角，避免死局卡死。
   */
  reshuffleUntilPlayable(maxAttempts = 128): { reshuffled: boolean; attempts: number } {
    if (this.hasValidSwap()) {
      return { reshuffled: false, attempts: 0 };
    }
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      this.shuffleMovableGems();
      if (this.hasValidSwap()) {
        return { reshuffled: true, attempts: attempt };
      }
      // Mid-loop force every 16 shuffles so near-dead boards recover sooner
      if (attempt % 8 === 0) {
        this.forcePlayablePattern();
        if (this.hasValidSwap()) {
          return { reshuffled: true, attempts: attempt };
        }
      }
    }
    this.forcePlayablePattern();
    if (!this.hasValidSwap()) {
      this.forcePlayablePattern();
    }
    return { reshuffled: true, attempts: maxAttempts };
  }
  private shuffleMovableGems(): void {
    const positions: GridPos[] = [];
    const elements: TileElement[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.grid[r][c];
        if (cell.blocked || cell.special || cell.element === null) {
          continue;
        }
        positions.push({ row: r, col: c });
        elements.push(cell.element);
      }
    }
    for (let i = elements.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      const tmp = elements[i]!;
      elements[i] = elements[j]!;
      elements[j] = tmp;
    }
    positions.forEach((pos, index) => {
      const cell = this.grid[pos.row][pos.col];
      this.grid[pos.row][pos.col] = { ...cell, element: elements[index]! };
    });
  }

  /** 找一块 2×2 可交换区，摆成可一步成消的形状。 */
  private forcePlayablePattern(): void {
    const free = (row: number, col: number): boolean => {
      if (!this.inBounds(row, col)) {
        return false;
      }
      const cell = this.grid[row][col];
      return !cell.blocked && !cell.special && cell.element !== null;
    };
    const paintAt = (r: number, c: number, flip: boolean): void => {
      const color = this.grid[r][c].element!;
      const other = ((color + 1) % TILE_ELEMENT_COUNT) as TileElement;
      // flip=false: [A other]/[A A] ; flip=true: [A A]/[other A]
      const paint = flip
        ? ([
            [{ row: r, col: c }, color],
            [{ row: r, col: c + 1 }, color],
            [{ row: r + 1, col: c }, other],
            [{ row: r + 1, col: c + 1 }, color],
          ] as Array<[GridPos, TileElement]>)
        : ([
            [{ row: r, col: c }, color],
            [{ row: r, col: c + 1 }, other],
            [{ row: r + 1, col: c }, color],
            [{ row: r + 1, col: c + 1 }, color],
          ] as Array<[GridPos, TileElement]>);
      paint.forEach(([pos, el]) => {
        const cell = this.grid[pos.row][pos.col];
        this.grid[pos.row][pos.col] = { ...cell, element: el };
      });
    };
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        if (!free(r, c) || !free(r, c + 1) || !free(r + 1, c) || !free(r + 1, c + 1)) {
          continue;
        }
        paintAt(r, c, false);
        if (this.hasValidSwap()) {
          return;
        }
        paintAt(r, c, true);
        if (this.hasValidSwap()) {
          return;
        }
      }
    }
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
    if (ca.special || cb.special) {
      const spots = [a, b].filter((pos) => this.grid[pos.row][pos.col].special);
      const boardAfterSwap = this.getBoard();
      const removed = this.detonate(spots);
      const steps = this.resolveCascade();
      removed.push(...steps.flatMap((step) => step.removed ?? []));
      return {
        ok: true,
        matches: [],
        board: this.getBoard(),
        boardAfterSwap,
        steps,
        removed,
      };
    }

    const matches = this.findAllMatches();
    if (matches.length === 0) {
      this.swapCells(a, b);
      return { ok: false, reason: 'no_match' };
    }

    const boardAfterSwap = this.getBoard();
    const steps = this.resolveCascade();
    const removed = steps.flatMap((step) => step.removed ?? []);
    return {
      ok: true,
      matches,
      board: this.getBoard(),
      boardAfterSwap,
      steps,
      removed,
    };
  }

  /** 清除最多 count 个未锁住的同色宝石，并接着结算连锁。 */
  clearElement(element: TileElement, count: number): TileElement[] {
    const targets: GridPos[] = [];
    for (let r = 0; r < this.rows && targets.length < count; r++) {
      for (let c = 0; c < this.cols && targets.length < count; c++) {
        const cell = this.grid[r][c];
        if (cell.blocked || cell.special || cell.element !== element) {
          continue;
        }
        targets.push({ row: r, col: c });
      }
    }
    if (targets.length === 0) {
      this.lastImpacts = [];
      return [];
    }
    const removed: TileElement[] = [];
    targets.forEach((pos) => {
      const cell = this.grid[pos.row][pos.col];
      if (cell.element !== null) {
        removed.push(cell.element);
      }
      this.grid[pos.row][pos.col] = { element: null, blocked: false };
    });
    this.damageAdjacent(targets);
    this.applyGravity();
    this.refill();
    removed.push(...this.consumeMatches());
    this.lastImpacts = targets;
    return removed;
  }

  /** 指定障碍掉一层。冰会从完整冰变成裂冰。传送门不参与掉层。 */
  chipObstacles(kind: ObstacleKind): TileElement[] {
    const impacts: GridPos[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.grid[r][c].obstacle === kind) {
          impacts.push({ row: r, col: c });
          this.chipObstacle(r, c);
        }
      }
    }
    this.applyGravity();
    this.refill();
    this.lastImpacts = impacts;
    return this.consumeMatches();
  }

  takeLastImpacts(): GridPos[] {
    const impacts = this.lastImpacts;
    this.lastImpacts = [];
    return impacts;
  }

  takeLastBreaks(): Array<{ row: number; col: number; kind: ObstacleKind }> {
    const breaks = this.lastBreaks;
    this.lastBreaks = [];
    return breaks;
  }

  resolveCascade(): CascadeStep[] {
    const steps: CascadeStep[] = [];
    let matches = this.findAllMatches();
    let guard = 0;
    while (matches.length > 0 && guard++ < 48) {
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
        if (el === null || this.grid[r][c].blocked || this.grid[r][c].special) {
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
    const anchors = this.findSpecialAnchors();
    const cleared = this.collectCells(matches).filter((pos) => !anchors.has(`${pos.row},${pos.col}`));
    const removed: TileElement[] = [];
    cleared.forEach(({ row, col }) => {
      const cell = this.grid[row][col];
      if (cell.blocked) {
        return;
      }
      if (cell.element !== null) {
        removed.push(cell.element);
      }
      this.grid[row][col] = { element: null, blocked: false };
    });
    anchors.forEach((kind, key) => {
      const [rowText, colText] = key.split(',');
      const row = Number(rowText);
      const col = Number(colText);
      const cell = this.grid[row]?.[col];
      if (!cell || cell.blocked || cell.element === null) {
        return;
      }
      this.grid[row][col] = { ...cell, special: kind, blocked: false, obstacle: null, obstacleHp: 0 };
    });
    this.damageAdjacent(cleared);
    const fell = this.applyGravity();
    const spawned = this.refill();
    return { cleared, fell, spawned, removed, boardAfter: this.getBoard() };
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
      !this.grid[r][c].special &&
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
      !this.grid[r][c].special &&
      this.grid[r][c].element === el
    ) {
      line.push({ row: r, col: c });
      r += dRow;
      c += dCol;
    }

    return line;
  }

  private consumeMatches(): TileElement[] {
    return this.resolveCascade().flatMap((step) => step.removed ?? []);
  }

  private findSpecialAnchors(): Map<string, GemSpecial> {
    const anchors = new Map<string, GemSpecial>();
    const put = (run: GridPos[], kind: GemSpecial) => {
      if (run.length < 4) {
        return;
      }
      const special: GemSpecial = run.length >= 5 ? 'bomb' : kind;
      const index = run.length >= 5 ? Math.floor((run.length - 1) / 2) : 1;
      const pos = run[index];
      if (!pos) {
        return;
      }
      const key = `${pos.row},${pos.col}`;
      if (anchors.get(key) === 'bomb') {
        return;
      }
      anchors.set(key, special);
    };
    for (let r = 0; r < this.rows; r++) {
      this.eachRun(r, 0, 0, 1, (run) => put(run, 'line_h'));
    }
    for (let c = 0; c < this.cols; c++) {
      this.eachRun(0, c, 1, 0, (run) => put(run, 'line_v'));
    }
    return anchors;
  }

  private eachRun(
    row: number,
    col: number,
    dRow: number,
    dCol: number,
    visit: (run: GridPos[]) => void,
  ): void {
    let run: GridPos[] = [];
    let element: TileElement | null = null;
    const flush = () => {
      if (run.length > 0) {
        visit(run);
      }
      run = [];
      element = null;
    };
    let r = row;
    let c = col;
    while (this.inBounds(r, c)) {
      const cell = this.grid[r][c];
      const open = cell.element !== null && !cell.blocked && !cell.special;
      if (!open || cell.element !== element) {
        flush();
        if (open && cell.element !== null) {
          element = cell.element;
          run = [{ row: r, col: c }];
        }
      } else {
        run.push({ row: r, col: c });
      }
      r += dRow;
      c += dCol;
    }
    flush();
  }

  private detonate(starts: GridPos[]): TileElement[] {
    const removed: TileElement[] = [];
    const cleared: GridPos[] = [];
    const queue = [...starts];
    const seen = new Set<string>();
    while (queue.length > 0) {
      const pos = queue.shift();
      if (!pos || !this.inBounds(pos.row, pos.col)) {
        continue;
      }
      const key = `${pos.row},${pos.col}`;
      if (seen.has(key)) {
        continue;
      }
      const cell = this.grid[pos.row][pos.col];
      if ((cell.blocked && !cell.special) || (cell.element === null && !cell.special)) {
        continue;
      }
      seen.add(key);
      if (cell.element !== null) {
        removed.push(cell.element);
      }
      cleared.push(pos);
      const special = cell.special ?? null;
      this.grid[pos.row][pos.col] = { element: null, blocked: false };
      if (special === 'line_h') {
        for (let c = 0; c < this.cols; c++) {
          queue.push({ row: pos.row, col: c });
        }
      } else if (special === 'line_v') {
        for (let r = 0; r < this.rows; r++) {
          queue.push({ row: r, col: pos.col });
        }
      } else if (special === 'bomb') {
        for (let r = pos.row - 1; r <= pos.row + 1; r++) {
          for (let c = pos.col - 1; c <= pos.col + 1; c++) {
            queue.push({ row: r, col: c });
          }
        }
      }
    }
    this.damageAdjacent(cleared);
    this.applyGravity();
    this.refill();
    return removed;
  }

  private damageAdjacent(cleared: GridPos[]): void {
    const hit = new Set<string>();
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    cleared.forEach((pos) => {
      dirs.forEach(([dRow, dCol]) => {
        const row = pos.row + dRow;
        const col = pos.col + dCol;
        const key = `${row},${col}`;
        if (!this.inBounds(row, col) || hit.has(key) || !this.grid[row][col].obstacle) {
          return;
        }
        hit.add(key);
        this.chipObstacle(row, col);
      });
    });
  }

  private chipObstacle(row: number, col: number): void {
    const cell = this.grid[row][col];
    if (!cell.obstacle || (cell.obstacle === 'portal' && !this.breakPortals)) {
      return;
    }
    this.lastBreaks.push({ row, col, kind: cell.obstacle });
    const hp = (cell.obstacleHp ?? 1) - 1;
    if (hp > 0) {
      this.grid[row][col] = { ...cell, obstacleHp: hp };
      return;
    }
    this.grid[row][col] = {
      element: cell.obstacle === 'box' || cell.obstacle === 'portal' ? null : cell.element,
      blocked: false,
      special: cell.special ?? null,
    };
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
      grid.push(row);
      for (let c = 0; c < this.cols; c++) {
        row.push({ element: this.randomElementWithoutMatch(grid, r, c) });
      }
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
