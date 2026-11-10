# 英雄营地消消 · M0 工程

Cocos Creator **3.8.8+**（工程基准 **3.8.8**）+ TypeScript 严格模式。竖屏 **9:16**（720×1280），目标平台：**微信小游戏**、**抖音小游戏**。

## 目录概览

| 路径 | 说明 |
|------|------|
| `assets/scripts/battle` | BoardModel、BoardView、BattleHud、技能效果骨架 |
| `assets/scripts/lobby` | 三 Tab 大厅、选人、铁匠浮层、场景跳转 |
| `assets/scripts/domain` | 进度/解锁规则 |
| `assets/scripts/platform` | PlatformAdapter 微信/抖音/Editor 桩 + 本地存档 |
| `assets/scripts/ui` | UiTokens、SafeAreaHelper |
| `assets/configs` | 关卡 JSON、英雄/技能/建筑表 |
| `assets/scenes` | Lobby / HeroSelect / Battle + `SCENE_HIERARCHY.md` |
| `tests` | BoardModel 等 Node 单测（不依赖 Creator 运行时） |

## 用 Cocos Creator 3.8.8 打开

1. 安装 [Cocos Creator 3.8.8 或更高 3.8 补丁版](https://www.cocos.com/creator-download)（与 `package.json` → `creator.version` **3.8.8** 对齐；**3.8.8+** 均可打开，不建议用低于 3.8.8 的编辑器）。
2. 启动 **Dashboard → 打开其他项目**，选择本仓库根目录（须含 `assets/` + `package.json`）。
3. 首次打开会生成 `library/`、`temp/`、`local/`，属正常现象；**请提交 `assets/**/*.meta` 与 `settings/`**，不要提交 `library/`、`temp/`、`local/`。
4. **项目设置 → 项目数据**：确认设计分辨率为 **720×1280**，竖屏 Fit Height（已在 `settings/v2/packages/project.json` 预置）。
5. **构建发布**：菜单 **项目 → 构建发布**，选择 **微信小游戏** 或 **抖音小游戏**，填写 AppID，构建；再用对应开发者工具导入 `build/wechatgame` 或 `build/bytedance-mini-game` 目录预览。
6. 按 `assets/scenes/SCENE_HIERARCHY.md` 调整场景节点命名，挂载脚本：
   - `GameBootstrap` → 启动场景任意持久节点
   - `LobbyShell` / `HeroSelectController` / `BattleHudController` / `BoardView`
7. **Player Settings**：将启动场景设为 `Lobby`，并在 `SceneRouter` 使用的场景名与 Build Settings 中注册的场景一致（`Lobby` / `HeroSelect` / `Battle`）。

### 使用 3.8.8 打开时要注意

- **版本提示**：若 Dashboard 询问升级工程或迁移资源，选择按 **3.8.8** 迁移；迁移后请 diff `settings/` 与 `assets/**/*.meta`，确认无意外改动再提交。
- **`temp/tsconfig.cocos.json`**：Creator 会重写该文件及 `temp/declarations/` 下的引擎类型；仓库里的是无 IDE 时的占位，**打开后请以编辑器生成为准**，不要用手动占位覆盖回仓库。
- **全量导入**：首次打开会重建 `library/`，耗时可能数分钟；若场景显示异常，可关闭工程、删除 `library/` 后重新打开。
- **更低版本**：用 3.8.5 等旧版打开可能报版本不匹配或 silently 升级 meta，团队请统一 **≥ 3.8.8**。
- **更高补丁**（如 3.8.9）：一般可直接打开；若仅 `package.json` 的 `creator.version` 被改高，可保留或改回 **3.8.8** 以标记工程基准，不影响 M0 功能。

### 双端构建要点

- **微信**：构建模板选 wechatgame；在 `game.json` 中设置 `"deviceOrientation": "portrait"`；安全区使用 `SafeAreaHelper.fromMiniGameSystemInfo(wx.getSystemInfoSync())`。
- **抖音**：构建模板选 bytedance-mini-game；同样竖屏；使用 `tt.getSystemInfoSync()`。
- M0 的 `PlatformAdapter` 为**桩实现**：登录/分享走日志，存档走 `localStorage`（键名 `hero_camp_match3_save_v1`），便于 Editor 与开发者工具联调。

## 跑单测（无需 Creator）

```bash
npm install
npm test
```

覆盖：相邻交换判定、无匹配回滚、三消检测、重力/补子 cascade、技能 stub 处理器。

## UI Tokens

见 `assets/scripts/ui/UiTokens.ts`：木金壳、CTA 金、五系色、安全区默认 inset。

## 关卡与配置

- Schema：`assets/configs/levels/level.schema.json`
- 草案：`main_01.json` ~ `main_03.json`（教学/怒气/收集+Boss）
- 英雄 8 人 + 技能 ID：`heroes.json` / `skills.json`（配置驱动 `SkillEffectRegistry`）

## 参考效果图

仓库内 `reference/` 可放置 camp / battle / select 截图（与策划对照 Prefab 用）。

## 维护脚本

```bash
npm run meta   # 为新资源批量生成 .meta（无 Creator 时）
```

---

M0 完成标准对照 TECH-BRIEF：工程可导入、三 Tab 空壳脚本与场景模板、PlatformAdapter、BoardModel+单测、关卡 schema 与 1–3 关、8 英雄技能骨架、本 README。

相关规范：前后端改进与优化见 [docs/FRONTEND_BACKEND_STANDARDS.md](docs/FRONTEND_BACKEND_STANDARDS.md)。
