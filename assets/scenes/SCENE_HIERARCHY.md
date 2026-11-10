# 场景节点命名（对照效果图 battle / camp / select）

运行入口是单场景 `assets/scenes/Main.scene`。大厅 / 选将 / 对局分别是 Bundle `lobby` / `hero` / `battle` 里的预制体 `LobbyView` / `HeroSelectView` / `BattleView`，由 `SceneRouter` 在 `ViewRoot` 下加载。下面的 Lobby / HeroSelect / Battle 层级仍适用于对应预制体（以及对照用的旧场景文件）。


P0 切图在 `assets/resources/textures/ui/`。营地天空和五栋立牌在 `assets/resources/textures/camp/`。三个场景都有隐藏节点 `P0SpriteRefs`（子节点名即文件名），运行时按文件名把 SpriteFrame 赋到下面这些节点。顶栏只有等级 / 木材 / 矿石。

主路径：冒险页 `LevelNode_*` → 选人确认 → `Battle`。棋盘用 `assets/resources/textures/gems` 与 `assets/resources/textures/obstacles`。目标达成走 `presentVictory()`（`ui_settle_title_win`，当前关推进主线）；步数耗尽走 `presentDefeat()`（`ui_settle_title_lose`）→ `Btn_ToUpgrade` 打开 `Overlay_Blacksmith`。第 10 关 `loseFlow`（且 `ProgressRules` 首败铁匠）不改主线进度、等级、木材、矿石。

> M0 场景文件为可打开的 Creator 竖屏 Canvas 模板。请在 Creator 中按下列层级补全/重命名节点，并将脚本组件挂到对应根节点（属性拖拽绑定子节点）。

## Lobby.scene（大厅 · 默认营地 Tab）

```
Canvas
├── GameBootstrap          ← GameBootstrap.ts
└── LobbyRoot              ← LobbyShell.ts
    ├── CampSky            bg_camp_sky.jpg（720×1280，只在营地 Tab 显示，画在顶栏后面）
    ├── HeaderBar          顶栏：等级 / 木材 / 矿石（无第二颗出战）
    │   ├── TitleLabel
    │   └── Pill_level / Pill_wood / Pill_ore
    ├── ContentRoot
    │   ├── Panel_Adventure    冒险 Tab：章 1 地图底 + 关卡节点
    │   │   ├── ChapterPad          bg_adventure_ch1.jpg（720×960，暖营地小路）
    │   │   └── LevelNode_main_01 … LevelNode_main_10   四态节点叠在留空石垫上
    │   ├── Panel_Camp         营地 Tab（默认显示）
    │   │   ├── CampGround          停用（天空图已含草地）
    │   │   ├── Building_MainHall   Standee = bld_main_hall.png
    │   │   ├── Building_Barracks   Standee = bld_barracks.png
    │   │   ├── Building_Tavern     Standee = bld_tavern.png
    │   │   ├── Building_Blacksmith Standee = bld_blacksmith.png，锁 + 「第10关后开启」
    │   │   ├── Building_Warehouse  Standee = bld_warehouse.png
    │   │   └── Btn_Deploy          唯一出战（当前主线关 → 选将）
    │   └── Panel_Hero         英雄 Tab
    │       ├── HeroHint            卡壳占位说明
    │       └── HeroRow_<heroId>    现有卡壳列表，立绘下批再换
    └── TabBar                 底栏：冒险 | 营地 | 英雄（无商店）
        ├── Tab_Adventure
        ├── Tab_Camp
        └── Tab_Hero
```

## HeroSelect.scene（出战选人）

```
Canvas
└── HeroSelectRoot         ← HeroSelectController.ts
    ├── TitleLabel
    ├── ResonanceHint      弱提示条（木色壳，不压确认出战）
    │   └── HintLabel      单人：共鸣条件 / 暂无双人；双人：点头像切技能
    ├── StatusLabel
    ├── HeroGrid
    │   └── HeroCard_0 … HeroCard_5
    ├── Btn_Confirm
    └── Overlay_Blacksmith （可跳过）
        └── Btn_SmithSkip
```

## Battle.scene（对局全屏 · 无底栏）

```
Canvas
└── BattleHUD              ← BattleHudController.ts + 无 TabBar
    ├── TopBar
    │   ├── LevelInfo
    │   ├── Btn_Pause
    │   └── MoveCounter
    ├── ObjectiveBar
    ├── HeroAvatar_Left / HeroAvatar_Right   头像 + 怒气；点头像切技能
    ├── BoardContainer     ← BoardView.ts
    │   ├── BoardPlate
    │   └── TileRoot       宝石 / 障碍（运行时按棋盘重画，层跟随父节点）
    └── Btn_Skill          「英雄技能 · 技能名」；怒气未满为灰，局中无「下一关」
```

## Prefab 规划（占位目录）

- `assets/prefabs/lobby/HeaderBar.prefab`
- `assets/prefabs/lobby/BottomTabBar.prefab`
- `assets/prefabs/lobby/CampPanel.prefab`
- `assets/prefabs/hero-select/HeroCard.prefab`
- `assets/prefabs/battle/BattleHUD.prefab`

M0 可在 Creator 中由上述层级另存为 Prefab。
