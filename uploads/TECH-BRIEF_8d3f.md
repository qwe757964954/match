# 英雄营地消消 · 工程搭建简报（M0）

完整方案：https://cursor.com/canvas/store-92cafea9-d1dd-4079-9797-15bc84d538a1/7ab51652-951f-4c4b-9187-08df10f3aef1
IA 线框：https://cursor.com/canvas/store-92cafea9-d1dd-4079-9797-15bc84d538a1/f5fefa48-32f4-4912-903b-5c756c9d84a9
策划（含技能表）：https://cursor.com/canvas/store-92cafea9-d1dd-4079-9797-15bc84d538a1/ea6afb37-05d5-4ae8-82af-27e4d963c346

## 栈
- Cocos Creator 3.8.x + TypeScript 严格模式
- 竖屏 9:16；目标微信小游戏 + 抖音小游戏
- 若云端无 Cocos Creator IDE：搭完整可导入的 Creator 3.8 工程目录结构（package.json / settings / assets / tsconfig），并附 README 说明如何用本地 Creator 打开与构建双端

## 目录
- assets/scripts/battle — BoardModel / BoardView / 特效 / 障碍 / 怒气技能
- assets/scripts/lobby — 三 Tab、选人、铁匠浮层、结算
- assets/scripts/domain — 进度、养成、掉落、关卡表
- assets/scripts/platform — PlatformAdapter（login/loadCloud/saveCloud/share/…）微信+抖音桩
- assets/scripts/ui — tokens（木金壳 + 五系色）、安全区
- assets/configs — 关卡 JSON、英雄/技能表、建筑表

## UI 目标态（对照附图 battle/camp/select）
- 底栏：冒险｜营地｜英雄（无商店）
- 顶栏：等级 + 木材 + 矿石
- 对局全屏：暂停、一主目标、步数、1–2 英雄怒气槽、点头像切技能、局中无下一关
- 选人：锁态卡、共鸣条、品牌金确认出战；确认后铁匠浮层（可跳过）
- 色：壳木金 #C4A574/#6B4F2A/#A8A29E CTA#E8B84A 底#F5EDE0 文#3D3429/#7A6F63；五系火#FF6B5B 冰#4EC6E8 风#5ECF8A 光#FFE566 暗#7B6BE8

## 关卡解锁写死
1 烬蕊单人教学 → 2 怒气强制技 → 3后兵营升1 → 5 赠霜铃仍单人 → 8 N=2 → 10 首败免费铁匠 → ~25–30 影刃锁态

## 技能 ID（8）
烬蕊/炎刃/霜铃/霜羽/风行/岚歌/曜光/影刃 — 配置驱动效果处理器骨架

## M0 完成标准
1. 可被 Cocos Creator 3.8 打开的工程（或等价脚手架 + 明确打开步骤）
2. 大厅三 Tab 空壳场景 + token 常量 + 安全区工具
3. PlatformAdapter 接口 + 微信/抖音桩 + 本地存档
4. BoardModel 核心（交换合法判定、三消匹配、重力补子）+ 单测可跑
5. 关卡 JSON schema + 1–3 关草案配置
6. 英雄/技能配置骨架（8 人）
7. README：如何打开、如何跑单测、如何构建微信/抖音
