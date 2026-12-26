# 德语词汇复习

给中文母语、德语从 B1.1 走向 B2 用的复习页，也是以后微信小程序复习模块的原型。界面是简体中文。没有框架，没有构建步骤，浏览器直接打开。

页面地址（启用 GitHub Pages 之后）：

https://sunyihao25392539-source.github.io/german_reviewer/

## 怎么用

1. 打开页面。它会去读**当前设置里的仓库**最新一张还开着的、带 `round` 标签的 Issue。词多的一轮会拆在正文和评论里，页面会拼起来。没有，或格式不对，就用内置第一轮（19 个词）。接口限流时，用这台浏览器上次成功读到的那一轮。未改设置时，仓库仍是 `sunyihao25392539-source/german_reviewer`，原来的本机进度会继续用。
2. 四步，一次一题：翻卡 → 选词义 → 中译德默写 → 造句或翻译。作答之前不显示答案和解释。
3. 翻卡可以点按翻面。向右滑是认识，向左滑是不认识，向下滑是模糊，下面也有按钮。名词按冠词上色：der 蓝、die 红、das 绿。默写可以用 ä ö ü ß 以及大写按钮，写成 ae / oe / ue / ss 也算对。名词要带冠词，漏了或错了会单独提示。造句提交后先对照参考答案，原句留在屏幕上；对错由 AI 在下一轮开头批改。
4. 每答一题都会写进这台浏览器。关掉再打开，从同一题继续。换浏览器、换设备，或清除站点数据，进度会丢。
5. 练完（做到一半也可以）点「提交结果」。会打开一张填好的 GitHub Issue：标题 `复习结果 <轮次> <日期>`，标签 `result`，指派给你，正文是一段结果 JSON。若窗口被拦截，用「复制结果」。
6. 「重新开始本轮」会清掉这一轮在本机的进度。
7. 右上角可以打开设置：选择 `Grok Bot` 或 `ChatGPT Dot`，填写自己的 `owner/repo` 和 GitHub Token。Token 只存在这台浏览器的 `localStorage`，不会写进链接。可用 `?repo=owner/repo&agent=chatgpt-dot` 打开指定仓库和助手。不同仓库的进度分开保存。
8. 做题时可以点「反馈」报告题目错误，或点「提问」问知识点。右上角「词库」可以搜索、筛选、新增、修改和删除词条。有 Token 时直接提交到当前仓库；没有 Token 时打开预填的 GitHub Issue，或复制内容发给助手。收录词条时用原型：名词写单数，复数另写；动词写不定式。

## 架构（很短）

| 目录 | 做什么 |
| --- | --- |
| `core/` | 排期、出题、评分、结果 JSON。不碰 DOM，也不发请求 |
| `adapters/storage.js` | 存储接口。现在是 `localStorage`，以后可以换成 `wx.setStorage` |
| `adapters/sync.js` | 同步接口。现在用公开的 GitHub API 读轮次，用预填 Issue 交结果；以后可以换成微信云函数 |
| `ui/` | 页面 |

模块之间怎么接、数据长什么样，写在 [docs/architecture.md](docs/architecture.md) 和 [docs/data-format.md](docs/data-format.md)。发布下一轮时，新开一张带 `round` 标签的 Issue，正文放一个 `json` 代码块，并关掉上一张。

## 本地查看和测试

在仓库根目录：

```bash
python3 -m http.server 8765
npm test
```

然后打开 http://127.0.0.1:8765/ 。测试用 Node 自带的 test runner，不需要安装依赖。

## 放到 GitHub Pages 上

仓库根目录有 `index.html`，也有 `.nojekyll`，所以两种方式都可以：

1. **用 Actions（仓库里已经有 `.github/workflows/pages.yml`）**  
   打开仓库 Settings → Pages → Build and deployment → Source，选 **GitHub Actions**，保存。推到 `main` 后，这个 workflow 会部署。

2. **直接用 main 分支根目录**  
   同一页 Source 选 **Deploy from a branch**，Branch 选 `main`，文件夹选 `/ (root)`，保存。

两种不要一起开。当前 Source 是 GitHub Actions：推到 `main` 会跑「Deploy GitHub Pages」。

议题标签 `result`（复习结果回传）和 `round`（一轮复习题目）已经建好。反馈、提问和词库还需要 `fix`、`question`、`vocab`、`vocab-edit`。没有对应标签时，预填链接里的标签会被 GitHub 忽略。
