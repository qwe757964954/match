# 前后端改进优化规范

适用「英雄营地消消」（Cocos Creator **3.8.8+**、TypeScript 严格模式、竖屏 720×1280）。维护人数 **2–5**。目标平台：**微信小游戏**、**抖音小游戏**。

本文件是改进时的执行规则。契约以当前代码为准：`assets/scripts/platform/`、`assets/scripts/battle/board/BoardModel.ts`、`assets/scripts/battle/BoardView.ts`。沿用现有 HTTP 适配器，不另起后端；沿用现有存档 JSON，不另起一套领域模型。

## 1. 范围与目标

改动只服务三件事：

- **性能**：首包能进大厅，对局连消时帧率稳住。
- **可靠**：登录、读档、写档失败时，本地档仍能预览和继续玩。
- **可维护**：平台差异停在 `PlatformAdapter`，棋盘规则停在 `BoardModel`，表现停在 `BoardView`。

微信与抖音共用领域数据和存档 JSON。平台差异只写在 `WechatPlatformAdapter` 与 `DouyinPlatformAdapter`。

## 2. 前端改进与优化

运行入口是单场景 `Main`。大厅 / 选将 / 对局是 Bundle 预制体 `LobbyView` / `HeroSelectView` / `BattleView`，由 `SceneRouter` 在 `ViewRoot` 下加载；切界面放到本帧结束，避免点击回调里拆掉 Camera。

### 包体与分包

- 启动包只放大厅壳、`UiTokens`、进第一局之前必须显示的图。战斗图集、音效、`main_04` 及以后的关卡资源用 Asset Bundle 或小游戏分包，进入 `Battle` 前加载。
- 加资源时先回答：会不会进首包。会进首包就在 PR 里写理由。
- `settings/v2/packages/builder.json` 尚未配置分包。第一次加 bundle 单独开 PR，并写上首包体积变化。

### 对象池

- 连消飘字走 `BoardView` 的 `floatPool`（`acquireFloatNode`）。播完失活并还池。
- 棋盘格挂在 `TileRoot` 下复用。连消过程中不要整盘 `destroy` 再重建。
- 新的粒子、碎裂、飘字先有池再合入。对局路径上每步 `new Node` 且不回收的写法不合入。

### 切换战斗与大厅时释放贴图

- 离开 `Battle` 时释放只有战斗在用的 `SpriteFrame` 和 `AudioClip`。大厅与战斗不要同时常驻两套大图集。
- 释放放在离场路径：`BoardView` 或 `BattleHudController` 的 `onDestroy`，或 `SceneRouter` 切出之后。连消 tween 的回调里不释放资源。
- 现状：`BoardView.onDestroy` 只解绑触摸。补释放时按上面两条做。

### 低端特效档

- 只做两档：`default` 与 `low`。低档关掉连消粒子、缩短飘字、跳过提示呼吸。
- `BoardView` 只读一个布尔。机型判断放在平台层，由适配器传入。
- 尚未分档。实现时不要在视图里按机型字符串分支。

### Drawcall 与首帧

- 同屏宝石共用图集和一种材质。冰、锁链、箱子的叠层可以保留，不给每格单独材质。
- 从 `GameBootstrap.onLoad` 到大厅可点：不加载战斗包，不算棋盘解。
- 帧率保持 `game.frameRate = 60`。大厅不用满屏粒子占首帧。

### 触摸热区

- 棋盘只用 `TOUCH_START` / `TOUCH_MOVE` / `TOUCH_END` / `TOUCH_CANCEL`。
- 热区不小于格子（`cellSize`）。跟手阈值 `FOLLOW_THRESHOLD = 6`，滑动阈值 `SWIPE_THRESHOLD = 16`。改这两个数之前，在微信和抖音开发者工具里各滑一次。
- `busy === true`（交换或回弹进行中）时丢掉新手势。

### BoardModel 与 BoardView

- `BoardModel` 是纯数据，不导入 `cc`。它负责交换是否合法、三消、重力、补子，并用 `npm test` 覆盖。
- `BattleSession` 持有 model，产出 `BattleViewState`（步数、胜负、怒气、目标）。
- `BoardView` 只做动画和输入，用 `setSwapHandler` 把交换交回会话。视图不改格子、不扣步、不算匹配。
- 弹出、飘分、音效放在 `matchFeel`、`BoardView`、`MatchFeelAudio`，不写回 model。

### 结算与连消期间的主线程

- 匹配和重力在 `BoardModel` 里算完，把 `CascadeStep` 交给视图播放。
- tween 和组件 `update` 里不做这些事：解析大段 JSON、调用 `saveCloud`、`assetManager.load`、全盘扫描组件。
- 写档放在对局进入 `win` 或 `lose` 之后（第 3 节），不插在连消中间。

## 3. 后端与平台契约

不新起服务。云存档只走 `HttpCloudApi`，基址 `MVP_API_BASE = http://127.0.0.1:8787`（与 hero-camp-server 对齐）。业务只依赖 `PlatformAdapter`。

README 里「适配器只是 localStorage 桩」已过时。登录和存档以本节为准。

### 适配器是唯一平台边界

`PlatformTypes.ts` 里的方法：

| 方法 | 行为 |
|------|------|
| `login()` | `POST /v1/auth/login`；失败则清 token，退回各端 stub 用户 |
| `loadCloud()` | 有 token 先 `GET /v1/save`；失败或无档再读本地 |
| `saveCloud()` | 先写本地，有 token 再 `PUT /v1/save` |
| `share()` | 字段见下；真分享 API 尚未接入 |
| `getLaunchQuery()` | 只读启动 query 中的字符串 |
| `fetchConfigVersion()` | `GET /v1/config/version`；失败返回 `null` |
| `vibrateShort()` | 可选，尚无实现 |

`detectPlatformAdapter()`：存在 `wx` 用微信，存在 `tt` 用抖音，否则 Editor。

`getSystemInfo`、`onShow`、`onHide` 还不在适配器上。安全区在 `SafeAreaHelper`：默认 top 88、bottom 34（设计分辨率 720×1280），`fromMiniGameSystemInfo` 把系统信息映射成 inset。补系统信息或前后台生命周期时，加在 `PlatformAdapter` 上，由适配器把结果交给 `SafeAreaHelper`。`domain`、`battle`、`lobby` 不出现 `wx` 或 `tt`。

### 登录、云存档、分享的双端字段

两端共用同一份 JSON。

登录 `POST /v1/auth/login`：

- `platform`：抖音为 `douyin`；微信和 Editor 为 `wechat`（`loginPlatformForApi`）。
- `code`：微信 `wx-dev-stub`，抖音 `tt-dev-stub`，Editor `editor-dev`。接真登录时只替换 code 的来源，请求字段保持这两项。
- 响应：`token`、`openId`、`expiresIn`。token 存在 `hero_camp_match3_token_v1`。
- 成功时用服务端 `openId` 覆盖 stub。`nickName` 仍用各端 stub（微信玩家 / 抖音玩家 / Editor）。

`PlatformUser`：`openId`，可选 `nickName`、`avatarUrl`。

`SharePayload`：`title`，可选 `imageUrl`、`query`。微信和抖音桩打日志并返回 `true`；Editor 走基类，返回 `false`。接真分享时保持这三个字段，在各自子类里调用平台 API。

存档体 `CloudSavePayload`：

- `version`：存档 schema，新建档为 `1`
- `updatedAt`：毫秒时间戳
- `progress`：`PlayerProgressSnapshot`

`progress` 字段：`level`、`wood`、`ore`、`unlockedHeroIds`、`selectedHeroIds`、`mainlineStage`、`firstDefeatBlacksmithUsed`、`barracksLevel`、`barracksTutorialDone`、`pendingBarracksOnly`、`smithNarrativeSeen`。缺省值只写在 `createDefaultProgress`。

代码里没有 `PlayerProfile`、`HeroInventory`、`CampState`、`LevelProgress` 四个类型。玩家、英雄、营地、关卡进度都在这一份 `PlayerProgressSnapshot` 里。以后若拆类型，序列化结果仍然是这一份 payload，并遵守下面的版本规则。

### 脏标记、防抖、战斗结束强同步

现状：只有 `bootstrapSave` 在没有存档时调用 `saveCloud`。对局结束不会上传，也没有脏标记。

此后新增的写档按下面做，由单一拥有者发起（当前启动链是 `GameBootstrap`）。`BoardView` 不调用 `saveCloud`。

- 进度变化只把存档标脏，不立刻 PUT。
- 停止操作后约 1–2 秒，合并成一次 `saveCloud`。
- 对局进入 `win` 或 `lose` 时取消防抖，立刻 `saveCloud`。
- 接上 `onHide` 之后，进入后台时同样立刻 `saveCloud`。
- 战斗和大厅只通知「进度变了」。定时器和脏标记留在存档拥有者。

### 错误、重试、离线回落

`saveCloud` 的顺序固定，调用方不再各自包一层：

1. `writeLocalSaveMirror` 写入 `localStorage`，键名 `hero_camp_match3_save_v1`。
2. 无 token：停在本地，不发网络请求。
3. `PUT /v1/save` 成功：以响应体为准。
4. **409**：用服务端 `payload` 覆盖本地（`PlatformAdapter.saveCloud` 的产品口径）。
5. 其他失败：保留刚写入的本地镜像，`console.warn`，不挡住当前界面。

`loadCloud`：云端返回有档则写入本地镜像并采用。云端 `payload` 为 `null`、请求失败、或没有 token 时，读本地镜像。本地也没有，则 `bootstrapSave` 创建 `version: 1` 的新档。

网络失败不在当帧循环重试。下一次防抖，或下一次进入大厅，再 PUT。离线期间的进度留在 `hero_camp_match3_save_v1`。

`PUT` 与 `GET` 的存档体就是 `CloudSavePayload` 本身，不用再包一层业务字段。配置版本响应为 `{ configVersion, forceUpdate? }`，失败时启动流程只打日志，不阻断进大厅。

### 存档 schema 版本

- 只增加可选字段，旧档缺字段时用 `createDefaultProgress` 补齐：不升 `version`。
- 旧客户端读不懂，或字段含义变了：`version` 加 1。在读档路径写迁移函数，并给迁移加 `npm test`。
- 迁移放在平台读档之后、领域规则之前。`ProgressRules` 拿到的是迁移完成的 `PlayerProgressSnapshot`。

### 平台 API 留在适配器内

可以访问 `wx`、`tt`、`fetch(MVP_API_BASE)`、`hero_camp_match3_save_v1`、`hero_camp_match3_token_v1` 的目录只有 `assets/scripts/platform/`。

`domain`、`battle`、`lobby`、`ui` 使用适配器方法或已经算好的 `SafeAreaInsets`。这些目录里不再新增平台全局或存档键。

## 4. 接口变更流程

一次改一类契约，PR 保持小。

- **优先加法**。`PlayerProgressSnapshot` 加可选字段；`PlatformAdapter` 加可选方法（现有 `vibrateShort?`、`fetchConfigVersion?` 即此例）。旧调用点可以不动。
- **谁改哪一层**。HTTP、token、localStorage、`wx` / `tt` 由 `platform/` 改。解锁、编队、关卡规则由 `domain/` 的 `ProgressRules` 改。棋盘规则由 `BoardModel` 改。同一契约的字段和读取方放在同一个 PR 里。
- **破坏性变更**要升 `CloudSavePayload.version`，或新增路径而保留 `/v1`。PR 标题写出「破坏性」（提交前缀可用 `feat!:`），并写明旧档如何迁移、微信和抖音是否同一天发布。两端都走到新读档逻辑之后，再删除旧路径。
- 登录、存档、分享的字段两端一起改。微信和抖音写同一份 JSON。

## 5. 质量门禁

本分支没有 CI 配置。请求评审前在本地执行：

```bash
npm install
npm test
```

流水线变为绿色之后以 CI 为准。CI 为红时，本地通过不能代替合并条件。

| 改了什么 | 要补的验证 |
|----------|------------|
| `BoardModel`、交换、重力、补子、胜负、`ProgressRules`、存档迁移 | 增改 `tests/**/*.test.ts`，并跑 `npm test` |
| `HttpCloudApi` 的字段或状态码 | 能在 Node 里测的映射和迁移要有单测；真机登录在 PR 里写明微信、抖音各验了什么 |
| 只改 tween、布局、文案 | 仍跑 `npm test`，并在开发者工具里点到改过的界面 |
| 包体、分包、图集、对象池、特效档、首帧 | 按下表留下性能记录 |

和性能相关的 PR，描述里写上改前和改后。没有数字，就不算这次优化完成：

- **首屏**：从启动到大厅可点的时间。注明微信或抖音开发者工具，以及机型或模拟器。
- **对局帧**：一次连消（含重力补子）期间帧率是否稳住。注明关卡和档位（`default` / `low`）。
- **包体**：动了 bundle 或大图时，写首包体积变化。

单测不加载 Creator 运行时（`tests/stubs/cc.ts`）。依赖引擎的表现留在开发者工具里看，不塞进 `BoardModel` 测试。

## 6. 升级

阻塞、评审卡住、线上问题用下面的时限。`CONTRIBUTING.md` 合入本分支之后，以其中的「问题升级」为准；时限保持同一套，不另起数字。

- 卡住超过 **4 小时**：拉上相关的人，当场决定继续、拆开、换方案，或停掉。
- 评审或讨论卡住超过 **半天**：直接 @ 负责人，或约一次短同步。
- 已发布的微信或抖音构建出问题：**先止血**（回到上一标签、走 hotfix，或先关掉入口），并在 **24 小时内**写短复盘：现象、影响范围、原因、接下来改什么。

技术债单独记录，不在功能 PR 里顺便大改适配器。
