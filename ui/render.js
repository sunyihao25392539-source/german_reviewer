// DOM for the review page. It only paints the view model from core/quiz.js.

import { h } from './dom.js';
import { renderAskModal, renderFixModal, renderVocabManager, studyTools, vocabChip } from './modals.js';
import { renderSettings, renderSubmitHelper, sessionChip } from './settings.js';

export { h };

const TAG = { error: '错题线索', new: '近期新词', old: '旧词' };
const FLIP = { know: '认识', fuzzy: '模糊', unknown: '不认识' };
const TITLES = {
  intro: '开始复习',
  flip: '第 1 步 · 翻卡',
  mc: '第 2 步 · 选词义',
  spell: '第 3 步 · 中译德默写',
  sentence: '第 4 步 · 造句或翻译',
  done: '本轮总结',
};
const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

function artClass(art) {
  return art === 'der' || art === 'die' || art === 'das' ? art : 'other';
}

function term(de, art, size) {
  return h(
    'div',
    { class: size ? `term ${size}` : 'term', dataset: { testid: 'headword' } },
    art ? h('span', { class: `art ${art}`, text: art }) : null,
    de || '',
  );
}

function shell(ctx, ...body) {
  const model = ctx.model;
  const steps = h(
    'div',
    { class: 'steps' },
    model.steps.map((step, index) =>
      h(
        'div',
        { class: `step${index === model.stepIndex ? ' active' : ''}${index < model.stepIndex ? ' done' : ''}` },
        h('span'),
        h('small', { text: `${index + 1}. ${step.name}` }),
      ),
    ),
  );
  return h(
    'div',
    { class: 'app' },
    h(
      'div',
      { class: 'topbar' },
      h('p', { class: 'eyebrow', text: '词汇复习' }),
      h(
        'div',
        { class: 'topbar-actions' },
        vocabChip(ctx.vocab && ctx.vocab.open),
        ctx.session ? sessionChip(ctx.session) : null,
      ),
    ),
    h('h1', { text: '德语词汇复习' }),
    h(
      'p',
      { class: 'round-line', dataset: { testid: 'round-id' } },
      '当前轮次 ',
      h('strong', { text: ctx.roundId }),
      ` · ${ctx.sourceLabel}`,
    ),
    ctx.sourceNote ? h('p', { class: 'note', text: ctx.sourceNote }) : null,
    ctx.resumed && model.stage !== 'intro'
      ? h('p', { class: 'banner', dataset: { testid: 'resume' }, text: '已从上次进度继续。关掉页面不会丢掉这一轮。' })
      : null,
    h('h2', { dataset: { testid: 'stage' }, text: ctx.heading || TITLES[model.stage] || '' }),
    steps,
    ...body,
    model.stage === 'intro' ? null : footer(ctx),
    ctx.toast ? h('div', { class: 'toast', dataset: { testid: 'toast' }, text: ctx.toast }) : null,
  );
}

function footer(ctx) {
  const sub = ctx.submission;
  const parts = sub && sub.parts && sub.parts.length ? sub.parts : [];
  const many = parts.length > 1;
  return h(
    'div',
    { class: 'footer-actions' },
    h(
      'div',
      { class: 'actions' },
      ...parts.map((part) =>
        h('a', {
          class: 'btn btn-primary',
          href: part.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          dataset: { action: 'submit', testid: 'submit' },
          text: many ? `提交结果 ${part.doc.part}/${part.doc.parts}` : '提交结果',
        }),
      ),
      many && sub.blankUrl
        ? h('a', {
            class: 'btn',
            href: sub.blankUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            dataset: { action: 'submit', testid: 'blank-issue' },
            text: '打开空白议题',
          })
        : null,
      h('button', { class: 'btn', type: 'button', dataset: { action: 'copy', testid: 'copy' }, text: many ? '复制全部结果' : '复制结果' }),
      h('button', { class: 'btn btn-ghost', type: 'button', dataset: { action: 'restart' }, text: '重新开始本轮' }),
      ctx.hasFeedback
        ? h('button', { class: 'btn btn-ghost', type: 'button', dataset: { action: 'feedback', testid: 'open-feedback' }, text: '上轮批改' })
        : null,
      ctx.session && ctx.session.settings && ctx.session.settings.token
        ? h('button', {
            class: 'btn',
            type: 'button',
            dataset: { action: 'submit-api', testid: 'submit-api' },
            text: ctx.submitting ? '正在提交…' : '用 Token 直接提交',
          })
        : null,
    ),
    many
      ? h('p', {
          class: 'saved-line',
          text: '结果较长，请按顺序提交每一段（标签和指派已填好）。也可以复制全部结果，打开空白议题后把第一段贴在正文，其余每段一条评论。',
        })
      : null,
    ctx.model.submitted
      ? h('p', { class: 'saved-line', dataset: { testid: 'submitted' }, text: '已在本机标记为已提交。需要的话可以再交一次。' })
      : h('p', { class: 'saved-line', text: '每答一题都会写进这台浏览器，下次打开从这里继续。' }),
    ctx.manualCopy
      ? h('textarea', { class: 'field manual', readonly: true, text: ctx.manualCopy })
      : null,
    renderSubmitHelper(ctx),
  );
}

function tagPill(tag) {
  return h('span', { class: `pill ${tag}`, text: TAG[tag] || tag });
}

function example(ex, art) {
  if (!ex) return null;
  return h(
    'div',
    { class: `example ${artClass(art)}` },
    h('p', { text: ex[0] }),
    h('p', { class: 'sub', text: ex[1] }),
  );
}

function umlauts() {
  return h(
    'div',
    { class: 'keys' },
    UMLAUTS.map((ch) =>
      h('button', { class: 'key', type: 'button', dataset: { action: 'umlaut', char: ch }, text: ch }),
    ),
  );
}

function renderIntro(ctx) {
  const catalog = ctx.model.catalog;
  const counts = { error: 0, new: 0, old: 0 };
  for (const item of catalog) counts[item.tag] = (counts[item.tag] || 0) + 1;
  return shell(
    ctx,
    h(
      'div',
      { class: 'callout' },
      h('strong', { text: '进度保存在这台设备上。' }),
      '做到一半关掉，下次会从同一题继续。换浏览器或清除站点数据会丢掉进度，练完请提交结果。',
    ),
    h(
      'p',
      { class: 'help' },
      `本轮 ${catalog.length} 个词：错题线索 ${counts.error}、近期新词 ${counts.new}、旧词 ${counts.old}。每一步都会重新混排。一次一题，作答之后才看解释。`,
    ),
    h(
      'p',
      { class: 'legend' },
      h('span', { class: 'der', text: 'der 蓝' }),
      h('span', { class: 'die', text: 'die 红' }),
      h('span', { class: 'das', text: 'das 绿' }),
    ),
    h('p', { class: 'help', text: '不是名词的词没有色条。翻卡可以点，也可以左右滑、下滑。' }),
    h('button', {
      class: 'btn btn-primary',
      type: 'button',
      dataset: { action: 'start', testid: 'start' },
      text: '开始翻卡',
    }),
    h(
      'details',
      null,
      h('summary', { text: '本轮选词依据' }),
      h(
        'ul',
        { class: 'catalog' },
        catalog.map((item) =>
          h(
            'li',
            null,
            item.art ? h('span', { class: `art ${item.art}`, text: item.art }) : null,
            ` ${item.de} `,
            h('em', { text: TAG[item.tag] || '' }),
            h('small', { text: item.why }),
          ),
        ),
      ),
    ),
  );
}

function renderFlip(ctx) {
  const card = ctx.model.card;
  const showBack = !!card.back;
  const flipNow = card.flipped && !ctx.animateFlip;
  return shell(
    ctx,
    h('div', { class: 'meta' }, tagPill(ctx.model.tag), h('span', { text: ctx.model.indexLabel })),
    studyTools(),
    h('div', { class: 'swipe-hint', dataset: { testid: 'swipe-hint', tone: '' } }),
    h(
      'div',
      { class: 'scene', dataset: { testid: 'card' } },
      h(
        'div',
        { class: 'mover' },
        h(
          'div',
          { class: flipNow ? 'flipper is-flipped' : 'flipper' },
          h(
            'div',
            { class: 'face face-front' },
            h('div', { class: `stripe ${artClass(card.art)}` }),
            h(
              'div',
              { class: 'face-body' },
              h('div', { class: 'pos', text: card.pos }),
              term(card.de, card.art),
              card.id === 'nicht' ? h('div', { class: 'cue', text: 'heute 和 nicht，谁在前？' }) : null,
              h('div', { class: 'tap-hint', text: '点一下翻面' }),
            ),
          ),
          h(
            'div',
            { class: 'face face-back' },
            h('div', { class: `stripe ${artClass(card.art)}` }),
            h(
              'div',
              { class: 'face-body' },
              showBack
                ? [
                    h('div', { class: 'pos', text: card.pos }),
                    term(card.de, card.art, 'md'),
                    h('div', { class: 'zh', text: card.back.zh }),
                    h(
                      'ul',
                      { class: 'info' },
                      card.back.info.map((line) => h('li', { text: line })),
                    ),
                    example(card.back.ex, card.art),
                    h('button', {
                      class: 'btn btn-ghost',
                      type: 'button',
                      dataset: { action: 'flip' },
                      text: '翻回正面',
                    }),
                  ]
                : null,
            ),
          ),
        ),
      ),
    ),
    h('p', { class: 'help', text: '先想一想再翻面。向右滑是认识，向左滑是不认识，向下滑是模糊。也可以点下面的按钮。' }),
    h('p', { class: 'kbd-hint', text: '键盘：空格翻面，← 不认识，→ 认识，↓ 模糊。' }),
    h(
      'div',
      { class: 'actions' },
      h('button', { class: 'btn', type: 'button', dataset: { action: 'rate', mark: 'unknown', testid: 'rate-unknown' }, text: '← 不认识' }),
      h('button', { class: 'btn', type: 'button', dataset: { action: 'rate', mark: 'fuzzy', testid: 'rate-fuzzy' }, text: '↓ 模糊' }),
      h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'rate', mark: 'know', testid: 'rate-know' }, text: '认识 →' }),
      ctx.canSpeak
        ? h('button', { class: 'btn btn-ghost', type: 'button', dataset: { action: 'speak' }, text: '朗读' })
        : null,
    ),
  );
}

function renderMc(ctx) {
  const mc = ctx.model.mc;
  const answered = mc.correct !== null;
  return shell(
    ctx,
    h('div', { class: 'meta' }, tagPill(ctx.model.tag), h('span', { text: ctx.model.indexLabel })),
    studyTools(),
    mc.de ? term(mc.de, mc.art, 'sm') : null,
    h('p', { class: 'q', text: mc.q }),
    ...mc.options.map((option, index) => {
      let cls = 'option';
      if (answered && index === mc.correct) cls += ' right';
      else if (answered && index === mc.pick) cls += ' wrong';
      return h(
        'button',
        { class: cls, type: 'button', dataset: { action: 'pick', index: String(index) } },
        h('span', { class: 'letter', text: String.fromCharCode(65 + index) }),
        option,
      );
    }),
    answered
      ? h(
          'div',
          null,
          h('p', {
            class: mc.pick === mc.correct ? 'verdict ok' : 'verdict bad',
            text: mc.pick === mc.correct ? '答对了' : `答错了，正确答案是 ${String.fromCharCode(65 + mc.correct)}`,
          }),
          h('p', { text: mc.why }),
          example(mc.ex, mc.art),
          h('button', {
            class: 'btn btn-primary',
            type: 'button',
            dataset: { action: 'next', testid: 'next' },
            text: ctx.model.pos + 1 < ctx.model.queueLength ? '下一题' : '进入下一步',
          }),
        )
      : null,
  );
}

const VERDICT_LABEL = {
  ok: '对',
  alt: '对，但用法不同',
  partial: '部分对',
  wrong: '不对',
};

function diffBlock(diff, labels) {
  const typedLabel = labels && labels.typed ? labels.typed : '你的答案';
  const targetLabel = labels && labels.target ? labels.target : '正确答案';
  const line = (parts, label, missClass) =>
    h(
      'div',
      { class: 'diff-line' },
      h('span', { class: 'diff-label', text: label }),
      parts.length
        ? parts.map((part) => h('span', { class: part.hit ? 'hit' : missClass, text: part.ch }))
        : h('span', { class: 'diff-label', text: '（空）' }),
    );
  return h('div', { class: 'diff' }, line(diff.typed, typedLabel, 'miss'), line(diff.target, targetLabel, 'extra'));
}

function verdictBadge(verdict) {
  return h('span', { class: `badge ${verdict}`, text: VERDICT_LABEL[verdict] || verdict });
}

function renderSpell(ctx) {
  const spell = ctx.model.spell;
  const verdict = spell.verdict;
  return shell(
    ctx,
    h('div', { class: 'meta' }, tagPill(ctx.model.tag), h('span', { text: ctx.model.indexLabel })),
    studyTools(),
    h('p', { class: 'subhead', text: '请写出对应的德语' }),
    h('p', { class: 'headline', text: spell.headline }),
    spell.sub ? h('p', { class: 'subhead', text: spell.sub }) : null,
    verdict
      ? null
      : [
          h('input', {
            id: 'spell-input',
            class: 'field',
            dataset: { testid: 'spell-input' },
            value: spell.typed,
            placeholder: '在这里输入，变音符可以点下面的按钮',
            autocomplete: 'off',
            autocorrect: 'off',
            autocapitalize: 'off',
            spellcheck: 'false',
          }),
          umlauts(),
          h(
            'div',
            { class: 'actions' },
            h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'submit-spell', testid: 'submit-spell' }, text: '提交' }),
            h('button', { class: 'btn', type: 'button', dataset: { action: 'give-up' }, text: '不会，看答案' }),
          ),
        ],
    verdict
      ? h(
          'div',
          null,
          h('p', { class: verdict.ok ? 'verdict ok' : 'verdict bad', text: verdict.ok ? '拼写正确' : '拼写有误' }),
          h('p', { text: verdict.msg }),
          verdict.diff ? diffBlock(verdict.diff) : null,
          !verdict.ok && !verdict.showDiff ? h('p', { text: `正确答案：${verdict.target}` }) : null,
          spell.note ? h('p', { class: 'help', text: `拼写提示：${spell.note}` }) : null,
          example(spell.ex, null),
          h('button', {
            class: 'btn btn-primary',
            type: 'button',
            dataset: { action: 'next', testid: 'next' },
            text: ctx.model.pos + 1 < ctx.model.queueLength ? '下一题' : '进入下一步',
          }),
        )
      : null,
  );
}

function renderSentence(ctx) {
  const sen = ctx.model.sentence;
  return shell(
    ctx,
    h('div', { class: 'meta' }, tagPill(ctx.model.tag), h('span', { text: ctx.model.indexLabel })),
    studyTools(),
    h('p', { class: 'subhead', text: '请用德语写' }),
    term(sen.de, sen.art, 'md'),
    h('p', { class: 'headline', text: sen.zh }),
    sen.revealed
      ? null
      : [
          h('textarea', {
            id: 'sentence-input',
            class: 'field',
            dataset: { testid: 'sentence-input' },
            rows: '4',
            placeholder: '写完整的一句话，写完再看参考答案',
            text: sen.typed,
          }),
          umlauts(),
          h('button', {
            class: 'btn btn-primary',
            type: 'button',
            dataset: { action: 'reveal', testid: 'reveal' },
            text: '提交，看参考答案',
          }),
        ],
    sen.revealed
      ? h(
          'div',
          null,
          h('p', { class: 'subhead', text: '你写的' }),
          h('div', {
            class: 'mine',
            dataset: { testid: 'my-sentence' },
            text: sen.typed ? sen.typed : '（这次没写）',
          }),
          h('p', { class: 'subhead', text: '参考答案' }),
          h('div', { class: 'ref', text: sen.ref }),
          h('p', { class: 'subhead', text: '对照要点' }),
          h(
            'ol',
            { class: 'points' },
            sen.points.map((point) => h('li', { text: point })),
          ),
          sen.fb
            ? h(
                'div',
                { class: 'fb-note', dataset: { testid: 'last-fb' } },
                h('p', { class: 'subhead', text: '上次批改' }),
                verdictBadge(sen.fb.verdict),
                h('p', { text: sen.fb.fix }),
                h('p', { class: 'why', text: sen.fb.why }),
              )
            : null,
          h('p', { class: 'help', text: '提交后由 AI 批改，下一轮开头可以看到批改。' }),
          h('button', {
            class: 'btn btn-primary',
            type: 'button',
            dataset: { action: 'continue-sentence', testid: 'continue' },
            text: '继续',
          }),
        )
      : null,
  );
}

function renderFeedback(ctx) {
  const backLabel = ctx.model.stage === 'intro' ? null : '返回练习';
  return shell(
    ctx,
    h('p', { class: 'help', text: '这是上一轮造句的批改。红色划掉的是和改写对不上的地方，绿色下划线是改成的字。' }),
    h(
      'div',
      { class: 'feedback', dataset: { testid: 'feedback' } },
      (ctx.feedback || []).map((card) =>
        h(
          'article',
          { class: 'fb-card', dataset: { verdict: card.verdict } },
          h(
            'header',
            { class: 'fb-head' },
            h('h3', { text: card.de }),
            verdictBadge(card.verdict),
          ),
          card.zh ? h('p', { class: 'subhead', text: card.zh }) : null,
          diffBlock(card.diff, { typed: '你写的', target: '改成' }),
          h('p', { class: 'why', text: card.why }),
        ),
      ),
    ),
    h(
      'div',
      { class: 'actions' },
      ctx.model.stage === 'intro'
        ? h('button', {
            class: 'btn btn-primary',
            type: 'button',
            dataset: { action: 'start', testid: 'start' },
            text: '开始本轮',
          })
        : h('button', {
            class: 'btn btn-primary',
            type: 'button',
            dataset: { action: 'close-feedback', testid: 'close-feedback' },
            text: backLabel,
          }),
    ),
  );
}

function mark(value, kind) {
  if (kind === 'flip') return FLIP[value] || '—';
  if (kind === 'bool') return value == null ? '—' : value ? '✓' : '✗';
  if (value == null) return '—';
  if (value === 'ok') return '✓';
  if (value === 'partial') return '~';
  return '✗';
}

function sentenceMark(row) {
  if (row.sen) return mark(row.sen, 'sen');
  if (row.senTyped) return '待批改';
  return '—';
}

function sentenceMarkClass(row) {
  if (row.sen) return markClass(row.sen, 'sen');
  if (row.senTyped) return 'warn';
  return '';
}

function markClass(value, kind) {
  if (kind === 'flip') return value === 'unknown' ? 'bad' : value === 'fuzzy' ? 'warn' : value === 'know' ? 'ok' : '';
  if (kind === 'bool') return value == null ? '' : value ? 'ok' : 'bad';
  if (value === 'ok') return 'ok';
  if (value === 'partial') return 'warn';
  if (value === 'wrong') return 'bad';
  return '';
}

function renderDone(ctx) {
  const model = ctx.model;
  return shell(
    ctx,
    h(
      'div',
      { class: 'callout' },
      h('strong', { text: '结果不会自动写进词库。' }),
      ctx.session && ctx.session.settings && ctx.session.settings.token
        ? '点「提交结果」会打开填好的 GitHub Issue。也可以用 Token 直接提交到当前仓库。如果窗口被拦住，用「复制结果」。'
        : '点「提交结果」会打开填好的 GitHub Issue（标签 result，并指派给仓库主人）。如果窗口被拦住，用「复制结果」。',
    ),
    h(
      'div',
      { class: 'metrics', dataset: { testid: 'summary' } },
      h('div', { class: 'metric' }, h('b', { text: String(model.totalItems) }), h('span', { text: '本轮词数' })),
      h('div', { class: 'metric ok' }, h('b', { text: String(model.smooth) }), h('span', { text: '全部顺利' })),
      h('div', { class: `metric${model.redo ? ' warn' : ''}` }, h('b', { text: String(model.redo) }), h('span', { text: '需明天重练' })),
      h('div', { class: 'metric' }, h('b', { text: String(model.sentenced) }), h('span', { text: '做了造句' })),
    ),
    h(
      'div',
      { class: 'results' },
      model.rows.map((row) =>
        h(
          'article',
          { class: 'result' },
          h(
            'h3',
            null,
            row.art ? h('span', { class: `art ${row.art}`, text: row.art }) : null,
            row.art ? ' ' : '',
            row.de,
          ),
          h(
            'p',
            null,
            '翻卡 ',
            h('span', { class: `mark ${markClass(row.flip, 'flip')}`, text: mark(row.flip, 'flip') }),
            ' · 选义 ',
            h('span', { class: `mark ${markClass(row.mc, 'bool')}`, text: mark(row.mc, 'bool') }),
            ' · 默写 ',
            h('span', { class: `mark ${markClass(row.sp, 'bool')}`, text: mark(row.sp, 'bool') }),
            ' · 造句 ',
            h('span', { class: `mark ${sentenceMarkClass(row)}`, text: sentenceMark(row) }),
          ),
          h('p', { text: `${row.when} · ${row.level}` }),
        ),
      ),
    ),
    h(
      'p',
      { class: 'help' },
      '建议日期：选义或默写错了，明天重练；翻卡不是「认识」，2 天后；全对的新词 4 天后，旧词 7 天后；错题线索即使全对，也在 2 天后再确认。造句不在这里打分，提交后由 AI 批改。这只是建议，下一轮仍由你确认。',
    ),
  );
}

function renderEmptyRepo(ctx) {
  const missing = ctx.emptyReason === 'missing' || ctx.emptyReason === 'auth' || ctx.emptyReason === 'forbidden';
  return shell(
    { ...ctx, heading: missing ? '读不到这个仓库' : '还没有复习轮次' },
    h(
      'div',
      { class: 'callout' },
      h('strong', { text: missing ? '现在还不能读取这个仓库的复习轮次。' : '这个仓库里还没有打开的 round 议题。' }),
      missing
        ? '请检查仓库名，或在设置里填写有权限的 Token。本页不会改用其他人的词表。'
        : '请先让当前助手按初始化指令发布第一轮。本页不会改用其他人的词表。',
    ),
    h('button', {
      class: 'btn btn-primary',
      type: 'button',
      dataset: { action: 'open-settings', testid: 'open-settings-empty' },
      text: '打开设置并复制初始化指令',
    }),
  );
}

export function render(root, ctx) {
  const model = ctx.model;
  let view;
  if (ctx.emptyRepo) view = renderEmptyRepo(ctx);
  else if (ctx.showFeedback) view = renderFeedback({ ...ctx, heading: '上轮造句批改' });
  else if (model.stage === 'intro') view = renderIntro(ctx);
  else if (model.empty) {
    view = shell(
      ctx,
      h('p', { text: '这一步没有题目。' }),
      h('button', { class: 'btn btn-primary', type: 'button', dataset: { action: 'next' }, text: '进入下一步' }),
    );
  } else if (model.stage === 'flip') view = renderFlip(ctx);
  else if (model.stage === 'mc') view = renderMc(ctx);
  else if (model.stage === 'spell') view = renderSpell(ctx);
  else if (model.stage === 'sentence') view = renderSentence(ctx);
  else view = renderDone(ctx);
  const overlay = ctx.session ? renderSettings(ctx.session) : null;
  const extras = [
    overlay,
    renderFixModal(ctx.fix),
    renderAskModal(ctx.ask),
    renderVocabManager(ctx.vocab),
  ];
  root.replaceChildren(...[view, ...extras].filter(Boolean));
  if (ctx.animateFlip && model.card && model.card.flipped) {
    const flipper = root.querySelector('.flipper');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => flipper && flipper.classList.add('is-flipped'));
    });
  }
  if (ctx.session && ctx.session.open) {
    const focus = root.querySelector('#settings-repo');
    if (focus && ctx.session.focusField) focus.focus();
  }
  if (ctx.fix && ctx.fix.open && ctx.fix.focus) {
    const note = root.querySelector('#fix-note');
    if (note) note.focus();
  }
  if (ctx.ask && ctx.ask.open && ctx.ask.focus) {
    const ask = root.querySelector('#ask-text');
    if (ask) ask.focus();
  }
  if (ctx.vocab && ctx.vocab.open && ctx.vocab.focusSearch) {
    const search = root.querySelector('#vocab-search');
    if (search) {
      search.focus();
      const end = search.value.length;
      search.setSelectionRange(end, end);
    }
  }
  if (ctx.vocab && ctx.vocab.open && ctx.vocab.form && ctx.vocab.focusForm) {
    const de = root.querySelector('#vocab-de');
    if (de) de.focus();
  }
}

export function renderLoading(root, ctx) {
  const session = ctx && ctx.session;
  root.replaceChildren(
    h(
      'div',
      { class: 'app' },
      h(
        'div',
        { class: 'topbar' },
        h('p', { class: 'eyebrow', text: '词汇复习' }),
        h(
          'div',
          { class: 'topbar-actions' },
          vocabChip(false),
          session ? sessionChip(session) : null,
        ),
      ),
      h('p', { class: 'loading', text: '正在读取最新轮次…' }),
    ),
    ...(session ? [renderSettings(session)].filter(Boolean) : []),
  );
}
