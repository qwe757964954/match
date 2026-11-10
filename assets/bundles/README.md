# Asset Bundles

单场景 `Main` 下，三个界面预制体按 Bundle 按需加载：

- `lobby` → `LobbyView.prefab`（大厅，常驻实例）
- `hero` → `HeroSelectView.prefab`（选将，每次进入重建）
- `battle` → `BattleView.prefab`（对局，每次进入重建）

脚本仍在主包 `assets/scripts`。配置、切图和音效在内置 `assets/resources` Bundle（优先级 8），三个界面包按依赖引用，不再重复打包。

旧的 `assets/scenes/Lobby|HeroSelect|Battle.scene` 仅作对照，运行入口是 `Main.scene`。
