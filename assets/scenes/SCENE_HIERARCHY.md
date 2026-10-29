# 场景节点命名（对照效果图 battle / camp / select）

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
│   ├── Panel_Adventure    冒险 Tab 内容
│   ├── Panel_Camp         营地 Tab（默认显示）
│   │   ├── Building_Barracks   兵营
│   │   ├── Building_MainHall   主殿
│   │   ├── Building_Tavern     酒馆
│   │   ├── Building_Blacksmith 铁匠铺
│   │   └── Building_Warehouse  仓库
│   └── Panel_Hero         英雄 Tab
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
    ├── Header_SelectHero
    ├── HintBox
    ├── HeroGrid
    │   └── HeroCard_0 … HeroCard_5
    ├── Btn_ConfirmBattle
    └── Overlay_Blacksmith （可跳过）
        └── Btn_SkipBlacksmith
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
