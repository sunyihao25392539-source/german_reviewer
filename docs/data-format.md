# 数据格式

网页和更新词库的助手之间通过 GitHub Issue 交换 JSON。本文是最终约定。本地进度不进 Issue。

## 和初稿的差异

初稿见仓库外的 `webapp-notes`。下面这些是落地时定下来的，以本文为准：

1. **结果 JSON 的字段名没有改。** 还没做的键直接省略，不写 `null`。练完时 `items` 包含本轮每一个词；中途提交只包含已经有作答的词。
2. **新增可选顶层字段 `cut`。** 只有为了把预填 Issue 的 URL 压到 7000 字符以内、缩短了 `spTyped` 或 `senTyped` 时才出现，值为 `true`。被缩短的字符串保留开头，末尾加 `…`。没有缩短时不要写这个字段。
3. **放弃默写**（按钮「不会，看答案」）时 `sp` 为 `false`，`spTyped` 为 `（不会）`。
4. **`spTyped` / `senTyped` 先做规范化再保存：** 去掉首尾空白、把连续空白收成一个空格、去掉结尾的 `.` `!` `?` `。` `！` `？`。所以句号不会出现在结果里。
5. **Issue 正文只有一个 ` ```json ` 代码块**，前面不加说明文字，避免中文把 URL 撑爆。标题、标签、指派仍在 query 里。
6. **日期 `date` 用浏览器本地日历**，不是 UTC。
7. **造句不再自评。** 结果里不要写 `sen`。有 `senTyped` 就是待批改。批改写在下一轮的 `feedback`（见下文），不是写回这张结果。
8. **缩短顺序：** 为了把 URL 压进 7000 字符，先缩短或丢掉 `spTyped`。只有这样仍然超长时，才缩短 `senTyped`。句子尽量原样保留。
9. **轮次 JSON 增加可选批改，旧轮次不用改。** 没有 `feedback` 的轮次（例如 `r-20261208-1`）仍然合法。读不到、或最新一条 open `round` 议题不合法时，用内置第一轮 `r-20261201-1`。只看最新的一条，不会退回更旧的议题。
10. **大轮次可以拆成正文加评论。** 议题正文和每条评论各自最多 65536 字符。一段围栏 JSON 请控制在 60000 字符以内。没有 `parts` 的旧轮次仍然是一整份，不必加评论。
11. **大结果可以拆成多段。** 预填 Issue 的 URL 仍以 7000 字符为限。放得下就还是一段，不写 `part`。放不下就分成多段，每段都有 `part` 和 `parts`。标签仍是 `result`，指派不变。
12. **本地进度是另一份文档**（见文末），只存在这台浏览器的 `localStorage`。成功读到的轮次也会按 `roundId` 缓存；接口失败时用这份缓存，不再多打一次评论接口。

## 结果 JSON（网页 → Issue，schema v1）

打开的地址：

`https://github.com/sunyihao25392539-source/german_reviewer/issues/new`

| query | 值 |
| --- | --- |
| `title` | `复习结果 <roundId> <YYYY-MM-DD>` |
| `labels` | `result` |
| `assignees` | 当前仓库的 owner。默认仓库仍是 `sunyihao25392539-source` |
| `body` | 一个 json 代码块，内容如下 |

```json
{
  "v": 1,
  "roundId": "r-20261201-1",
  "date": "2026-12-06",
  "items": [
    {
      "id": "ebenfalls",
      "flip": "know",
      "mc": true,
      "sp": true,
      "spTyped": "ebenfalls",
      "senTyped": "Ich wohne ebenfalls in Aachen"
    }
  ]
}
```

| 字段 | 含义 |
| --- | --- |
| `v` | 固定 `1` |
| `roundId` | 本轮 id，和轮次 JSON 相同 |
| `date` | 点击「提交结果」当天的本地日期 |
| `cut` | 可选。`true` 表示有的作答被截断 |
| `items[].id` | 词条 id |
| `items[].flip` | `know` 认识、`fuzzy` 模糊、`unknown` 不认识。没做就省略 |
| `items[].mc` | 选词义对错，布尔值 |
| `items[].sp` | 默写是否算对。变音符用 ae/oe/ue/ss、以及仅大小写不同，都算对（`true`），页面上仍会提示标准写法。漏冠词或冠词错误是 `false` |
| `items[].spTyped` | 规范化后的默写。放弃时为 `（不会）` |
| `items[].senTyped` | 规范化后的句子。出现这个字段就表示造句待批改。不要写 `sen` |

没有造句的词（例如 `paket`）不会出现 `senTyped`。空字符串也会省略。

页面上的「建议下次复习」**不写入**这份 JSON，也不看造句对错。间隔只看翻卡、选义和默写：选义或默写错了 → 1 天；翻卡不是认识 → 2 天；错题线索即使全对 → 2 天；新词全对 → 4 天；旧词全对 → 7 天。

## 造句批改（下一轮 JSON）

批改发生在结果提交之后。助手读这张结果里每个带 `senTyped` 的词，把批改写进**下一轮**的轮次 JSON。本轮页面不打分。

轮次可以多一个可选数组 `feedback`。没有这个字段的旧轮次完全合法。

```json
{
  "v": 1,
  "roundId": "r-20261208-1",
  "created": "2026-12-08",
  "feedback": [
    {
      "id": "ebenfalls",
      "de": "ebenfalls",
      "zh": "我也住在亚琛。",
      "typed": "Ich wohne ebenfalls in Aachen",
      "verdict": "ok",
      "fix": "Ich wohne ebenfalls in Aachen.",
      "why": "句子是对的。ebenfalls 放在动词后面，动词仍然第二位。"
    },
    {
      "id": "trotzdem",
      "de": "trotzdem",
      "zh": "下雨了，我还是去跑步。",
      "typed": "Obwohl es regnet, gehe ich joggen.",
      "verdict": "alt",
      "fix": "Es regnet. Trotzdem gehe ich joggen.",
      "why": "这句话语法是对的，但用的是 obwohl，不是 trotzdem。trotzdem 是副词，放句首时动词紧跟第二位。"
    },
    {
      "id": "verschicken",
      "de": "verschicken",
      "typed": "Ich habe gestern mein Freund ein Paket verschickt.",
      "verdict": "partial",
      "fix": "Ich habe gestern meinem Freund ein Paket verschickt.",
      "why": "时态和 verschickt 都对。mein Freund 要改成三格 meinem Freund，因为是「寄给谁」。"
    },
    {
      "id": "nicht",
      "de": "nicht",
      "typed": "Ich gehe nicht heute zur Uni.",
      "verdict": "wrong",
      "fix": "Ich gehe heute nicht zur Uni.",
      "why": "nicht 贴在 heute 前面，意思变成「不是今天去」。整句否定时，heute 在前，nicht 放在 zur Uni 前面。"
    }
  ],
  "items": []
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 上一轮那个词的 id |
| `de` | 是 | 词条，给批改页做标题 |
| `zh` | 否 | 当时的中文题目。不写就省略 |
| `typed` | 是 | 学生提交的句子，用结果里的 `senTyped`。可以是空字符串 |
| `verdict` | 是 | `ok` 对、`alt` 对但用法不同、`partial` 部分对、`wrong` 不对 |
| `fix` | 是 | 改后的句子。`ok` 时可以只补标点，不要留空 |
| `why` | 是 | 中文说明，可以好几句 |

同一个对象也可以挂在某个词上，字段名是 `fb`（不是 `feedback`）。页面只在学生写完这句、看到参考答案之后才显示 `fb`，避免把改写提前漏出来。

```json
"fb": {
  "id": "ebenfalls",
  "de": "ebenfalls",
  "typed": "Ich wohne ebenfalls in Aachen",
  "verdict": "ok",
  "fix": "Ich wohne ebenfalls in Aachen.",
  "why": "句子是对的。只差一个句号，意思没有问题。"
}
```

四种 `verdict` 各一条的样例在 `test/fixtures/sentence-feedback.json`。

## 轮次 JSON（Issue → 网页，schema v1）

新开一个 **open** 议题：标题 `复习轮次 <roundId>`，标签 `round`，正文一个 json 代码块。发布新轮次时关掉上一张 `round` 议题。网页读的是最新一张打开的 `round` 议题。上一轮造句批改是可选的顶层 `feedback`，不写也能过校验，格式见上一节。

```json
{
  "v": 1,
  "roundId": "r-YYYYMMDD-n",
  "created": "YYYY-MM-DD",
  "items": []
}
```

`items[]` 每一项：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 本轮内唯一 |
| `de` | 是 | 德语词条 |
| `art` | 名词必填 | `der` / `die` / `das`。非名词不要写 |
| `pos` | 是 | 词性，显示用 |
| `zh` | 是 | 中文义 |
| `info` | 是 | 字符串数组，翻到背面才显示 |
| `ex` | 是 | 长度正好为 2：`[德语句, 中文翻译]` |
| `tag` | 是 | `error` 错题线索、`new` 近期新词、`old` 旧词 |
| `why` | 是 | 为什么选进这一轮。开始页能看到，做题时不展示 |
| `mc` | 是 | `{ q, options, ans, why }`。`options` 至少 2 条，`ans` 是正确选项下标 |
| `sp` | 是 | `{ prompt, answers, note, alts?, altMsg? }`。`answers[0]` 是要展示的标准写法。`alts` 是也算对的别的写法 |
| `sen` | 否 | `{ zh, ref, points }`。没有这个字段的词不进造句。这是题目，不是批改 |
| `fb` | 否 | 上一轮这句的批改，形状和 `feedback[]` 的一项相同。学生提交本句之后才显示 |

题目里如果 `mc.q` 含有「写法」，页面不显示德语词头，避免把答案漏在题干上（例如 `das Paket`）。`sp.prompt` 里如果有 `____`，默写页只显示这句填空，不另显示中文义。

内置第一轮是 `r-20261201-1`（`created` 为 `2026-12-01`），19 个词，数据在 `data/builtin-round.js`。词数没有上限。步长和词数不互质时，页面会改成错题、新词、旧词交错，不会丢词。

## 大轮次怎么拆（发布）

GitHub 限制：议题正文最多 65536 字符，每条评论也最多 65536 字符。页面只发两次请求：一次拉取打开的 `round` 议题，仅当正文声明 `parts > 1` 时再拉一次评论（`per_page=100`，所以评论不要超过 100 条）。未登录的接口限额是每个 IP 每小时 60 次。同一议题的 `updated_at` 没变时，页面用本地缓存，不再拉评论。

一段围栏后的 JSON 请不超过 **60000** 字符（给 ` ```json ` 围栏和一点说明留余量）。18 个词大约 28KB，大约 30 个完整词条是一段比较稳的上限；以实际字符数为准，不要写死词数。

**放得下一段时，和以前完全一样：** 正文一个 ` ```json `，不要写 `parts`，不要为了分段去发评论。

**放不下时：**

1. 正文是第 1 段。它带轮次头、可选的 `feedback`、`parts`（总段数）和这一段的 `items`。
2. 其后每一段各发**一条评论**，正文只有一个 ` ```json `，不要写别的说明：

```json
{"part": 2, "items": []}
```

`part` 从 2 连续排到 `parts`。不要把第 1 段再贴进评论。评论的先后顺序无所谓，页面按 `part` 拼接。缺一段、或同一 `part` 出现两次，这一轮视为无效，页面不会用半份词表。

正文示例（后面还有第 2 段评论）：

```json
{
  "v": 1,
  "roundId": "r-20261209-1",
  "created": "2026-12-09",
  "parts": 2,
  "feedback": [],
  "items": []
}
```

`feedback` 只放正文，不放进评论。`parts` 必须等于 1（正文）+ 评论段数。发布后若再改评论，GitHub 会更新议题的 `updated_at`，页面会重新拉评论。

## 大结果怎么拆（提交）

预填链接的上限仍是 **7000** 字符。页面按这个顺序处理：

1. 一整份、作答全文都放得进 URL：还是一张议题，**不写** `part` / `parts`。
2. 全文放不下，但丢掉或缩短 `spTyped` 之后放得下：仍是一张议题，必要时 `cut: true`。`senTyped` 在这一步保持原样。
3. 句子本身放不下：按词条顺序拆成多段。每段的 URL 都不超过 7000。只有某一段里连一个词的全文都放不下时，才缩短这一段的 `senTyped`。

多段时，每一段都是一张可以单独打开的新建议题（`labels=result`，`assignees=sunyihao25392539-source`），标题是 `复习结果 <roundId> <YYYY-MM-DD> (<part>/<parts>)`。JSON：

```json
{
  "v": 1,
  "roundId": "r-20261209-1",
  "date": "2026-12-09",
  "part": 1,
  "parts": 3,
  "items": []
}
```

各段的 `items` 互不重叠，按 `part` 从小到大接起来就是全部要交的词。没有 `parts` 字段就表示这份结果已经完整，不要再等别的段。

页面同时提供「复制全部结果」和「打开空白议题」。空白议题的正文只有一句说明，不含大段 JSON。若改用这一张议题交卷：第一段 json 放正文，后面每一段各一条评论，评论里仍然是带 `part` 的那一份 JSON。

批改程序读到 `parts` 大于 1 时，先不要按半份结果批改。等同一个 `roundId` + `date` 的 `part` 1..`parts` 都到齐（多张 `result` 议题，或同一张议题的正文加评论）再合并。`part` 相同的只留一份。

## 本地进度（不进 Issue）

默认仓库 `sunyihao25392539-source/german_reviewer` 仍用原来的键，已有进度可以继续读：

键：`german-review:progress:` + `encodeURIComponent(roundId)`  
指针：`german-review:last` = 最近一次的 `roundId`

其他仓库把同一套键放到 `german-review:repo:<owner>/<repo>:` 下面，避免互相覆盖。设置本身（助手、仓库、Token）存在 `german-review:settings`，Token 不进 URL。

```json
{
  "v": 1,
  "savedAt": "2026-12-06T12:00:00.000Z",
  "round": {},
  "state": {
    "v": 1,
    "roundId": "r-20261201-1",
    "stage": "flip",
    "pos": 1,
    "results": {},
    "sentenceQueueIds": [],
    "flipped": false,
    "pick": null,
    "typed": "",
    "verdict": null,
    "revealed": false,
    "submitted": false
  }
}
```

`stage` 取 `intro`、`flip`、`mc`、`spell`、`sentence`、`done`。`round` 是开始这次进度时的轮次快照，做到一半时即使议题被改过，也会按这份快照续上。`submitted` 在点过「提交结果」之后为 `true`。

每答一题，以及默写/造句的草稿，都会立刻重写这份记录。词再多也按 `roundId` 存，做到第几题就从第几题继续。

另外，最近一次从 GitHub 成功拼好的轮次缓存在 `german-review:round:<roundId>`，指针是 `german-review:round-cache`。内容是 `{v:1, number, updatedAt, round}`。这不是进度，只是接口失败时的词表备份。非默认仓库同样加 `repo:<owner>/<repo>:` 前缀。

词库快照缓存在 `german-review:vocab`，未同步的词库变更缓存在 `german-review:vocab-pending`。

## 题目反馈（网页 → Issue，schema v1）

学习页上的「反馈」只报告题目或词条需要改正的地方。标题 `题目反馈 <roundId> <item.id>`，标签 `fix`，指派仓库主人。正文一个 json 代码块：

```json
{
  "v": 1,
  "type": "fix",
  "roundId": "r-20261201-1",
  "date": "2026-12-26",
  "stage": "mc",
  "item": { "id": "paket", "de": "Paket", "zh": "包裹" },
  "question": "“包裹”的正确写法（含冠词）是？",
  "category": "wrong_answer",
  "note": "选项 B 把冠词写错了"
}
```

`stage` 为 `flip` / `mc` / `spell` / `sentence`。`category` 为 `wrong_answer`（题干/答案有误）、`lemma_form`（原型/词形不对）、`meaning`（中文释义不准）、`other`。这不是知识点提问。

## 知识点提问（网页 → Issue，schema v1）

「提问」用来问语法、词性或用法。标题 `知识点提问 <item.de>`，标签 `question`。正文：

```json
{
  "v": 1,
  "type": "question",
  "roundId": "r-20261201-1",
  "date": "2026-12-26",
  "stage": "flip",
  "item": { "id": "automat", "de": "Automat", "zh": "自动售货机；机器" },
  "question": "Automat",
  "ask": "词性/冠词怎么记？"
}
```

助手应在对话里回答，不要把它当成改题。

## 词库快照（Issue → 网页，schema v1）

保持一张打开的议题，标题 `词库快照`，标签 `vocab`。页面读最新一张。正文：

```json
{
  "v": 1,
  "updated": "2026-12-26",
  "total": 267,
  "entries": [
    {
      "id": "automat",
      "de": "der Automat",
      "art": "der",
      "pos": "名词",
      "plural": "die Automaten",
      "forms": "n-Deklination",
      "zh": "自动售货机；机器",
      "known": "模糊",
      "next_review": "2026-12-27",
      "source": "grok-bot-chat",
      "note": ""
    }
  ]
}
```

`de` 必须是原型：名词用单数，复数放 `plural`；动词用不定式。听到 `die Automaten` 时，应收录 `der Automat`，不要把复数当成词条本身。

词很多时，按大轮次同样拆分：正文带 `parts`，评论为 `{"part": n, "entries": [...]}`。没有 vocab 议题时，页面仍可浏览当前轮次并提交变更。

## 词库变更（网页 → Issue，schema v1）

标题 `词库变更 <YYYY-MM-DD>`，标签 `vocab-edit`。正文：

```json
{
  "v": 1,
  "type": "vocab-edit",
  "date": "2026-12-26",
  "ops": [
    { "op": "add", "entry": { "de": "der Automat", "art": "der", "pos": "名词", "plural": "die Automaten", "forms": "n-Deklination", "zh": "自动售货机；机器", "note": "" } },
    { "op": "update", "id": "automat", "entry": { "zh": "自动售货机" } },
    { "op": "delete", "id": "automat" }
  ]
}
```

助手按 `ops` 更新词库，规范化原型，再发布新的 `vocab` 快照。
