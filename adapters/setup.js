// Copyable setup prompts and checklists for Grok Bot / ChatGPT Dot.
// Field names and issue rules follow docs/data-format.md.

import { agentLabel, repoSlug } from './config.js';

export const PAGE_URL = 'https://sunyihao25392539-source.github.io/german_reviewer/';

export function setupChecklist(settings) {
  const slug = repoSlug(settings);
  const agent = settings && settings.agent === 'chatgpt-dot' ? 'chatgpt-dot' : 'grok-bot';
  if (agent === 'chatgpt-dot') {
    return [
      `准备一个空的 GitHub 仓库 ${slug}，并打开 Issues。`,
      '在 ChatGPT 里连接 GitHub 插件，只授权这一个仓库。',
      '在本页填入这个仓库和你自己的 GitHub Token，点「测试连接」。',
      '点「一键复制初始化指令」，发给你的 ChatGPT Dot。',
      '等 Dot 发布第一张带 round 标签的议题后，刷新本页开始复习。',
    ];
  }
  return [
    `确认 Grok Bot 能读写 GitHub 仓库 ${slug} 的 Issues。`,
    '在本页选择 Grok Bot，填入仓库；如需提高限额或访问私有仓库，再填 Token。',
    '点「测试连接」，确认能读到 Issues。',
    '点「一键复制初始化指令」，发给 Grok Bot。',
    'Bot 发布 round 议题后，刷新本页。提交结果后由 Bot 批改并发布下一轮。',
  ];
}

function vocabBlock(agentName) {
  return [
    `词库只属于当前这位学习者，由你在自己的环境里维护 vocab.json，不要读取、合并或覆盖其他人的词库。`,
    `vocab.json 建议结构：`,
    '```json',
    '{',
    '  "v": 1,',
    '  "updated": "YYYY-MM-DD",',
    '  "words": [',
    '    {',
    '      "id": "ebenfalls",',
    '      "de": "ebenfalls",',
    '      "pos": "副词",',
    '      "zh": "也；同样",',
    '      "info": ["说明"],',
    '      "ex": ["德语句", "中文翻译"],',
    '      "tag": "new",',
    '      "intervalDays": 4,',
    '      "nextReview": "YYYY-MM-DD",',
    '      "lastRoundId": "r-YYYYMMDD-n"',
    '    }',
    '  ]',
    '}',
    '```',
    '名词必须有 art：der / die / das。每次改 vocab.json 之前，先复制一份带时间戳的备份。',
    `${agentName} 在对话里听到新的德语单词时，自动补进这份词库（补全词性、中文义、例句；名词补冠词）。`,
    '收录原型，不要收录变化形式：名词写单数并带冠词，复数另写；动词写不定式原形。例如听到 die Automaten，应收录 der Automat，plural 为 die Automaten，不要把 die Automaten 当成词条本身。',
  ].join('\n');
}

function protocolBlock(slug) {
  return [
    `复习页通过 GitHub Issue 和你交换 JSON，约定以仓库文档为准。目标仓库：${slug}。`,
    '页面地址：' + PAGE_URL + `?repo=${encodeURIComponent(slug)}`,
    '',
    '标签：round = 一轮复习题目；result = 复习结果回传；fix = 题目报错/修正；question = 知识点提问；vocab = 词库快照；vocab-edit = 词库变更。没有这些标签就先创建。',
    '',
    '发布一轮：',
    '- 新开一张 open 议题，标题 `复习轮次 <roundId>`，标签 `round`。roundId 形如 `r-YYYYMMDD-n`。',
    '- 正文只放一个 ```json 代码块，不要在代码块前加说明。',
    '- 发布新轮次时关掉上一张仍打开的 round 议题。页面只读最新一张打开的 round 议题；最新一张不合法时不会退回更旧的议题。',
    '- 轮次 JSON schema v1：',
    '```json',
    '{',
    '  "v": 1,',
    '  "roundId": "r-YYYYMMDD-n",',
    '  "created": "YYYY-MM-DD",',
    '  "feedback": [],',
    '  "items": []',
    '}',
    '```',
    '- items[] 必填：id（本轮唯一）、de、pos、zh、info（字符串数组）、ex（正好两句：[德语句, 中文翻译]）、tag（error / new / old）、why、mc、sp。',
    '- 名词必填 art：der / die / das。非名词不要写 art。',
    '- mc：{ q, options, ans, why }。options 至少 2 条，ans 是正确选项下标。',
    '- sp：{ prompt, answers, note, alts?, altMsg? }。answers[0] 是展示用的标准写法。',
    '- sen 可选：{ zh, ref, points }。没有 sen 的词不进造句。sen 是题目，不是批改。',
    '- 题干不要泄露答案：不要把德语正确答案写进 mc.q 或中文题面。若选词义考写法，mc.q 必须含「写法」，页面才会隐藏德语词头。sp.prompt 若含 ____，默写页只显示这句填空。',
    '- 上一轮造句批改放在下一轮顶层 feedback[]，字段：id, de, zh?, typed, verdict（ok / alt / partial / wrong）, fix, why。也可以把同一对象挂在对应词的 fb 上。本轮页面不给造句打分。',
    '',
    '大轮次拆分：',
    '- 一段围栏 JSON 不超过 60000 字符。放得下就不要写 parts，也不要发评论。',
    '- 放不下时：正文是第 1 段，带 v、roundId、created、可选 feedback、parts（总段数）和这一段 items。',
    '- 其后每一段各发一条评论，评论里只有一个 ```json，内容为 {"part":2,"items":[...]}。part 从 2 连续排到 parts。不要把第 1 段再贴进评论。feedback 只放正文。',
    '- 页面先拉打开的 round 议题；仅当 parts > 1 时再拉评论（per_page=100）。缺一段或同一 part 出现两次，这一轮无效。',
    '',
    '读取结果：',
    '- 结果议题标题 `复习结果 <roundId> <YYYY-MM-DD>`，标签 `result`。正文一个 json 代码块。',
    '- 结果 JSON：{ v:1, roundId, date, items:[{ id, flip?, mc?, sp?, spTyped?, senTyped? }] }。不要期待 sen 字段。有 senTyped 就是造句待批改。放弃默写时 sp=false 且 spTyped 为「（不会）」。',
    '- 若结果带 parts>1：等同一个 roundId + date 的 part 1..parts 都到齐再批改。可能是多张 result 议题，也可能是一张议题的正文加评论。part 相同只留一份。',
    '- 中途提交只包含已经作答的词。cut:true 表示有的作答被截断。',
    '',
    '批改与排期：',
    '- 批改翻卡、选词义、默写，以及所有带 senTyped 的造句。造句 verdict 用 ok / alt / partial / wrong，fix 不要留空，why 用中文。',
    '- 艾宾浩斯间隔只看翻卡、选义和默写，不看造句对错：选义或默写错了 → 1 天；翻卡不是认识 → 2 天；错题线索即使全对 → 2 天；新词全对 → 4 天；旧词全对 → 7 天。做错、模糊、不认识的词按上面的间隔回到复习队列。',
    '- 处理完后关闭对应的 result 议题，更新 vocab.json，再发布下一轮 round 议题，并更新 vocab 快照议题。',
    '',
    '题目反馈（fix）：',
    '- 标题 `题目反馈 <roundId> <item.id>`，标签 `fix`，指派仓库主人。正文一个 json：{ v:1, type:"fix", roundId, date, stage, item:{id,de,zh}, question, category, note }。',
    '- category 为 wrong_answer / lemma_form / meaning / other。这是改题或改词，不是讲解。核对后修正 round / vocab，必要时在对话里简短确认，然后关闭该议题。',
    '',
    '知识点提问（question）：',
    '- 标题 `知识点提问 <item.de>`，标签 `question`。正文一个 json：{ v:1, type:"question", roundId, date, stage, item:{id,de,zh}, question, ask }。',
    '- 这是语法或用法问题。请在对话里用中文回答，不要改题。回答后关闭该议题。',
    '',
    '词库快照（vocab）：',
    '- 保持一张打开的 vocab 议题，标题 `词库快照`。正文一个 json：{ v:1, updated, total, entries:[{ id, de, art?, pos, plural?, forms?, zh, known?, next_review?, source?, note? }] }。',
    '- de 必须是原型。名词 de 带冠词或另写 art；复数放 plural。词很多时按 round 的办法拆：正文 parts>1，评论 {"part":n,"entries":[...]}。',
    '- 页面读最新一张打开的 vocab 议题。没有这张议题时，页面仍可浏览当前轮次并提交 vocab-edit。',
    '',
    '词库变更（vocab-edit）：',
    '- 标题 `词库变更 <YYYY-MM-DD>`，标签 `vocab-edit`。正文 { v:1, type:"vocab-edit", date, ops:[{op:"add"|"update"|"delete", id?, entry?}] }。',
    '- 按 ops 更新 vocab.json，规范化原型（die Automaten → der Automat + plural），再发布新的 vocab 快照并关闭已处理的 vocab-edit。',
  ].join('\n');
}

export function setupPrompt(settings) {
  const slug = repoSlug(settings);
  const agent = settings && settings.agent === 'chatgpt-dot' ? 'chatgpt-dot' : 'grok-bot';
  const name = agentLabel(agent);
  if (agent === 'chatgpt-dot') {
    return [
      `你是我的德语词汇复习助手（ChatGPT Dot）。请只为我服务，并只使用我自己的 GitHub 仓库 ${slug}。不要读取或改写其他人的仓库、词库或复习进度。`,
      '',
      '请立刻完成初始化，并在之后持续按同一套约定工作：',
      '',
      `1. 使用你的 GitHub 连接访问 ${slug}。这是一个启用了 Issues 的仓库。先确认你能列出 Issues。若 GitHub 插件只能读、不能写，就改用你云电脑上的浏览器或已登录的 GitHub 工具创建、评论和关闭议题。`,
      '2. 若仓库还是空的：创建标签 round、result、fix、question、vocab、vocab-edit；根据我已经会的内容或你向我确认的水平，准备第一轮题目并发布。',
      `3. ${vocabBlock(name)}`,
      '4. 在你的云电脑上保存并维护 vocab.json。云电脑上的文件与我浏览器里的进度是分开的。',
      '',
      protocolBlock(slug),
      '',
      '做完初始化后，回复我：仓库是否可写、vocab.json 路径、第一轮 round 议题的编号和链接。之后我每提交一次结果，就读取 result 议题、批改、更新排期、关闭已处理议题，并发布下一轮。看到 fix / question / vocab-edit 议题时按约定处理。',
    ].join('\n');
  }
  return [
    `你是我的德语词汇复习助手（Grok Bot）。请只使用 GitHub 仓库 ${slug}，以及我自己的词库。不要混用其他人的词汇、议题或本地进度。`,
    '',
    `1. 确认你能读写 ${slug} 的 Issues。`,
    `2. ${vocabBlock(name)}`,
    '3. 按下面的 Issue / JSON 约定发布 round 议题、读取 result 议题、批改并排期。',
    '',
    protocolBlock(slug),
    '',
    '初始化完成后告诉我第一轮议题编号。之后按同样流程处理每一次提交，以及 fix、question、vocab-edit 议题。',
  ].join('\n');
}

export function gradeRequestMessage(settings, issues) {
  const slug = repoSlug(settings);
  const list = Array.isArray(issues) ? issues.filter(Boolean) : [];
  const lines = [
    `我刚在 ${slug} 提交了德语复习结果，请批改并发布下一轮。`,
  ];
  if (list.length) {
    lines.push('结果议题：');
    for (const issue of list) {
      const number = issue.number != null ? `#${issue.number}` : '';
      const url = issue.url || (issue.number != null ? `https://github.com/${slug}/issues/${issue.number}` : '');
      lines.push(`- ${[number, url].filter(Boolean).join(' ')}`.trim());
    }
  } else {
    lines.push(`请打开 https://github.com/${slug}/issues?q=is%3Aissue+is%3Aopen+label%3Aresult 读取最新的 result 议题。`);
  }
  lines.push('请等齐同一轮的所有分段，批改翻卡、选词义、默写和造句，更新 vocab.json 与 1/2/4/7 天复习排期，关闭已处理议题，并发布下一轮 round 议题。');
  return lines.join('\n');
}

export function parseIssueRef(text, slug) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const urlMatch = raw.match(/github\.com\/([^/]+\/[^/]+)\/issues\/(\d+)/i);
  if (urlMatch) {
    return {
      number: Number(urlMatch[2]),
      url: `https://github.com/${urlMatch[1]}/issues/${urlMatch[2]}`,
    };
  }
  const numMatch = raw.match(/^#?(\d+)$/);
  if (numMatch) {
    const number = Number(numMatch[1]);
    return { number, url: `https://github.com/${slug}/issues/${number}` };
  }
  return null;
}
