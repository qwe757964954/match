import { _decorator, assetManager, Component, Director, director, instantiate, isValid, Node, Prefab } from 'cc';
import { SceneNames, ViewBundles, type SceneName } from './SceneNames';

const { ccclass, property } = _decorator;

export interface BundleAsset {
  load(path: string, type: typeof Prefab): Promise<Prefab>;
}

export interface ViewLoader {
  loadBundle(name: string): Promise<BundleAsset>;
  instantiate(prefab: Prefab): Node;
}

function defaultLoader(): ViewLoader {
  return {
    loadBundle(name: string): Promise<BundleAsset> {
      return new Promise((resolve, reject) => {
        assetManager.loadBundle(name, (err, bundle) => {
          if (err || !bundle) {
            reject(err ?? new Error(`Asset Bundle ${name} failed to load`));
            return;
          }
          resolve({
            load(path: string, type: typeof Prefab): Promise<Prefab> {
              return new Promise((res, rej) => {
                bundle.load(path, type, (loadErr, asset) => {
                  if (loadErr || !asset) {
                    rej(loadErr ?? new Error(`${name}/${path} failed to load`));
                    return;
                  }
                  res(asset as Prefab);
                });
              });
            },
          });
        });
      });
    },
    instantiate(prefab: Prefab): Node {
      return instantiate(prefab) as Node;
    },
  };
}

/**
 * 单场景内切换界面。切到下一帧再动手，避免点击回调里拆节点时 Camera 被提前销毁。
 * 大厅实例常驻；选将与对局每次进入重建，保证对局状态干净。
 */
@ccclass('SceneRouter')
export class SceneRouter extends Component {
  static onViewShown?: (name: SceneName) => void;
  private static viewRoot: Node | null = null;
  private static loader: ViewLoader = defaultLoader();
  private static pending: SceneName | null = null;
  private static scheduled = false;
  private static current: SceneName | null = null;
  private static instances = new Map<SceneName, Node>();
  private static showSeq = 0;
  private static inflight: Promise<void> = Promise.resolve();

  static setViewRoot(root: Node | null): void {
    this.viewRoot = root;
  }

  static clearViews(): void {
    this.pending = null;
    this.showSeq += 1;
    for (const node of this.instances.values()) {
      if (!isValid(node, true)) continue;
      node.removeFromParent();
      node.destroy();
    }
    this.instances.clear();
    this.current = null;
  }

  static setLoader(loader: ViewLoader): void {
    this.loader = loader;
  }

  static resetForTests(): void {
    this.onViewShown = undefined;
    this.viewRoot = null;
    this.loader = defaultLoader();
    this.pending = null;
    this.scheduled = false;
    this.current = null;
    this.instances.clear();
    this.showSeq = 0;
    this.inflight = Promise.resolve();
  }

  /** 测试用：等本帧排队的界面切换跑完。 */
  static flushPending(): Promise<void> {
    return this.inflight;
  }

  static goLobby(): void {
    this.request(SceneNames.Lobby);
  }

  static goHeroSelect(): void {
    this.request(SceneNames.HeroSelect);
  }

  static goBattle(): void {
    this.request(SceneNames.Battle);
  }

  @property
  targetScene: SceneName = SceneNames.Lobby;

  loadTarget(): void {
    this.request(this.targetScene);
  }

  private static request(name: SceneName): void {
    this.pending = name;
    if (this.scheduled) {
      return;
    }
    this.scheduled = true;
    this.inflight = new Promise((resolve) => {
      director.once(Director.EVENT_END_FRAME, () => {
        this.scheduled = false;
        const next = this.pending;
        this.pending = null;
        const done = next ? this.show(next) : Promise.resolve();
        void done.then(() => resolve(), () => resolve());
      });
    });
  }

  private static async show(name: SceneName): Promise<void> {
    const root = this.viewRoot;
    if (!root) {
      console.error('[SceneRouter] ViewRoot is not set');
      return;
    }
    const seq = ++this.showSeq;
    for (const [key, node] of [...this.instances]) {
      if (key === name) {
        continue;
      }
      if (!isValid(node, true)) {
        this.instances.delete(key);
        continue;
      }
      if (ViewBundles[key].persist) {
        node.active = false;
      } else {
        node.removeFromParent();
        node.destroy();
        this.instances.delete(key);
      }
    }
    let node = this.instances.get(name);
    if (!node || !isValid(node, true)) {
      const cfg = ViewBundles[name];
      const bundle = await this.loader.loadBundle(cfg.bundle);
      if (seq !== this.showSeq) {
        return;
      }
      const prefab = await bundle.load(cfg.prefab, Prefab);
      if (seq !== this.showSeq) {
        return;
      }
      node = this.loader.instantiate(prefab);
      node.name = cfg.prefab;
      root.addChild(node);
      this.instances.set(name, node);
    }
    node.active = true;
    this.current = name;
    this.onViewShown?.(name);
  }
}
