import { _decorator, Component, game } from 'cc';
import { bootstrapSave, detectPlatformAdapter } from './platform/PlatformAdapter';

const { ccclass } = _decorator;

@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
  async onLoad(): Promise<void> {
    game.frameRate = 60;
    const adapter = detectPlatformAdapter();
    await adapter.login();
    await bootstrapSave(adapter);
    const ver = await adapter.fetchConfigVersion?.();
    if (ver) {
      console.info('[GameBootstrap] configVersion', ver.configVersion, ver.forceUpdate ?? false);
    }
  }
}
