# 数据格式

网页和更新词库的助手之间只通过 GitHub Issue 交换两份 JSON。本文是最终约定。本地进度不进 Issue。

## 和初稿的差异

初稿见仓库外的 `webapp-notes`。下面这些是落地时定下来的，以本文为准：

1. **结果 JSON 的字段名没有改。** 还没做的键直接省略，不写 `null`。练完时 `items` 包含本轮每一个词；中途提交只包含已经有作答的词。
2. **新增可选顶层字段 `cut`。** 只有为了把预填 Issue 的 URL 压到 7000 字符以内、缩短了 `spTyped` 或 `senTyped` 时才出现，值为 `true`。被缩短的字符串保留开头，末尾加 `…`。没有缩短时不要写这个字段。
3. **放弃默写**（按钮「不会，看答案」）时 `sp` 为 `false`，`spTyped` 为 `（不会）`。
4. **`spTyped` / `senTyped` 先做规范化再保存：** 去掉首尾空白、把连续空白收成一个空格、去掉结尾的 `.` `!` `?` `。` `！` `？`。所以句号不会出现在结果里。
5. **Issue 正文只有一个 ` ```json ` 代码块**，前面不加说明文字，避免中文把 URL 撑爆。标题、标签、指派仍在 query 里。
6. **日期 `date` 用浏览器本地日历**，不是 UTC。
7. **轮次 JSON 没有改。** 读不到、或最新一条 open `round` 议题不合法时，用内置第一轮 `r-20261201-1`。只看最新的一条，不会退回更旧的议题。
8. **本地进度是另一份文档**（见文末），只存在这台浏览器的 `localStorage`。

## 结果 JSON（网页 → Issue，schema v1）

打开的地址：

`https://github.com/sunyihao25392539-source/german_reviewer/issues/new`

| query | 值 |
| --- | --- |
| `title` | `复习结果 <roundId> <YYYY-MM-DD>` |
| `labels` | `result` |
| `assignees` | `sunyihao25392539-source` |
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
      "sen": "ok",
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
| `items[].sen` | 造句自评：`ok`、`partial`、`wrong` |
| `items[].senTyped` | 规范化后的句子 |

没有 `sen` 的词（例如 `paket`）不会出现造句字段。

页面上的「建议下次复习」**不写入**这份 JSON。间隔规则是：选义或默写错了，或造句自评为错 → 1 天；翻卡不是认识，或造句为部分对 → 2 天；错题线索即使全对 → 2 天；新词全对 → 4 天；旧词全对 → 7 天。

## 轮次 JSON（Issue → 网页，schema v1）

新开一个 **open** 议题：标题 `复习轮次 <roundId>`，标签 `round`，正文一个 json 代码块。发布新轮次时关掉上一张 `round` 议题。网页读的是最新一张打开的 `round` 议题。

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
| `sen` | 否 | `{ zh, ref, points }`。没有这个字段的词不进造句 |

题目里如果 `mc.q` 含有「写法」，页面不显示德语词头，避免把答案漏在题干上（例如 `das Paket`）。`sp.prompt` 里如果有 `____`，默写页只显示这句填空，不另显示中文义。

内置第一轮是 `r-20261201-1`（`created` 为 `2026-12-01`），19 个词，数据在 `data/builtin-round.js`。

## 本地进度（不进 Issue）

键：`german-review:progress:` + `encodeURIComponent(roundId)`  
指针：`german-review:last` = 最近一次的 `roundId`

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

每答一题，以及默写/造句的草稿，都会立刻重写这份记录。
