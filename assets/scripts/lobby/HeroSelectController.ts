import { _decorator, Component, Label, Node } from 'cc';
import heroesJson from '../../configs/heroes.json';
import { maxSelectableHeroes } from '../domain/ProgressRules';
import { SceneRouter } from './SceneRouter';

const { ccclass, property } = _decorator;

interface HeroCardState {
  heroId: string;
  selected: boolean;
  locked: boolean;
}

/**
 * 出战选人空壳：3×2 HeroCard 栅格 + 确认出战 → 铁匠浮层（可跳过）→ Battle
 */
@ccclass('HeroSelectController')
export class HeroSelectController extends Component {
  @property(Node)
  heroGrid: Node | null = null;

  @property(Label)
  statusLabel: Label | null = null;

  @property(Label)
  hintLabel: Label | null = null;

  @property(Node)
  confirmButton: Node | null = null;

  @property(Node)
  blacksmithOverlay: Node | null = null;

  @property(Node)
  skipBlacksmithButton: Node | null = null;

  private readonly mainlineStage = 12;
  private readonly selected = new Set<string>();

  onLoad(): void {
    if (this.hintLabel) {
      this.hintLabel.string = '本关障碍偏冰，推荐火系共鸣 · 消对应色攒怒气';
    }
    this.rebuildGrid();
    this.confirmButton?.on(Node.EventType.TOUCH_END, () => this.onConfirm());
    this.skipBlacksmithButton?.on(Node.EventType.TOUCH_END, () => this.enterBattle());
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = false;
    }
  }

  private rebuildGrid(): void {
    const max = maxSelectableHeroes(this.mainlineStage);
    const cards: HeroCardState[] = heroesJson.heroes.slice(0, 6).map((h, idx) => ({
      heroId: h.id,
      selected: idx < 2,
      locked: h.id === 'yingren_blade',
    }));
    cards.forEach((c) => {
      if (c.selected && !c.locked) {
        this.selected.add(c.heroId);
      }
    });
    this.refreshStatus(max);
    if (this.heroGrid) {
      this.heroGrid.children.forEach((child, i) => {
        const label = child.getComponent(Label) ?? child.addComponent(Label);
        const hero = heroesJson.heroes[i];
        if (!hero) {
          label.string = '???';
          return;
        }
        label.string = `${hero.name}\n${cardsLabel(cards[i])}`;
        label.fontSize = 20;
      });
    }
  }

  private refreshStatus(max: number): void {
    if (this.statusLabel) {
      this.statusLabel.string = `可选 ${max} 名英雄 · 已选 ${this.selected.size}/${max}`;
    }
  }

  private onConfirm(): void {
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = true;
      return;
    }
    this.enterBattle();
  }

  private enterBattle(): void {
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = false;
    }
    SceneRouter.goBattle();
  }
}

function cardsLabel(card: HeroCardState): string {
  if (card.locked) {
    return '未解锁';
  }
  return card.selected ? '已选' : '点击选择';
}
