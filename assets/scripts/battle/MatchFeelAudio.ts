import { _decorator, assetManager, AudioClip, AudioSource, Component, Node, isValid } from 'cc';
import { cascadePitch } from './matchFeel';
import audioIndex from './matchFeelAudioIndex.json';

const { ccclass, property } = _decorator;

type ClipKey = 'sfx_match_clear' | 'sfx_cascade_step' | 'sfx_gem_land';

/**
 * 消除三件套：清脆消除 / 连锁递升 / 落子。
 * 优先用 @property 挂上的 AudioClip；否则按 meta uuid 从 assetManager 拉取。
 */
@ccclass('MatchFeelAudio')
export class MatchFeelAudio extends Component {
  @property(AudioClip)
  clearClip: AudioClip | null = null;

  @property(AudioClip)
  cascadeClip: AudioClip | null = null;

  @property(AudioClip)
  landClip: AudioClip | null = null;

  private source: AudioSource | null = null;
  private loading = false;
  private ready = false;

  onLoad(): void {
    this.ensureSource();
    this.ensureClips();
  }

  /** 第 N 步（1-based）播消除/连锁，并抬半音。 */
  playClearStep(stepIndex1Based: number): void {
    this.ensureClips();
    const pitch = cascadePitch(stepIndex1Based);
    const useCascade = stepIndex1Based > 1 && !!this.cascadeClip;
    const clip = useCascade ? this.cascadeClip : this.clearClip;
    this.playClip(clip, pitch, 1);
  }

  playLand(): void {
    this.ensureClips();
    this.playClip(this.landClip, 1, 0.9);
  }

  private ensureSource(): AudioSource {
    if (this.source && isValid(this.source)) {
      return this.source;
    }
    let node = this.node.getChildByName('MatchFeelSfx');
    if (!node) {
      node = new Node('MatchFeelSfx');
      this.node.addChild(node);
    }
    this.source = node.getComponent(AudioSource) ?? node.addComponent(AudioSource);
    this.source.playOnAwake = false;
    return this.source;
  }

  private ensureClips(): void {
    if (this.ready || this.loading) {
      if (this.clearClip && this.cascadeClip && this.landClip) {
        this.ready = true;
      }
      return;
    }
    if (this.clearClip && this.cascadeClip && this.landClip) {
      this.ready = true;
      return;
    }
    this.loading = true;
    const keys: ClipKey[] = ['sfx_match_clear', 'sfx_cascade_step', 'sfx_gem_land'];
    let pending = keys.length;
    const done = () => {
      pending -= 1;
      if (pending <= 0) {
        this.loading = false;
        this.ready = !!(this.clearClip || this.cascadeClip || this.landClip);
      }
    };
    for (const key of keys) {
      const entry = (audioIndex as Record<string, { mp3: string; ogg: string }>)[key];
      if (!entry) {
        done();
        continue;
      }
      const uuid = entry.mp3 || entry.ogg;
      assetManager.loadAny({ uuid }, (err, asset) => {
        if (!err && asset) {
          const clip = asset as AudioClip;
          if (key === 'sfx_match_clear' && !this.clearClip) {
            this.clearClip = clip;
          } else if (key === 'sfx_cascade_step' && !this.cascadeClip) {
            this.cascadeClip = clip;
          } else if (key === 'sfx_gem_land' && !this.landClip) {
            this.landClip = clip;
          }
        }
        done();
      });
    }
  }

  private playClip(clip: AudioClip | null, pitch: number, volume: number): void {
    if (!clip) {
      // 仍走播放入口：无 clip 时不闷声吞掉调用，便于 Creator 控制台看见缺资源
      console.warn('[MatchFeelAudio] missing AudioClip — check assets/resources/audio/');
      return;
    }
    const source = this.ensureSource();
    source.volume = volume;
    // playOneShot 无 pitch；短音用独立 play + setPitch
    source.stop();
    source.clip = clip;
    source.play();
    this.applyPitch(source, pitch);
  }

  private applyPitch(source: AudioSource, pitch: number): void {
    const anySrc = source as unknown as {
      pitch?: number;
      _player?: { setPitch?: (p: number) => void; _audio?: { playbackRate?: number } };
      player?: { setPitch?: (p: number) => void };
    };
    if (typeof anySrc.pitch === 'number') {
      anySrc.pitch = pitch;
    }
    const player = anySrc._player ?? anySrc.player;
    if (player && typeof player.setPitch === 'function') {
      player.setPitch(pitch);
    }
    const audio = anySrc._player?._audio;
    if (audio && typeof audio.playbackRate === 'number') {
      audio.playbackRate = pitch;
    }
  }
}
