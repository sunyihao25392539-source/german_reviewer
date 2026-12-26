# 架构

这是以后微信小程序复习模块的原型。核心算法不碰页面，平台相关的事收在两个很小的接口后面。没有框架，也没有构建步骤：浏览器和 Node 都直接加载 ES module。

```
index.html          页面壳，lang="zh-Hans"
styles.css          样式
ui/app.js           把一次作答接到存储和同步
ui/render.js        只根据 view model 画 DOM，不读答案字段
core/quiz.js        四步流程、揭晓时机、进度 hydrate
core/scheduler.js   混排、造句选题、1/2/4/7 天建议
core/grade.js       默写评分、变音符、冠词、逐字母 diff
core/result.js      结果 JSON v1
core/round.js       轮次 JSON v1 的解析和校验
core/vocab.js       词库快照、筛选、待同步变更、原型提示
core/report.js      题目反馈、知识点提问的 JSON
adapters/storage.js 存储接口 + localStorage（非默认仓库按 owner/repo 加前缀）
adapters/sync.js    同步接口 + GitHub Issue（owner/repo 与可选 Token 来自设置）
adapters/config.js  助手、仓库、Token、URL 参数
adapters/setup.js   初始化清单和可复制指令
data/builtin-round.js
```

依赖方向只有一条：`ui` → `adapters` → `core`。`core` 不引用 `adapters` 或 `ui`，也不出现 `window`、`document`、`localStorage`、`fetch`。

## 存储接口

`adapters/storage.js`

```js
// 三种方法。失败时 getItem 返回 null，setItem/removeItem 返回 false，不抛错。
getItem(key: string): string | null
setItem(key: string, value: string): boolean
removeItem(key: string): boolean
```

现在的实现是 `createLocalStorageAdapter(localStorage)`。测试用 `createMemoryStorage()`。以后微信端写成 `wx.getStorageSync` / `wx.setStorageSync`，方法名保持这三个。

进度的读写：

```js
progressKey(roundId)          // german-review:progress:<id>
readProgress(storage, roundId)
writeProgress(storage, round, state)
```

`writeProgress` 会把整份轮次快照和作答状态一起存下，并更新 `german-review:last`。

## 同步接口

`adapters/sync.js`

```js
loadLatestRound(): Promise<
  | { ok: true, round, label, via: 'github', number }
  | { ok: false, reason: 'offline' | 'rate-limit' | 'empty' | 'invalid' | 'http' }
>
```

`createGitHubSync({ owner, repo, token, fetchImpl, timeoutMs })` 读配置里的仓库。有 Token 时带上 `Authorization`；没有 Token 时仍走公开 REST：

`GET /repos/{owner}/{repo}/issues?state=open&labels=round&sort=created&direction=desc`

忽略带 `pull_request` 的条目。只校验最新的一张；正文里第一个能通过 `validateRound` 的 ` ```json ` 块才算数。超时、断网、403/429 且速率用尽，都返回 `ok: false`，页面改用本机快照或内置第一轮。

没有 Token 时，提交结果不走 API。同步层把结果拼成新建议题的 URL：

```js
prepareSubmission(round, state, date) => { doc, title, body, url }
```

`url` 最长约 7000 字符。先尝试一整份；拼写太长就先缩短 `spTyped`。整份仍然放不下时，拆成多段，每段带 `part` / `parts`，并给出一张只写说明的空白议题链接。一段之内仍是先缩短 `spTyped`，最后才缩短 `senTyped`。结果里不写 `sen`。JSON 本身由 `core/result.js` 的 `buildResultDocument` 生成，适配器不改字段含义。

读轮次：先请求打开的 `round` 议题列表（1 次）。正文里 `parts > 1` 时再请求该议题的评论（1 次，`per_page=100`）。同一 `number` + `updated_at` 已在本地缓存时，不再请求评论。列表或评论失败时，用 `german-review:round:<roundId>` 里的缓存。

有 Token 时，结果、题目反馈、知识点提问和词库变更都可以 `POST /repos/{owner}/{repo}/issues`。`loadLatestVocab` 读最新一张打开的 `vocab` 议题，规则与 round 相同：单段一次请求，`parts > 1` 再拉评论，并按 `updated_at` 使用本机缓存。

微信端以后把 `loadLatestRound` 换成云函数拉轮次，把 `prepareSubmission` 换成云函数收结果即可。评分和流程不用动。

## 轮次与结果

`core/round.js`

```js
extractJsonBlocks(markdown) => object[]
validateRound(data) => { ok: true, round } | { ok: false, errors }
```

`core/result.js`

```js
localISODate(now?) => 'YYYY-MM-DD'
buildResultDocument(round, state, date, { spellLimit?, sentenceLimit? }) => ResultV1
fenceJson(doc) => string
```

字段说明见 `docs/data-format.md`。

## 流程

`core/quiz.js` 的状态机。阶段：`intro` → `flip` → `mc` → `spell` → `sentence` → `done`。造句只抽最多 8 个带 `sen` 的词；一个都没有就跳过。

```js
initialState(round)
hydrate(round, saved)          // 坏数据退回 intro，不抛错
start(state)
toggleFlip(state)
commitFlip(state, round, 'know' | 'fuzzy' | 'unknown')  // 记下并进入下一张
answerMc(state, round, optionIndex)   // 第二次点击无效
setTyped(state, text)
answerSpell(state, round, raw)
giveUpSpell(state, round)
revealSentence(state, round)     // 记下 senTyped，并展示参考答案和学生原句
continueSentence(state, round)   // 进入下一句，不写 sen
advance(state, round)
markSubmitted(state)
restart(round)
present(round, state, now?)    // 给界面的 view model
presentFeedback(round)         // 上一轮 feedback；没有则是 []
```

`present` 在作答前不带上正确答案：翻卡背面、`mc.correct` / `mc.why`、默写的 `verdict` 和 `note`、造句的 `ref` / `points`、以及词条上的 `fb` 都是 `null`。界面只画这份 view model，不自己去读 `item.mc.ans`。轮次顶层的 `feedback` 是上一轮已经批过的句子，开始前就可以看。

混排在 `core/scheduler.js`。翻卡用原顺序，选词义步长 5，默写步长 7（19 个词时与 19 互质，每个词恰好出现一次）。步长和词数不互质时，改成错题 / 新词 / 旧词交错，避免丢掉词。造句队列按错题和错答加分，取前 8，再按默写顺序排回去。

## 评分

`core/grade.js` 的 `gradeSpelling(item, raw)`：

1. 空答案：错，并给出逐字母 diff。
2. 与 `answers` 完全一致：对。
3. 只是大小写不同：算对，名词会提示首字母大写。
4. 把 äöüß 折成 ae/oe/ue/ss 后一致：算对，并写出标准形式。
5. 命中 `alts`：算对，用 `altMsg`。
6. 名词漏了冠词，或冠词不是 `art`：错，文案点明缺了还是错了。比较时同样接受 ae/oe/ue/ss。
7. 与标准答案编辑距离 ≤ 2：错，标成「很接近」并做 diff。
8. 其余：错，并做 diff。

`ok: true` 才会让结果里的 `sp` 为 `true`。冠词问题是 `ok: false`。

## 界面

`ui/app.js` 在每次作答和每次按键后调用 `writeProgress`。重新打开时：

- 在线轮次读成功，且本机有同一 `roundId` 的未完成进度：用当时的轮次快照续上（题目中途被改也不会把人带到另一题）。
- 在线失败：用 `german-review:last` 指向的快照。
- 都没有：默认仓库用内置第一轮，从头开始。其他仓库若还没有 round 议题，显示等待第一轮，不套用别人的词表。

「重新开始本轮」会清掉该 `roundId` 的进度。「提交结果」是一个真实链接（`target=_blank`），点击时把 `submitted` 写成 `true`。复制失败时，同一段文本会显示在页面上。

名词颜色：`der` 蓝、`die` 红、`das` 绿。翻卡用 CSS 3D（`preserve-3d` + `rotateY`），右滑认识、左滑不认识、下滑模糊，按钮等价。
