import {
  BlockInputEvents, Button, Color, EditBox, Label, Node, Sprite, SpriteFrame, Texture2D,
  UITransform, isValid, resources,
} from 'cc';
import {
  accountFailureCode, accountFailureText, type AccountLoad, type AccountSession,
} from '../platform/AccountSession';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { ensureLabel, ensureNode } from './ShellWidgets';

type Page = 'login' | 'register' | 'manage' | 'import' | 'recover';

const INK = '#3A2A18';
const MUTED = '#6D543E';
const GREEN = '#285742';
const PAPER = '#FFF4DB';
const plateFrames = new Map<string, SpriteFrame>();

function plateFrame(width: number, height: number, radius: number, fill: string, stroke?: string): SpriteFrame {
  const corner = radius + (stroke ? 2 : 0);
  const textureWidth = Math.min(width, corner * 2 + 1);
  const textureHeight = Math.min(height, corner * 2 + 1);
  const key = `${textureWidth}:${textureHeight}:${radius}:${fill}:${stroke ?? ''}`;
  const cached = plateFrames.get(key);
  if (cached) return cached;

  const inner = new Color().fromHEX(fill);
  const edge = stroke ? new Color().fromHEX(stroke) : inner;
  const pixels = new Uint8Array(textureWidth * textureHeight * 4);
  for (let y = 0; y < textureHeight; y++) {
    for (let x = 0; x < textureWidth; x++) {
      const dx = Math.abs(x + 0.5 - textureWidth / 2) - (textureWidth / 2 - radius);
      const dy = Math.abs(y + 0.5 - textureHeight / 2) - (textureHeight / 2 - radius);
      const distance = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
      const shade = stroke && distance > -3 ? edge : inner;
      const coverage = Math.max(0, Math.min(1, 0.5 - distance));
      pixels.set([shade.r, shade.g, shade.b, Math.round(shade.a * coverage)], (y * textureWidth + x) * 4);
    }
  }

  const texture = new Texture2D();
  texture.reset({ width: textureWidth, height: textureHeight });
  texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
  texture.uploadData(pixels);
  const frame = new SpriteFrame();
  frame.texture = texture;
  frame.packable = false;
  // Stretch the center pixels while preserving the rounded corners and outline.
  frame.insetLeft = frame.insetRight = Math.min(corner, Math.floor((textureWidth - 1) / 2));
  frame.insetTop = frame.insetBottom = Math.min(corner, Math.floor((textureHeight - 1) / 2));
  plateFrames.set(key, frame);
  return frame;
}

export class AccountView {
  private screen: Node | null = null;
  private shortcut: Node | null = null;
  private page: Page = 'login';
  private accountInput = '';
  private busy = false;
  private pendingImport = false;
  private fields: EditBox[] = [];
  private buttons: Button[] = [];
  private status: Label | null = null;
  private submitLabel: Label | null = null;
  private playing = false;

  constructor(
    private readonly root: Node,
    private readonly session: AccountSession,
    private readonly enterGame: (progress: PlayerProgressSnapshot) => void,
    private readonly leaveGame: () => void,
  ) {}

  showLogin(message = ''): void {
    this.render('login', message);
  }

  showShortcut(lobby: boolean): void {
    if (!lobby) {
      const shortcut = this.shortcut;
      this.shortcut = null;
      if (isValid(shortcut, true)) {
        shortcut.removeFromParent();
        shortcut.destroy();
      }
      return;
    }
    if (!this.shortcut) {
      this.shortcut = this.button(this.root, 'AccountShortcut', this.session.account ? '账号' : '游客 · 账号',
        233, 493, 168, 52, false, () => this.render('manage')).node;
    }
    this.shortcut.setSiblingIndex(this.root.children.length - 1);
  }

  showSaveError(code: ReturnType<typeof accountFailureCode>): void {
    if (code === 'expired') {
      this.stopGame();
      this.showLogin(accountFailureText.expired);
      return;
    }
    if (this.status) {
      this.status.string = `存档失败。 ${accountFailureText[code]}`;
      return;
    }
    if (this.shortcut) {
      const label = this.shortcut.getChildByName('Caption')?.getComponent(Label);
      if (label) label.string = '存档失败 · 账号';
    }
  }

  private render(page: Page, message = ''): void {
    this.closeScreen();
    this.page = page;
    this.fields = [];
    this.buttons = [];
    this.submitLabel = null;
    const screen = ensureNode(this.root, 'AccountScreen', 0, 0, 720, 1280);
    this.screen = screen;
    screen.addComponent(BlockInputEvents);
    const background = ensureNode(screen, 'CampBackground', 0, 0, 720, 1280);
    this.paint(background, 720, 1280, 0, '#C1E1CD');
    this.art(background, 'textures/camp/bg_camp_sky', 720, 1280, true);
    this.plate(screen, 'TitlePlate', 0, 479, 532, 125, 34, '#2B5944', '#E9C67D');
    const title = this.text(screen, 'GameTitle', '英雄营地', 0, 482, 480, 84, 67, '#FFF4D3');
    title.isBold = true;
    this.plate(screen, 'TitleTrim', 0, 430, 100, 6, 3, '#E9C67D');
    const portrait = ensureNode(screen, 'CampHero', 0, 312, 216, 216);
    this.art(portrait, 'textures/ui/bust_jinrui', 216, 216);

    this.plate(screen, 'PanelShadow', 0, -141, 610, 726, 36, '#315640BB');
    const panel = this.plate(screen, 'Panel', 0, -130, 610, 726, 36, PAPER, '#C39352');
    const heading = this.text(panel, 'Heading', {
      login: '账号登录', register: '创建账号', manage: '营地账号',
      import: '本地试玩进度', recover: '读取账号存档',
    }[page], 0, 309, 510, 60, 42);
    heading.isBold = true;
    this.plate(panel, 'Divider', 0, 270, 128, 4, 2, '#CEA768');

    const descriptions: Record<Page, string> = {
      login: '', register: '',
      manage: this.session.account ? `已登录 · ${this.session.account}` : '游客 · 进度仅保存在本机',
      import: this.pendingImport
        ? '上次导入结果待确认。重试将查询同一次导入。'
        : '这个账号还没有云存档。是否导入本机的游客进度？',
      recover: '已登录，暂时无法读取云存档。',
    };
    if (descriptions[page]) this.text(panel, 'Description', descriptions[page], 0, 158, 485, 122, 28, MUTED);
    if (page === 'login' || page === 'register') {
      this.input(panel, '账号', page === 'register' ? '3–32 位英文字母或数字' : '请输入账号', 208, false).string = this.accountInput;
      this.input(panel, '密码', page === 'register' ? '至少 6 个字符' : '请输入密码', 99, true);
      if (page === 'register') this.input(panel, '确认密码', '请再次输入密码', -10, true);
    }

    this.status = this.text(panel, 'Status', message || (this.session.available || page === 'manage'
      ? '' : accountFailureText.unavailable), 0, -137, 495, 65, 24, '#873A29');

    switch (page) {
      case 'login':
      case 'register':
        this.action(panel, page === 'login' ? '登录' : '注册', -205, () => this.submit());
        this.link(panel, page === 'login' ? '创建新账号' : '返回登录', -273, () => {
          this.accountInput = this.fields[0].string;
          this.render(page === 'login' ? 'register' : 'login');
        });
        this.link(panel, this.playing ? '返回游戏' : '本地试玩 · 游客', -328, () => this.playGuest());
        break;
      case 'manage':
        this.action(panel, this.session.account ? '退出登录' : '前往登录', -205, () => {
          if (this.session.account) this.logout();
          else {
            this.stopGame();
            this.showLogin();
          }
        });
        this.link(panel, '返回游戏', -292, () => this.closeScreen());
        break;
      case 'import':
        this.action(panel, this.pendingImport ? '重试导入' : '导入游客进度', -205, () => {
          void this.perform('正在确认导入…', async () => this.resolve(await this.session.importGuest()));
        });
        if (!this.pendingImport) {
          this.link(panel, '跳过导入，开始新进度', -273, () => {
            void this.perform('正在进入…', async () => this.resolve(this.session.startFresh()));
          });
        }
        this.link(panel, '退出登录', -328, () => this.logout());
        break;
      case 'recover':
        this.action(panel, '重新读取', -205, () => {
          void this.perform('正在读取…', async () => this.resolve(await this.session.load()));
        });
        this.link(panel, '退出登录', -292, () => this.logout());
        break;
    }
    this.setEnabled(!this.busy);
  }

  private submit(): void {
    if (this.busy) return;
    const [account, password, confirm] = this.fields;
    this.accountInput = account.string;
    const credentials = { account: account.string, password: password.string };
    if (!credentials.account.trim() || !credentials.password) {
      if (this.status) this.status.string = '请输入账号和密码。';
      return;
    }
    if (this.page === 'register') {
      let message = '';
      if (!/^[A-Za-z0-9]{3,32}$/.test(credentials.account.trim())) {
        message = '账号须为 3–32 位英文字母或数字。';
      } else if (credentials.password.length < 6 || credentials.password.length > 128) {
        message = '密码须为 6–128 个字符。';
      } else if (credentials.password !== confirm.string) {
        message = '两次输入的密码不同。';
      }
      if (message) {
        if (this.status) this.status.string = message;
        return;
      }
    }
    password.string = '';
    if (confirm) confirm.string = '';
    if (this.page === 'register') {
      this.stopGame();
      void this.perform('正在注册…', async () => {
        const result = await this.session.register(credentials);
        if (result) this.resolve(result);
        else this.showLogin('注册成功，请登录。');
      });
      return;
    }
    this.stopGame();
    void this.perform('正在登录…', async () => this.resolve(await this.session.login(credentials)));
  }

  private resolve(result: AccountLoad): void {
    if (result.status === 'offerImport') {
      this.pendingImport = result.pending;
      this.render('import');
      return;
    }
    this.startGame(result.progress);
  }

  private playGuest(): void {
    if (this.playing) {
      this.closeScreen();
      return;
    }
    void this.perform('正在进入…', async () => this.startGame(this.session.playAsGuest()));
  }

  private startGame(progress: PlayerProgressSnapshot): void {
    this.accountInput = '';
    this.playing = true;
    this.closeScreen();
    this.enterGame(progress);
  }

  private stopGame(): void {
    this.playing = false;
    this.leaveGame();
  }

  private logout(): void {
    if (this.busy) return;
    this.stopGame();
    void this.perform('正在退出…', async () => {
      await this.session.logout();
      this.showLogin('已退出登录。');
    }, true);
  }

  private async perform(loading: string, operation: () => Promise<void>, revoking = false): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.setEnabled(false);
    if (this.submitLabel) this.submitLabel.string = loading;
    if (this.status) this.status.string = '';
    try {
      await operation();
    } catch (error) {
      if (!isValid(this.root, true)) return;
      const code = accountFailureCode(error);
      const message = accountFailureText[code];
      if (code === 'expired') {
        this.showLogin(message);
      } else if ((this.page === 'login' || this.page === 'register') && this.session.account) {
        this.render('recover', message);
      } else if (revoking) {
        this.render('recover', code === 'network' ? '退出结果待确认，请重试退出。' : `退出失败。 ${message}`);
      } else if (this.page === 'register' && code === 'network') {
        this.showLogin('注册结果待确认。可使用原账号和密码尝试登录。');
      } else {
        if (this.page === 'import') {
          this.pendingImport = true;
          this.render('import', message);
        } else if (this.status) {
          this.status.string = message;
        }
      }
    } finally {
      this.busy = false;
      if (isValid(this.root, true)) {
        this.setEnabled(true);
        if (this.submitLabel?.string === loading) this.submitLabel.string = this.submitLabel.node.parent?.name ?? '重试';
      }
    }
  }

  private closeScreen(): void {
    const screen = this.screen;
    this.screen = null;
    this.status = null;
    if (isValid(screen, true)) {
      for (const field of this.fields) field.string = '';
      screen.active = false;
      screen.removeFromParent();
      screen.destroy();
    }
  }

  private setEnabled(enabled: boolean): void {
    if (!this.screen) return;
    for (const field of this.fields) field.enabled = enabled;
    for (const button of this.buttons) button.interactable = enabled;
  }

  private action(parent: Node, title: string, y: number, handler: () => void): void {
    const { button, label } = this.button(parent, title, title, 0, y, 510, 66, true, handler);
    this.buttons.push(button);
    this.submitLabel = label;
  }

  private link(parent: Node, title: string, y: number, handler: () => void): void {
    this.buttons.push(this.button(parent, title, title, 0, y, 442, 48, false, handler).button);
  }

  private button(parent: Node, name: string, caption: string, x: number, y: number, width: number,
    height: number, primary: boolean, handler: () => void) {
    const node = this.plate(parent, name, x, y, width, height, 18, primary ? '#F6C455' : '#F6E7C8', primary ? '#A76A24' : '#D9B881');
    const label = this.text(node, 'Caption', caption, 0, 0, width - 12, height, primary ? 31 : 24, primary ? INK : GREEN);
    label.isBold = true;
    const button = node.addComponent(Button);
    button.transition = Button.Transition.SCALE;
    node.on(Button.EventType.CLICK, handler);
    return { node, button, label };
  }

  private input(parent: Node, title: string, hint: string, y: number, secret: boolean): EditBox {
    const caption = this.text(parent, `${title}Label`, title, 0, y + 33, 510, 33, 23);
    caption.horizontalAlign = Label.HorizontalAlign.LEFT;
    const frame = this.plate(parent, title, 0, y - 15, 510, 60, 14, '#FFFDF6', '#C9A776');
    const node = ensureNode(frame, 'Input', 0, 0, 466, 60);
    node.active = false;
    const text = this.text(node, 'TEXT_LABEL', '', 0, 0, 466, 46, 28);
    const placeholder = this.text(node, 'PLACEHOLDER_LABEL', hint, 0, 0, 466, 46, 26, MUTED);
    text.horizontalAlign = placeholder.horizontalAlign = Label.HorizontalAlign.LEFT;
    text.node.getComponent(UITransform)?.setAnchorPoint(0, 1);
    placeholder.node.getComponent(UITransform)?.setAnchorPoint(0, 1);
    text.enableWrapText = placeholder.enableWrapText = false;
    const input = node.addComponent(EditBox);
    input.inputMode = EditBox.InputMode.SINGLE_LINE;
    input.inputFlag = secret ? EditBox.InputFlag.PASSWORD : EditBox.InputFlag.DEFAULT;
    input.maxLength = -1;
    input.textLabel = text;
    input.placeholderLabel = placeholder;
    node.active = true;
    this.styleField(input, text, placeholder);
    this.fields.push(input);
    return input;
  }

  /** Keep typed text readable while the HTML overlay is focused. */
  private styleField(input: EditBox, text: Label, placeholder: Label): void {
    const ink = new Color().fromHEX(INK);
    const hint = new Color().fromHEX(MUTED);
    text.color = ink;
    placeholder.color = hint;
    const paintDom = (): void => {
      const el = (input as unknown as { _impl?: { _edTxt?: { style: { color: string; caretColor: string; background: string; setProperty: (name: string, value: string) => void } } } })._impl?._edTxt;
      if (!el?.style) return;
      el.style.color = INK;
      el.style.caretColor = INK;
      el.style.setProperty('-webkit-text-fill-color', INK);
      el.style.background = '#FFFDF6';
    };
    const reveal = (): void => {
      text.color = ink;
      placeholder.color = hint;
      text.node.active = input.string.length > 0;
      placeholder.node.active = input.string.length === 0;
      paintDom();
    };
    input.node.on(EditBox.EventType.EDITING_DID_BEGAN, () => {
      paintDom();
      input.scheduleOnce(reveal, 0);
    });
    input.node.on(EditBox.EventType.TEXT_CHANGED, reveal);
  }

  private text(parent: Node, name: string, content: string, x: number, y: number, width: number,
    height: number, size: number, color = INK): Label {
    const label = ensureLabel(parent, name, content, x, y, size);
    label.node.getComponent(UITransform)?.setContentSize(width, height);
    label.color = new Color().fromHEX(color);
    return label;
  }

  private plate(parent: Node, name: string, x: number, y: number, width: number,
    height: number, radius: number, fill: string, stroke?: string): Node {
    const node = ensureNode(parent, name, x, y, width, height);
    this.paint(node, width, height, radius, fill, stroke);
    return node;
  }

  private paint(node: Node, width: number, height: number, radius: number, fill: string, stroke?: string): void {
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.type = radius || stroke ? Sprite.Type.SLICED : Sprite.Type.SIMPLE;
    sprite.spriteFrame = plateFrame(width, height, radius, fill, stroke);
  }

  private art(node: Node, path: string, width: number, height: number, cover = false): void {
    resources.load(`${path}/spriteFrame`, SpriteFrame, (error, frame) => {
      if (error || !frame || !isValid(node, true)) return;
      const image = ensureNode(node, 'Art', 0, 0, width, height);
      const sprite = image.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = frame;
      const original = frame.originalSize;
      const ratio = (cover ? Math.max : Math.min)(width / original.width, height / original.height);
      image.getComponent(UITransform)?.setContentSize(original.width * ratio, original.height * ratio);
    });
  }
}
