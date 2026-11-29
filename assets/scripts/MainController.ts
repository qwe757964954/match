import { _decorator, Component, Game, game, Node, sys } from 'cc';
import { SceneNames } from './lobby/SceneNames';
import { SceneRouter } from './lobby/SceneRouter';
import { observeRunProgress, resetRun } from './lobby/runRoute';
import { AccountSession } from './platform/AccountSession';
import { createAccountGateway } from './platform/HttpAccountGateway';
import { detectPlatformAdapter } from './platform/PlatformAdapter';
import { ACCOUNT_WS_URL, WsAccountGateway } from './platform/WsAccountGateway';
import { AccountView } from './ui/AccountView';

const { ccclass, property } = _decorator;

@ccclass('MainController')
export class MainController extends Component {
  @property(Node)
  viewRoot: Node | null = null;

  @property
  accountWebSocketUrl = ACCOUNT_WS_URL;

  @property
  useWebSocketAccounts = true;

  private session?: AccountSession;
  private ws?: WsAccountGateway;

  private readonly onHide = (): void => this.ws?.suspend();
  private readonly onShow = (): void => this.ws?.resume();

  onLoad(): void {
    const root = this.viewRoot ?? this.node.getChildByName('ViewRoot') ?? this.node;
    SceneRouter.setViewRoot(root);
    if (this.useWebSocketAccounts) {
      this.ws = new WsAccountGateway(this.accountWebSocketUrl, () => this.session?.expire());
      game.on(Game.EVENT_HIDE, this.onHide);
      game.on(Game.EVENT_SHOW, this.onShow);
    }
    const session = new AccountSession(sys.localStorage, (code) => accountView.showSaveError(code), this.ws ?? createAccountGateway());
    this.session = session;
    const accountView = new AccountView(root, session, (progress) => {
      const scope = session.scope;
      resetRun(progress);
      observeRunProgress(({ progress: next, phase }) => {
        session.saveProgress(scope, next, phase === 'settleWin' || phase === 'settleLose');
      });
      SceneRouter.goLobby();
    }, () => {
      observeRunProgress();
      session.closeProgress();
      resetRun();
      accountView.showShortcut(false);
      SceneRouter.clearViews();
    });
    SceneRouter.onViewShown = (name) => accountView.showShortcut(name === SceneNames.Lobby);
    accountView.showLogin();
    const configVersion = this.ws ? this.ws.configVersion() : detectPlatformAdapter().fetchConfigVersion?.();
    void configVersion?.then(version => {
      if (version) console.info('[MainController] configVersion', version.configVersion, version.forceUpdate ?? false);
    }).catch(() => { /* Config lookup is optional for entering the camp. */ });
  }

  onDestroy(): void {
    observeRunProgress();
    this.session?.closeProgress();
    game.off(Game.EVENT_HIDE, this.onHide);
    game.off(Game.EVENT_SHOW, this.onShow);
    this.ws?.dispose();
    SceneRouter.onViewShown = undefined;
    SceneRouter.clearViews();
    SceneRouter.setViewRoot(null);
  }
}
