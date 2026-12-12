# Continuity Porter · 老角色搬运

> 把一张老角色卡里某个人的全部记忆，搬进一张新角色卡的世界。
>
> 跨卡角色连续性迁移插件 for [SillyTavern](https://github.com/SillyTavern/SillyTavern)

---

## 这是什么

在酒馆里换卡时，最痛的不是设定，是**关系**。

你在老卡里陪一个角色走过几百楼——她记得你叫什么、记得那次争吵、记得你送的信物、记得还没说完的那句话。换一张新卡，这些全部归零：新卡的角色不认识你，老卡的那个人则永远停在了旧的世界里。

Continuity Porter 做的事只有一件：**把旧卡里的某个人，连同她的记忆、性格、口癖、与你的关系，完整搬到新卡的世界里。**

它不是把整张角色卡打包带走，而是：

```
旧角色卡（当前打开）
    │
    ├─ ① 按楼层范围读取正文对话    ┐
    ├─ ② 旧卡世界书（WB 编码索引）  ├─→  🧠 LLM 逻辑召回（链式推理筛选）
    └─ ③ 奶数据库 / 总结大纲        ┘         │
                                              ▼
                                    人物「陈墨瞳」专属档案
                                              │
                                              ▼
                                 🌍 契合目标新卡世界观身份调整
                                              │
                                              ▼
                          目标新角色卡世界书（自动写入并绑定）
```

---

## 核心特性

### 🧠 仿奶数据库的 LLM 逻辑召回

不只做字面匹配。以「要搬运的人物名」为锚点，对三类真值索引做**链式推理召回**：

| 编码 | 来源 | 内容 |
| :--- | :--- | :--- |
| `WBxxxx` | 旧卡绑定的世界书 | 设定条目、势力规则、物品来历 |
| `DBxxxx` | 奶数据库业务表 | 重要人物表、全局状态、关系与背包 |
| `AMxxxx` | 奶数据库总结表 / 总体大纲 | 剧情记忆索引 |

召回提示词遵循严格闭合协议（`<thought>` + `<recall>` + `<supplement>`）：

- **先推理**：先列出该人物的别名、称号、代称，再沿因果链找工作单位、信物、宿敌；
- **再筛选**：只输出索引库里**真实存在**的编码，绝不编造；
- **最后补充**：从背景设定里补充外貌、性格、口癖等直接相关事实。

调用失败或关闭开关时，自动降级为本地分词匹配兜底，不会中断流程。

### 📍 按楼层范围提取正文

不再「扫描最近 N 条」这种模糊控制，而是精确到楼层：

- **起始楼层** `0` = 包含第 0 楼开场白；
- **结束楼层** `0` 或留空 = 直到最新一楼。

每条正文都带 `[#N楼]` 标记喂给模型，且抽取提示词强制**只提取属于目标人物名的事实**，不会把整卡其他角色的戏份混进来。

### 🌍 契合目标新卡世界观

性格（`personality`）、语言指纹（`voice`）、与 {{user}} 的关系（`relations`）**100% 锁定不变**；只改造：

- `identity` — 在新世界的合理立足身份
- `state` — 抵达时的地点、处境、当前意图
- `assets` — 原有能力/道具映射到新世界规则
- `openings` — 2~3 个能直接接戏的开篇钩子

另有三种身份模式：**穿越保留记忆**（默认）· **自定义身份** · **随机抽签**。

### 🎨 四套美化主题的悬浮台

不占用酒馆扩展设置面板，右下角悬浮球唤出，移动端整屏抽屉：

| 主题 | 气质 |
| :--- | :--- |
| 🌌 黑曜科技 | 深邃碳晶 + 电光青蓝 |
| 🔮 幻紫魅影 | 赛博霓虹 + 粉紫流光 |
| 🕯️ 暖阳琥珀 | 旧电台古董 + 暖金书斋 |
| ❄️ 极光冰晶 | 北欧磨砂 + 冰蓝极简 |

面板用原生 `<dialog>` + `showModal()` 渲染在浏览器**顶层（top layer）**，免疫祖先元素的 `transform` / `overflow` / `z-index` 剪切——这是移动端「面板打开却只露出一条黑边」问题的根治方案。

---

## 快速开始

### 安装

三选一：

**① 酒馆扩展安装（推荐）**
将本仓库放（或克隆）到：

```
SillyTavern/public/scripts/extensions/third-party/continuity-porter/
```

或使用已构建的 [`continuity-porter.zip`](continuity-porter.zip)：酒馆「扩展管理」→「从 ZIP 安装」。

**② 酒馆助手脚本**
酒馆助手（JS-Slash-Runner）→「脚本管理」→「导入脚本」→ 选择 [`酒馆助手脚本-ContinuityPorter-老角色搬运.json`](酒馆助手脚本-ContinuityPorter-老角色搬运.json)。

**③ 油猴脚本**
用 Tampermonkey / Violentmonkey 安装 [`ContinuityPorter.user.js`](ContinuityPorter.user.js)。

### 使用

1. 在酒馆**打开那张旧角色卡**（读取源就是当前打开的这一张）；
2. 右下角点悬浮球，或用快捷键 `Ctrl/Cmd + Shift + P`；
3. 「要搬运的角色」填人物名（**留空 = 搬旧卡角色本人**；大世界/多角色卡请填具体人物名）；
4. 「目标新角色卡」下拉里选要搬过去的那张新卡；
5. 设置楼层范围、勾选数据源；
6. 点「🚀 一键转移到新角色」，或先「📖 仅提取立传」看一眼档案再手动托生。

档案会持久化在本地 `settings.profLibrary`，可以反复托生到任意新卡，不会重复消耗 API。

---

## API 通道

默认**跟随酒馆当前预设**（继承你的破限提示词），按以下顺序回退：

```
TavernHelper.generate   （跟随当前预设 + 流式）
  → ST.generateQuietPrompt（原生，同样跟随预设）
  → TavernHelper.generateRaw（裸提示词 ordered_prompts）
  → ConnectionManager（仅当确有有效 selectedProfile）
  → ST.generateRaw
```

也可以在面板里切到 🩸 **奶数据库渠道**（`AutoCardUpdaterAPI.callAI`）或 🌐 **自定义 OpenAI 兼容端点**。

### 与双马尾插件（TwinTail v5.x）共同工作

所有生成请求统一携带命名的 `generation_id`：

```
continuity-porter-<task>-<timestamp>
```

双马尾 v5.2.23+ 会按顶层命名空间把同类请求整包归并成一条 **`continuity-porter`** 白名单记录，不会刷出随机指纹。默认以流式发起，完整对接其流式抗截断与断词保护；流式异常会自动降级非流式重试一次。

若在双马尾中启用了「对正文外插件生效」或「仅白名单接管」，建议把 `continuity-porter` 设为**接管**。

---

## 开发

```bash
# 语法与行为回归测试（纯 Node，无浏览器依赖）
node --check index.js
node --check floating.js
node test-dom.mjs

# 构建酒馆助手脚本与成品 ZIP
node bundle-tavern-helper.js
```

| 文件 | 职责 |
| :--- | :--- |
| `index.js` | 业务层：数据采集、逻辑召回、六阶段提炼、世界书写入 |
| `floating.js` | 交互层：悬浮球、面板、主题、双向同步（不含业务算法） |
| `floating.css` | 悬浮层视觉：四套主题 + 作用域隔离的 `--cpf-*` 变量 |
| `style.css` | 酒馆扩展原生设置面板样式 |
| `test-dom.mjs` | 极简 DOM 垫片 + 悬浮台点击开合回归测试 |
| `bundle-tavern-helper.js` | 把 `index.js` + `floating.js` + CSS 打包成酒馆助手脚本 |

`test-dom.mjs` 会真实跑一遍挂载与点击流程，断言 `display / opacity / pointer-events / z-index / 是否在可视区` 五项。**它是这个项目最有价值的一个文件**——悬浮台「看得见点不开」「打开了却看不见」这类问题，全都能在这里复现并拦住。

---

## 兼容性

- SillyTavern：1.12 及以上（依赖 `getContext()` 与扩展 `hooks.activate`）
- 移动端：Safari / Chrome WebView 均可，含全面屏安全区适配
- 可选依赖：
  - [酒馆助手 JS-Slash-Runner](https://github.com/n0vi028/JS-Slash-Runner) — 提供更稳的生成通道
  - [奶数据库 / Auto Card Updater](https://github.com/RTX3060tii/AutoCardUpdater) — 提供 `DBxxxx` / `AMxxxx` 索引
  - 双马尾插件 TwinTail v5.x — 流式抗截断与破限（已适配命名空间）

---

## 许可

MIT
