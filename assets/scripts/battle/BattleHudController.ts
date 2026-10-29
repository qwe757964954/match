import { _decorator, Component, Label, Node } from 'cc';
import { SceneRouter } from '../lobby/SceneRouter';

const { ccclass, property } = _decorator;

/**
 * 对局 HUD 空壳：全屏无底栏；步数/目标/Boss HP/双英雄怒气/技能按钮（无「下一关」）
 */
@ccclass('BattleHudController')
export class BattleHudController extends Component {
  @property(Label)
  levelLabel: Label | null = null;

  @property(Label)
  moveLabel: Label | null = null;

  @property(Label)
  objectiveLabel: Label | null = null;

  @property(Label)
  bossHpLabel: Label | null = null;

  @property(Label)
  skillButtonLabel: Label | null = null;

  @property(Node)
  pauseButton: Node | null = null;

  @property(Node)
  heroAvatarLeft: Node | null = null;

  @property(Node)
  heroAvatarRight: Node | null = null;

  private activeHero: 'yanren' | 'shuangyu' = 'yanren';

  onLoad(): void {
    if (this.levelLabel) {
      this.levelLabel.string = '主线 · 第 12 关';
    }
    if (this.moveLabel) {
      this.moveLabel.string = '步数 18';
    }
    if (this.objectiveLabel) {
      this.objectiveLabel.string = '目标 · 击败冰霜守卫\n收集火焰 ×12（已 7）';
    }
    if (this.bossHpLabel) {
      this.bossHpLabel.string = 'HP 62%';
    }
    this.refreshSkillButton();
    this.heroAvatarLeft?.on(Node.EventType.TOUCH_END, () => this.setActiveHero('yanren'));
    this.heroAvatarRight?.on(Node.EventType.TOUCH_END, () => this.setActiveHero('shuangyu'));
    this.pauseButton?.on(Node.EventType.TOUCH_END, () => SceneRouter.goLobby());
  }

  private setActiveHero(id: 'yanren' | 'shuangyu'): void {
    this.activeHero = id;
    this.refreshSkillButton();
  }

  private refreshSkillButton(): void {
    if (!this.skillButtonLabel) {
      return;
    }
    if (this.activeHero === 'yanren') {
      this.skillButtonLabel.string = '炎刃技能 · 燃烧一行（点头像切换）';
    } else {
      this.skillButtonLabel.string = '霜羽技能 · 冰列（怒气 45% 灰态）';
    }
  }
}
