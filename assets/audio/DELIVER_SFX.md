# 消除音效三件套（占位）

风格：软清脆玻璃/铃声，匹配消消暖营地调；可先挂，后续可换正式录音。

## 文件（wav / ogg / mp3 同名）

| 文件名 | 用途 | 时长 | 挂法建议 |
|--------|------|------|----------|
| `sfx_match_clear` | 清脆消除（单次消） | ~0.21s | 每步 cascade 消珠时播 |
| `sfx_cascade_step` | 连锁递升基音（更亮） | ~0.16s | 第 N 步可改播此；或对 clear 每步 +半音 |
| `sfx_gem_land` | 落子轻触 | ~0.12s | 重力落稳时播（可节流） |

## 路径

- 共享仓：`hero-camp-art/sfx/`
- 工程副本：`assets/resources/audio/`（已放 ogg+mp3，方便 Creator 直接挂）

## 程序侧（码农前端）

- Cascade 第 N 步抬半音：对 `sfx_match_clear` 或 `sfx_cascade_step` `pitch = 2^((N-1)/12)`
- 与弹动 / 飘分同一时间轴；勿整盘一次闷响

占位合成，非终稿。要换正式包直接同名覆盖即可。
