# 场景节点命名（对照效果图 battle / camp / select）

P0 切图在 `assets/textures/ui/`。三个场景都有隐藏节点 `P0SpriteRefs`（子节点名即 png 文件名），运行时按文件名把 SpriteFrame 赋到下面这些节点。顶栏只有等级 / 木材 / 矿石。

主路径：冒险页 `LevelNode_*` → 选人确认 → `Battle`。棋盘用 `assets/textures/gems` 与 `assets/textures/obstacles`。目标达成走 `presentVictory()`（`ui_settle_title_win`，当前关推进主线）；步数耗尽走 `presentDefeat()`（`ui_settle_title_lose`）→ `Btn_ToUpgrade` 打开 `Overlay_Blacksmith`。第 10 关 `loseFlow`（且 `ProgressRules` 首败铁匠）不改主线进度、等级、木材、矿石。

> M0 场景文件为可打开的 Creator 竖屏 Canvas 模板。请在 Creator 中按下列层级补全/重命名节点，并将脚本组件挂到对应根节点（属性拖拽绑定子节点）。

## Lobby.scene（大厅 · 默认营地 Tab）

```
Canvas
├── GameBootstrap          ← GameBootstrap.ts
├── HeaderBar              ← 顶栏：等级/木材/矿石 + 出战
│   ├── TitleLabel
│   ├── ResourceLabel
│   └── Btn_Battle         → HeroSelect
├── ContentRoot
│   ├── Panel_Adventure    冒险 Tab：章 1 地图底 + 关卡节点
│   │   ├── ChapterPad          bg_adventure_ch1.jpg（720×960，暖营地小路）
│   │   └── LevelNode_main_01 … LevelNode_main_10   四态节点叠在留空石垫上
│   ├── Panel_Camp         营地 Tab（默认显示）
│   │   ├── Building_Barracks   兵营（色块）
│   │   ├── Building_MainHall   主殿
│   │   ├── Building_Tavern     酒馆
│   │   ├── Building_Blacksmith 铁匠铺
│   │   ├── Building_Warehouse  仓库
│   │   └── Btn_Deploy          出战（当前主线关 → 选将）
│   └── Panel_Hero         英雄 Tab
│       ├── HeroHint            卡壳占位说明
│       └── HeroRow_<heroId>    现有卡壳列表，立绘下批再换
└── TabBar                 底栏：冒险 | 营地 | 英雄（无商店）
    ├── Tab_Adventure
    ├── Tab_Camp
    └── Tab_Hero
LobbyShell.ts 挂在 HeaderBar 或 ContentRoot，绑定各 Panel / Tab 按钮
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
    ├── HeroRageBar
    │   ├── HeroAvatar_Left
    │   └── HeroAvatar_Right
    ├── BoardContainer     ← BoardView.ts
    │   └── TileRoot
    └── ActionBar
        └── Btn_Skill      局中无「下一关」
```

## Prefab 规划（占位目录）

- `assets/prefabs/lobby/HeaderBar.prefab`
- `assets/prefabs/lobby/BottomTabBar.prefab`
- `assets/prefabs/lobby/CampPanel.prefab`
- `assets/prefabs/hero-select/HeroCard.prefab`
- `assets/prefabs/battle/BattleHUD.prefab`

M0 可在 Creator 中由上述层级另存为 Prefab。
