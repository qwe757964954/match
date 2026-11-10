# resources

Cocos Creator 内置的默认 Asset Bundle（目录名必须是 assets/resources，优先级 8）。

本包放需要跨界面共享、或可按路径动态加载的资源：

- configs/ 关卡、英雄、技能、建筑表
- textures/ 界面切图、营地立牌、棋盘宝石与障碍、提示特效
- audio/ 消除、连锁、落子音效

大厅、选将、对局预制体仍在自定义 Bundle lobby / hero / battle 里，脚本留在主包。共享切图放在优先级更高的 resources 里，三个界面包只保留引用，避免重复打包。

动态加载使用相对本目录、且不含扩展名的路径，例如 resources.load("configs/heroes", JsonAsset)。
