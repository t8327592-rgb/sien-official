import { createRequire } from 'node:module';
const nativeRequire = createRequire(import.meta.url);
const { test } = nativeRequire('node:test');
const assert = nativeRequire('node:assert/strict');
const fs = nativeRequire('node:fs');
const path = nativeRequire('node:path');
const vm = nativeRequire('node:vm');
const ts = nativeRequire('typescript');
const root = path.resolve(import.meta.dirname, '..');

test('brace mitigation preserves ordinary glob expansion and rejects excessive nesting before recursion', () => {
  const braces = nativeRequire('braces');
  assert.deepEqual(braces.expand('src/{app,components}/*.{ts,tsx}'), [
    'src/app/*.ts', 'src/app/*.tsx', 'src/components/*.ts', 'src/components/*.tsx',
  ]);
  assert.equal(braces.compile('a/{b,c}/d'), 'a/(b|c)/d');
  assert.equal(braces.stringify('a/{b,c}/d'), 'a/{b,c}/d');
  for (const method of ['parse', 'compile', 'expand', 'stringify']) {
    for (const [open, close] of [['{', '}'], ['(', ')']]) {
      assert.throws(() => braces[method](open.repeat(4000) + 'a,b' + close.repeat(4000)), {
        name: 'SyntaxError', message: /safe depth limit/,
      });
    }
  }
});

test('brace AST entry points also reject deep or cyclic trees without stack exhaustion', () => {
  const braces = nativeRequire('braces');
  let ast = { type: 'text', value: 'x' };
  for (let depth = 0; depth < 2000; depth++) ast = { type: 'root', nodes: [ast] };
  const cyclic = { type: 'root', nodes: [] }; cyclic.nodes.push(cyclic);
  for (const method of ['compile', 'expand', 'stringify']) {
    assert.throws(() => braces[method](ast), { name: 'SyntaxError', message: /safe depth limit/ });
    assert.throws(() => braces[method](cyclic), { name: 'SyntaxError', message: /must be a tree/ });
  }
});

test('patched selector parser retains typography pseudo-element output', () => {
  const typographyRequire = createRequire(nativeRequire.resolve('@tailwindcss/typography'));
  assert.equal(typographyRequire('postcss-selector-parser/package.json').version, '7.1.6');
  const { commonTrailingPseudos } = typographyRequire('./utils');
  assert.deepEqual(commonTrailingPseudos('p::before, h2::before'), ['::before', 'p, h2']);
  assert.deepEqual(commonTrailingPseudos('p, h2'), [null, 'p, h2']);
});

function heroHarness(reducedMotion = false) {
  const timers = new Map();
  let nextTimer = 0, intersection, cleanup, plays = 0, pauses = 0;
  const video = Object.assign(new EventTarget(), {
    src: '',
    getAttribute() { return this.src || null; },
    play() { plays++; this.dispatchEvent(new Event('playing')); return Promise.resolve(); },
    pause() { pauses++; },
  });
  const document = Object.assign(new EventTarget(), { hidden: false });
  const motion = Object.assign(new EventTarget(), { matches: reducedMotion });
  const react = { useRef: () => ({ current: video }), useEffect: effect => { cleanup = effect(); } };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, 'src/components/ui/HeroVideoPlayer.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const compiled = { exports: {} };
  const context = {
    document, window: { matchMedia: () => motion },
    setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    IntersectionObserver: class {
      constructor(callback) { intersection = callback; }
      observe() {} disconnect() {}
    },
  };
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, context)(
    name => name === 'react' ? react : nativeRequire(name), compiled, compiled.exports,
  );
  const element = compiled.exports.HeroVideoPlayer({ src: '/test-hero.mp4' });
  return {
    video, document, motion, timers, element,
    get plays() { return plays; }, get pauses() { return pauses; },
    visible(value) { intersection([{ isIntersecting: value, intersectionRatio: value ? 1 : 0 }]); },
    cleanup: () => cleanup(),
  };
}

test('hero loads only when visible, loops without a stop deadline and resumes after scrolling back', () => {
  const hero = heroHarness();
  assert.equal(hero.video.src, '');
  assert.equal(hero.element.props.loop, true);
  assert.equal(hero.element.props.preload, 'none');
  hero.visible(true); assert.equal(hero.plays, 1);
  assert.equal(hero.video.src, '/test-hero.mp4');
  const pauses = hero.pauses;
  hero.visible(false); assert.equal(hero.pauses, pauses + 1);
  hero.visible(true); assert.equal(hero.plays, 2);
  assert.equal(hero.timers.size, 0);
  hero.cleanup(); assert.equal(hero.timers.size, 0);
  const plays = hero.plays;
  hero.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(hero.plays, plays);
});

test('hero respects reduced motion and resumes only when the tab and hero are visible', () => {
  const reduced = heroHarness(true);
  reduced.visible(true);
  assert.equal(reduced.plays, 0); assert.equal(reduced.video.src, '');
  reduced.motion.matches = false;
  reduced.motion.dispatchEvent(new Event('change'));
  assert.equal(reduced.plays, 1);
  const reducedPauses = reduced.pauses;
  reduced.motion.matches = true;
  reduced.motion.dispatchEvent(new Event('change'));
  assert.equal(reduced.pauses, reducedPauses + 1);
  reduced.cleanup();
  const hero = heroHarness();
  hero.visible(true);
  hero.document.hidden = true;
  hero.document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(hero.pauses > 0);
  hero.document.hidden = false;
  hero.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(hero.plays, 2);
  hero.visible(false);
  hero.document.hidden = true;
  hero.document.dispatchEvent(new Event('visibilitychange'));
  hero.document.hidden = false;
  hero.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(hero.plays, 2);
  hero.cleanup();
});

test('form validation clears errors on change without capturing the select input event', () => {
  let errors = {};
  class Input {}
  class Select {}
  class Textarea {}
  const react = { useState: () => [errors, update => { errors = update(errors); }] };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, 'src/lib/form-accessibility.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const compiled = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, {
    HTMLInputElement: Input, HTMLSelectElement: Select, HTMLTextAreaElement: Textarea,
  })(name => name === 'react' ? react : nativeRequire(name), compiled, compiled.exports);
  const render = () => compiled.exports.useFormAccessibility();
  const select = Object.assign(new Select(), { id: 'key', validity: { valid: false }, validationMessage: '選択してください' });
  const email = Object.assign(new Input(), { id: 'email', validity: { valid: false }, validationMessage: 'メールを入力してください' });
  render().onInvalidCapture({ target: select });
  render().onInvalidCapture({ target: email });
  assert.equal(render().field('key')['aria-invalid'], true);
  assert.equal(render().onInputCapture, undefined);
  render().onChangeCapture({ target: select });
  assert.equal(render().field('key')['aria-invalid'], true);
  select.validity.valid = true;
  render().onChangeCapture({ target: select });
  assert.equal(render().field('key')['aria-invalid'], false);
  assert.equal(render().field('email')['aria-invalid'], true);
  const unchanged = errors;
  render().onChangeCapture({ target: select });
  assert.equal(errors, unchanged);
});

// Compile actual handlers in memory, replacing only external side effects.
test('feedback validates dates, limits and ratings and permits incomplete drafts only before export', () => {
  const load = loader();
  const { emptyFeedback, feedbackExportErrors } = load('src/lib/feedback.ts');
  const { validateFeedback, feedbackVersion } = load('src/lib/feedback-input.ts');
  const draft = emptyFeedback();
  assert.deepEqual(validateFeedback(draft), draft);
  assert.ok(feedbackExportErrors(draft).length > 0);
  assert.throws(() => validateFeedback({ ...draft, date: '2026-02-30' }));
  assert.throws(() => validateFeedback({ ...draft, summary: 'あ'.repeat(1201) }));
  assert.throws(() => validateFeedback({ ...draft, items: { ...draft.items, pitch: { rating: '5', comment: '' } } }));
  assert.throws(() => feedbackVersion(-1));
  draft.summary = '今回の総評'; draft.strengths = 'よかった点';
  for (const item of Object.values(draft.items)) item.rating = '確認対象外';
  assert.match(feedbackExportErrors(draft).join(''), /確認・修正/);
  draft.reviewed = true;
  assert.deepEqual(feedbackExportErrors(draft), []);
  draft.priorities[0].title = '音程を確認';
  assert.match(feedbackExportErrors(draft).join(''), /試し方/);
});

test('feedback API requires admin access, rejects malformed inputs and protects concurrent drafts', async () => {
  let writes = 0;
  const prisma = { order: { findUnique: async () => ({ id: 'test' }) }, orderFeedback: {
    findUnique: async () => ({ content: { summary: '保存済みの文章', memo: '前のメモ' } }), create: async ({ data }) => { writes++; assert.equal(data.content.summary, '保存済みの文章'); }, updateMany: async () => { writes++; return { count: 0 }; },
  } };
  const mocks = { '@/lib/prisma': { prisma }, '@/lib/admin-api-auth': { isAdminRequest: async () => false } };
  const file = 'src/app/api/admin/orders/[id]/feedback/route.ts';
  const request = body => new Request('http://localhost/api/admin/orders/test/feedback', { method: 'PUT', body: JSON.stringify(body) });
  const context = { params: Promise.resolve({ id: 'test' }) };
  assert.equal(loader(mocks)(file).GET, undefined);
  assert.equal((await loader(mocks)(file).PUT(request({}), context)).status, 401);
  mocks['@/lib/admin-api-auth'] = { isAdminRequest: async () => true };
  const load = loader(mocks), route = load(file), content = { memo: 'ノイズが気になる', date: '2026-10-27', comparison: 'first' };
  assert.equal((await route.PUT(request({ content: {}, version: 0 }), context)).status, 400);
  assert.equal(writes, 0);
  assert.equal((await route.PUT(request({ ...content, version: 0 }), context)).status, 200);
  assert.equal((await route.PUT(request({ ...content, version: 1 }), context)).status, 409);
  assert.equal(writes, 2);
});

test('feedback reads old reports and preserves notes without approving old content', () => {
  const load = loader(), { emptyFeedback, feedbackExportErrors } = load('src/lib/feedback.ts');
  const { validateFeedback } = load('src/lib/feedback-input.ts');
  const old = emptyFeedback();
  delete old.memo; delete old.comparison; delete old.reviewed; delete old.aiQuestions;
  old.changes = '前回より改善';
  const parsed = validateFeedback(old);
  assert.equal(parsed.comparison, 'compare'); assert.equal(parsed.reviewed, false);
  const draft = validateFeedback({ ...parsed, memo: '管理用メモ', comparison: 'first', strengths: '', reviewed: true });
  assert.equal(draft.memo, '管理用メモ');
  assert.ok(!feedbackExportErrors(draft).some(error => error.includes('よかったところ')));
  assert.throws(() => validateFeedback({ ...draft, reviewed: 'true' }));
  assert.throws(() => validateFeedback({ ...draft, comparison: 'other' }));
});

test('Codex handoff preserves shuffled notes and identity, excludes IDs and first-time history', () => {
  const { emptyFeedback, buildCodexFeedbackRequest } = loader()('src/lib/feedback.ts');
  const content = emptyFeedback(); content.memo = '語尾きれい\nノイズ目立つ\nサビ入り低い';
  const order = { id: 'internal-private-id', clientName: 'サンプル', songTitle: 'テスト曲' };
  const first = buildCodexFeedbackRequest(order, content, '前回の本文');
  assert.ok(first.includes(content.memo)); assert.ok(first.includes('サンプル')); assert.ok(first.includes('$sien-feedback-pdf'));
  assert.ok(!first.includes(order.id)); assert.ok(!first.includes('前回の本文'));
  content.comparison = 'compare';
  assert.ok(buildCodexFeedbackRequest(order, content, '前回の本文').includes('前回の本文'));
});

function loader(mocks = {}) {
  const cache = new Map();
  function load(file) {
    file = path.resolve(root, file);
    if (cache.has(file)) return cache.get(file).exports;
    const source = fs.readFileSync(file, 'utf8');
    const output = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText;
    const compiledModule = { exports: {} }; cache.set(file, compiledModule);
    const requireMock = name => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name === '@/lib/mail') return { sendMail: async () => ({ success: true }) };
      if (name === 'next/server') return { NextResponse: Response, after() {} };
      if (name === 'next/cache') return { revalidatePath() {}, revalidateTag() {}, unstable_cache: fn => fn };
      if (name.startsWith('@/')) {
        const base = 'src/' + name.slice(2);
        return load(fs.existsSync(path.join(root, base + '.ts')) ? base + '.ts' : base + '.tsx');
      }
      if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'));
      return nativeRequire(name);
    };
    vm.runInThisContext('(function(require,module,exports,fetch){' + output + '\n})', { filename: file })(requireMock, compiledModule, compiledModule.exports, mocks.fetch || (async () => Response.json({})));
    return compiledModule.exports;
  }
  return load;
}

test('admin expenses and goals reject lossy money, malformed calendar dates and blank titles before writes', async () => {
  const { validateExpense, validateReception, validateReview, validateOrderSequence } = loader()('src/lib/admin-content-input.ts');
  for (const amount of [-1, 0.1, '123abc', '10.5', 2147483648, NaN]) assert.throws(() => validateExpense({ title: '機材', category: '機材', date: '2026-11-01', amount }));
  assert.throws(() => validateExpense({ title: ' ', category: '機材', date: '2026-11-01', amount: 100 }));
  assert.throws(() => validateExpense({ title: '機材', category: '', date: '2026-02-30', amount: 100 }));
  assert.equal(validateExpense({ title: '既存カテゴリ', category: '独自経費', date: '2026-11-01', amount: 0 }).date.toISOString(), '2026-10-31T15:00:00.000Z');
  assert.throws(() => validateReception({ orderStatus: 'TYPO' }));
  assert.equal(validateReception({ orderStatus: 'UNAVAILABLE', announcement: '' }).acceptingOrders, false);
  assert.throws(() => validateReview({ name: 'A', serviceType: 'MIX', content: '本文', rating: 0 }));
  assert.throws(() => validateOrderSequence([{ id: 'a', orderIndex: 0 }, { id: 'a', orderIndex: 1 }]));
  assert.throws(() => validateOrderSequence([{ id: 'a', orderIndex: 0 }, { id: 'b', orderIndex: 0 }]));
  let writes = 0;
  const load = loader({ '@/lib/admin-api-auth': { isAdminRequest: async () => true }, '@/lib/prisma': { prisma: { expense: { create: async () => { writes++; }, update: async () => { writes++; } }, siteSetting: { upsert: async () => { writes++; } } } } });
  assert.equal((await load('src/app/api/admin/finance/route.ts').POST(request({ title: '機材', category: '機材', date: '2026-11-01', amount: 10.5 }))).status, 400);
  assert.equal((await load('src/app/api/admin/finance/[id]/route.ts').PATCH(request({ amount: '100円' }), { params: Promise.resolve({ id: 'x' }) })).status, 400);
  assert.equal((await load('src/app/api/admin/settings/finance/route.ts').PATCH(request({ targetMonthlySales: '100abc' }))).status, 400);
  assert.equal(writes, 0);
});

test('profile save validates both sections before writing and commits through one transaction', async () => {
  let writes = 0, transactions = 0;
  const tx = { profile: { upsert: async () => { writes++; } }, siteSetting: { upsert: async () => { writes++; } } };
  const load = loader({ '@/lib/auth': { requireAdmin: async () => {} }, '@/lib/prisma': { prisma: { $transaction: async fn => { transactions++; return fn(tx); } } } });
  const save = load('src/app/actions/cms.ts').updateProfileAndSiteSettings;
  const profile = { name: '変えたい名前', imageUrl: '' };
  const invalid = await save(profile, { youtubeUrl: 'javascript:alert(1)' });
  assert.equal(invalid.success, false); assert.equal(writes, 0); assert.equal(transactions, 0);
  assert.equal((await save(profile, { youtubeUrl: 'https://www.youtube.com/@sien', contactEmail: 'qa@example.invalid' })).success, true);
  assert.equal(writes, 2); assert.equal(transactions, 1);
});

test('admin request reports HTTP and network failures instead of treating fetch resolution as saved', async () => {
  for (const response of [Response.json({ error: '金額を確認してください' }, { status: 400 }), new Response('bad gateway', { status: 502 })]) {
    const { adminRequest } = loader({ fetch: async () => response })('src/lib/admin-request.ts');
    await assert.rejects(() => adminRequest('/api/admin/finance/x', 'PATCH', {}), /金額|保存できません/);
  }
  const { adminRequest } = loader({ fetch: async () => { throw Error('network'); } })('src/lib/admin-request.ts');
  await assert.rejects(() => adminRequest('/api/admin/finance', 'POST', {}), /保存状態を確認/);
});

test('CSV preserves commas, quotes and line breaks and neutralizes formulas while keeping signed amounts numeric', () => {
  const { csvCell, csvRow } = loader()('src/lib/admin-csv.ts');
  assert.equal(csvCell('機材,"購入"\nメモ'), '"機材,""購入""\nメモ"');
  for (const input of ['=1+1', '+SUM(A1)', ' @cmd', '\t-10+5']) assert.ok(csvCell(input).startsWith('"\''));
  assert.equal(csvCell(-300), '-300'); assert.equal(csvRow(['経費', 0]), '"経費",0\r\n');
});

test('article deletion starts with a non-submit button and can be canceled before any form submission', () => {
  let confirming = false;
  const load = loader({ react: { useState: () => [confirming, value => { confirming = value; }] }, 'react-dom': { useFormStatus: () => ({ pending: false }) } });
  const Button = load('src/components/admin/AdminSubmitButton.tsx').AdminSubmitButton;
  const props = { children: '削除', confirmation: '元に戻せません' };
  const first = Button(props); assert.equal(first.props.type, 'button'); first.props.onClick(); assert.equal(confirming, true);
  const confirm = Button(props); const actions = confirm.props.children[1].props.children;
  assert.equal(actions[0].props.type, 'submit'); assert.equal(actions[1].props.type, 'button'); actions[1].props.onClick(); assert.equal(confirming, false);
});

test('campaign labels distinguish expired, upcoming, paused and missing-target campaigns', () => {
  const { campaignDisplayStatus } = loader()('src/lib/campaign-pricing.ts');
  const now = new Date('2026-11-05T12:00:00Z');
  const base = { isActive: true, startDate: null, endDate: null, targetPlanId: 'plan' };
  assert.equal(campaignDisplayStatus({ ...base, endDate: new Date('2026-11-04') }, now), '終了');
  assert.equal(campaignDisplayStatus({ ...base, startDate: new Date('2026-11-06') }, now), '開始前');
  assert.equal(campaignDisplayStatus({ ...base, isActive: false }, now), '停止中');
  assert.equal(campaignDisplayStatus({ ...base, targetPlanId: null }, now), '対象プラン未設定');
  assert.equal(campaignDisplayStatus(base, now), '開催中');
});

test('review reorder rejects stale lists without writes and uses one transaction for the full sequence', async () => {
  let writes = 0, transactions = 0;
  const tx = { $queryRaw: async () => [], review: { findMany: async () => [{ id: 'a' }, { id: 'b' }], update: async () => { writes++; } } };
  const load = loader({ '@/lib/admin-api-auth': { isAdminRequest: async () => true }, '@/lib/prisma': { prisma: { $transaction: async fn => { transactions++; return fn(tx); } } } });
  const POST = load('src/app/api/admin/reviews/reorder/route.ts').POST;
  const previous = [{ id: 'a', orderIndex: 0 }, { id: 'b', orderIndex: 1 }], sequence = [{ id: 'b', orderIndex: 0 }, { id: 'a', orderIndex: 1 }];
  assert.equal((await POST(request({ previous: sequence, sequence: previous }))).status, 409); assert.equal(writes, 0);
  assert.equal((await POST(request({ previous, sequence }))).status, 200); assert.equal(writes, 2); assert.equal(transactions, 2);
});

test('new portfolio placeholders remain private until explicitly published and reorder uses atomic persistence', async () => {
  let created, transactions = 0;
  const tx = { portfolio: { update: async () => {} } };
  const load = loader({ '@/lib/auth': { requireAdmin: async () => {} }, '@/lib/prisma': { prisma: { portfolio: { findFirst: async () => null, create: async ({ data }) => { created = data; return { id: 'new', ...data }; } }, $transaction: async fn => { transactions++; return fn(tx); } } } });
  const actions = load('src/app/actions/portfolio.ts');
  assert.equal((await actions.createPortfolio({})).success, true); assert.equal(created.isPublished, false);
  assert.equal((await actions.updatePortfolioOrders([{ id: 'new', orderIndex: 0 }, { id: 'old', orderIndex: 1 }])).success, true); assert.equal(transactions, 1);
});

test('confirmed accounting separates estimates and cash, counts zero jobs, preserves archived sales and JST month boundaries', () => {
  const { accountingSummary, settledAmount, orderPaymentStatus, percentChange } = loader()('src/lib/order-accounting.ts');
  const base = { id: '1', status: 'WORKING', isTest: false, confirmedPrice: 10000, revenueAt: '2026-10-31T15:00:00Z', payments: [] };
  const payment = { id: 'p', kind: 'RECEIPT', amount: 8900, fee: 100, withholding: 1000, paidAt: '2026-12-01T00:00:00+09:00', voidedAt: null };
  const rows = [
    { ...base, payments: [payment], isArchived: true },
    { ...base, id: 'zero', confirmedPrice: 0 },
    { ...base, id: 'estimate', confirmedPrice: null, price: 999999 },
    { ...base, id: 'nodate', revenueAt: null },
    { ...base, id: 'test', isTest: true, confirmedPrice: 999999, payments: [payment] },
    { ...base, id: 'canceled', status: 'CANCELED', payments: [{ ...payment, amount: 1000, fee: 0, withholding: 0 }, { ...payment, id: 'r', kind: 'REFUND', amount: 300, fee: 0, withholding: 0 }] },
    { ...base, id: 'void', confirmedPrice: null, payments: [{ ...payment, voidedAt: new Date() }] },
  ];
  const summary = accountingSummary(rows, 2026);
  assert.equal(summary.revenue, 10000); assert.equal(summary.count, 2); assert.equal(summary.average, 5000);
  assert.equal(summary.months[10].revenue, 10000); assert.equal(summary.months[9].revenue, 0);
  assert.equal(summary.cash, 9600); assert.equal(summary.months[11].cash, 9600);
  assert.equal(settledAmount(payment), 10000); assert.equal(percentChange(15000, 10000), 50); assert.equal(percentChange(10000, 0), null);
  assert.equal(accountingSummary([], 2026).average, null);
  assert.equal(orderPaymentStatus(rows[0]).label, '入金済み');
  assert.equal(orderPaymentStatus(rows[1]).label, '支払い不要');
  assert.equal(orderPaymentStatus(base).label, '未入金');
  assert.equal(orderPaymentStatus({ ...base, payments: [{ ...payment, withholding: 0 }] }).label, '一部入金');
  assert.equal(orderPaymentStatus({ ...base, payments: [{ ...payment, amount: 20000 }] }).label, '超過入金');
  assert.equal(orderPaymentStatus({ ...base, confirmedPrice: null, payments: [payment] }).label, '入金記録あり・金額未確定');
});

test('historical corporate mapping keeps source values, never guesses payment dates or classifies all cancellations as tests', () => {
  const { businessOrderData } = loader()('src/lib/business-order.ts');
  const source = { id: 'source', status: 'CANCELLED', companyName: 'Original', contactName: 'Person', email: 'a@example.invalid', inquiryType: 'お見積りのご依頼', message: 'Keep original\ncontent', budget: '未定', estimatedPrice: 30000, finalPrice: 25000, createdAt: new Date(), updatedAt: new Date(), paymentStatus: '入金済み' };
  const snapshot = JSON.stringify(source);
  const mapped = businessOrderData(source);
  assert.equal(mapped.status, 'CANCELED'); assert.equal(mapped.isTest, false); assert.equal(mapped.businessContactId, source.id);
  assert.equal(mapped.confirmedPrice, 25000); assert.equal(mapped.price, 30000); assert.equal(mapped.payments, undefined); assert.equal(mapped.revenueAt, undefined);
  assert.equal(businessOrderData(source, true).isTest, true); assert.equal(JSON.stringify(source), snapshot);
});

test('finance validates strict integers, real calendar dates and Japan midnight', () => {
  const { financeMoney, financeDate, financeVersion } = loader()('src/lib/order-finance-input.ts');
  for (const amount of [-1, 0.1, '100', Infinity, 2147483648]) assert.throws(() => financeMoney(amount));
  assert.equal(financeMoney(0), 0); assert.equal(financeMoney(null, true), null);
  assert.throws(() => financeDate('2026-02-30')); assert.throws(() => financeDate('2026-11-5'));
  assert.equal(financeDate('2026-11-01').toISOString(), '2026-10-31T15:00:00.000Z'); assert.throws(() => financeVersion(-1));
});

test('unified schema migration runs twice without altering legacy order amounts or corporate inquiries', async () => {
  const { PGlite } = nativeRequire('@electric-sql/pglite');
  const db = await PGlite.create();
  try {
    await db.exec(`CREATE TABLE "Order" ("id" TEXT PRIMARY KEY, "price" INTEGER); CREATE TABLE "BusinessContact" ("id" TEXT PRIMARY KEY, "message" TEXT, "status" TEXT); INSERT INTO "Order" VALUES ('old', 12345); INSERT INTO "BusinessContact" VALUES ('real', 'retain exact inquiry', 'PENDING'), ('test', 'retain test too', 'CANCELED');`);
    const before = await db.query('SELECT * FROM "BusinessContact" ORDER BY "id"');
    const sql = fs.readFileSync(path.join(root, 'prisma/migrations/202611050001_unified_orders/migration.sql'), 'utf8');
    await db.exec(sql); await db.exec(sql);
    assert.deepEqual((await db.query('SELECT * FROM "BusinessContact" ORDER BY "id"')).rows, before.rows);
    const old = (await db.query('SELECT * FROM "Order"')).rows[0];
    assert.equal(old.price, 12345); assert.equal(old.confirmedPrice, null); assert.equal(old.isTest, false);
    await db.exec(`INSERT INTO "Order" ("id","businessContactId") VALUES ('linked','real');`);
    await assert.rejects(db.exec(`INSERT INTO "Order" ("id","businessContactId") VALUES ('duplicate','real');`));
    await assert.rejects(db.exec(`DELETE FROM "BusinessContact" WHERE "id"='real';`));
    await assert.rejects(db.exec(`INSERT INTO "PaymentRecord" ("id","orderId","requestKey","amount","paidAt") VALUES ('p','linked','same-key',-1,now());`));
  } finally { await db.close(); }
});

test('admin revenue modes include ongoing bookings and archived revenue, excluding canceled and reopened deliveries', () => {
  const { revenueDate } = loader()('src/lib/admin-finance.ts');
  const order = { status: 'WORKING', createdAt: '2026-10-01T00:00:00Z', deliveredAt: null, isArchived: true };
  assert.equal(revenueDate(order, 'created'), order.createdAt);
  assert.equal(revenueDate(order, 'delivered'), null);
  const completed = { ...order, status: 'COMPLETED', deliveredAt: '2026-10-10T00:00:00Z' };
  assert.equal(revenueDate(completed, 'delivered'), completed.deliveredAt);
  for (const status of ['CANCELED', 'CANCELLED']) {
    assert.equal(revenueDate({ ...completed, status }, 'created'), null);
    assert.equal(revenueDate({ ...completed, status }, 'delivered'), null);
  }
  assert.equal(revenueDate({ ...completed, status: 'WORKING' }, 'delivered'), null);
});

test('admin accounting uses Japan time at month/year boundaries and exclusive monthly ends', () => {
  const { accountingDate, accountingParts } = loader()('src/lib/admin-finance.ts');
  assert.equal(accountingDate(2027, 0).toISOString(), '2026-12-31T15:00:00.000Z');
  assert.equal(accountingParts('2026-12-31T15:00:00Z').year, 2027);
  assert.equal(accountingParts('2026-12-31T14:59:59.999Z').year, 2026);
  assert.equal(accountingParts(accountingDate(2026, -1)).month, 11);
});

test('shared order statuses preserve waiting/canceled states and normalize legacy cancellation', () => {
  const { ORDER_STATUS_OPTIONS, normalizeOrderStatus, ORDER_STATUS_LABELS } = loader()('src/lib/order-status.ts');
  const values = ORDER_STATUS_OPTIONS.map(option => option.value);
  assert.equal(values.length, 6);
  for (const value of ['WAITING_PAYMENT', 'CANCELED', 'PENDING']) assert.ok(values.includes(normalizeOrderStatus(value)));
  assert.equal(normalizeOrderStatus('CANCELLED'), 'CANCELED');
  assert.equal(ORDER_STATUS_LABELS.PENDING, '未対応');
});

test('payment editing retains public Japanese values and normalizes old identifiers without changing unrelated data', () => {
  const { normalizePaymentMethod, ADMIN_PAYMENT_OPTIONS, PAYMENT_METHODS } = loader()('src/lib/order-payment.ts');
  for (const value of PAYMENT_METHODS) {
    assert.equal(normalizePaymentMethod(value), value);
    assert.ok(ADMIN_PAYMENT_OPTIONS.some(option => option.value === value));
  }
  assert.equal(normalizePaymentMethod('bank_transfer'), '銀行振込');
  assert.equal(normalizePaymentMethod('credit_card'), 'クレジットカード');
  assert.equal(normalizePaymentMethod('paypay'), 'PayPay');
  assert.equal(normalizePaymentMethod('旧独自表記'), '旧独自表記');
});

test('admin order validation rejects invalid types, enums, dates and money without accepting unknown fields', () => {
  const { validateAdminOrderUpdate, reconcileAdminOrderPrice } = loader()('src/lib/admin-order-input.ts');
  for (const body of [{status:'INVALID'}, {status:null}, {price:-1}, {price:1.5}, {price:'100'}, {price:2147483648}, {isArchived:'true'}, {serviceType:'OTHER'}, {deadline:'2026-02-30'}, {deadline:'tomorrow'}, {clientEmail:'invalid'}, {clientName:''}, {paymentMethod:'unknown'}, {id:'overwritten'}, {}]) {
    assert.throws(() => validateAdminOrderUpdate(body), { status:400 });
  }
  const current = {basePrice:10000, optionPrice:2000};
  const update = validateAdminOrderUpdate({basePrice:0, status:'CANCELLED', paymentMethod:'bank_transfer'});
  reconcileAdminOrderPrice(update,current);
  assert.equal(update.price,2000); assert.equal(update.status,'CANCELED'); assert.equal(update.paymentMethod,'銀行振込');
  assert.throws(() => reconcileAdminOrderPrice({price:1},current),{status:400});
  assert.throws(() => reconcileAdminOrderPrice({price:12000,basePrice:20000},current),{status:400});
  const zero = {basePrice:0,optionPrice:0}; reconcileAdminOrderPrice(zero,current); assert.equal(zero.price,0);
});

test('admin PATCH rejects malformed or invalid input before writes and detects concurrent updates', async () => {
  let writes=0, conflict=false, authorized=true;
  let order={id:'qa',status:'WORKING',basePrice:10000,optionPrice:2000,price:12000,createdAt:new Date(),updatedAt:new Date(),deliveredAt:null,confirmedPrice:null,revenueAt:null,financeVersion:0};
  const orderModel={findUnique:async()=>order,updateMany:async({where,data})=>{writes++; if(conflict)return{count:0};assert.equal(where.financeVersion,order.financeVersion);order={...order,...data,financeVersion:order.financeVersion+(data.financeVersion?.increment??0)};return{count:1};}};
  const mock={order:orderModel,$transaction:async work=>work({order:orderModel,$queryRaw:async()=>[]})};
  const {PATCH}=loader({'@/lib/prisma':{prisma:mock},'@/lib/admin-api-auth':{isAdminRequest:async()=>authorized}})('src/app/api/admin/orders/[id]/route.ts');
  const params={params:Promise.resolve({id:'qa'})};
  assert.equal((await PATCH(new Request('http://localhost',{method:'PATCH',body:'{'}),params)).status,400);
  for(const body of [{status:'INVALID'},{price:-10},{price:5},{deadline:'2026-13-01'}])assert.equal((await PATCH(request(body),params)).status,400);
  assert.equal(writes,0);
  assert.equal((await PATCH(request({optionPrice:3000}),params)).status,200); assert.equal(order.price,13000);
  assert.equal((await PATCH(request({status:'COMPLETED'}),params)).status,200); assert.ok(order.deliveredAt);
  assert.equal(order.confirmedPrice,13000); assert.ok(order.revenueAt);
  const previousDate=order.revenueAt;
  assert.equal((await PATCH(request({status:'COMPLETED'}),params)).status,200); assert.equal(order.revenueAt,previousDate);
  conflict=true;assert.equal((await PATCH(request({status:'WORKING'}),params)).status,409);
  const count=writes;authorized=false;assert.equal((await PATCH(request({status:'PENDING'}),params)).status,401);assert.equal(writes,count);
});

test('list estimate saves against the receipt subtotal, preserves the breakdown, and prevents stale overwrites', async () => {
  const receipt = { quote: { price: null, basePrice: 10000, optionPrice: 2000, hasConsultation: true } };
  let order = { id: 'quote', basePrice: 11000, optionPrice: 2000, price: null, updatedAt: new Date(), financeVersion: 0, confirmedPrice: null };
  const orderModel = {
    findUnique: async () => order,
    updateMany: async ({ where, data }) => {
      assert.equal(where.financeVersion, order.financeVersion);
      order = { ...order, ...data, financeVersion: order.financeVersion + data.financeVersion.increment };
      return { count: 1 };
    },
  };
  const prisma = {
    order: orderModel,
    submissionReceipt: { findUnique: async () => receipt },
    $transaction: async work => work({ order: orderModel, $queryRaw: async () => [] }),
  };
  const { PATCH } = loader({ '@/lib/prisma': { prisma }, '@/lib/admin-api-auth': { isAdminRequest: async () => true } })('src/app/api/admin/orders/[id]/route.ts');
  const save = (price, previousPrice, quoteBasis = 12000) => PATCH(request({ price, previousPrice, quoteBasis }), { params: Promise.resolve({ id: 'quote' }) });
  assert.equal((await save(15000, null, 13000)).status, 409);
  assert.equal((await save(15000, null)).status, 200);
  assert.equal((await save(15000, null)).status, 200);
  assert.equal(order.financeVersion, 1);
  assert.equal((await save(17000, null)).status, 409);
  assert.equal((await save(17000, 15000)).status, 200);
  assert.deepEqual([order.price, order.basePrice, order.optionPrice, order.confirmedPrice], [17000, 11000, 2000, null]);
});

test('delivery revenue uses Japanese delivery date and saved amounts while honoring holds and manual records', () => {
  const { revenueAtDelivery, fixedRevenueOptions, priceWithAdjustment } = loader()('src/lib/order-revenue.ts');
  const delivery=new Date('2026-11-30T15:10:00Z');
  const order={price:8000,revenueAdjustment:{extra:2000,options:[{id:'qa-opt',name:'追加オプション',amount:1000}]},confirmedPrice:null,revenueAt:null,isTest:false,revenueOnHold:false};
  const revenue=revenueAtDelivery(order,delivery);
  assert.equal(revenue.confirmedPrice,11000);
  assert.equal(revenue.revenueAt.toISOString(),'2026-11-30T15:00:00.000Z');
  for (const exception of [{isTest:true},{revenueOnHold:true},{price:null},{revenueAt:delivery}]) assert.equal(revenueAtDelivery({...order,...exception},delivery),null);
  assert.equal(revenueAtDelivery({...order,confirmedPrice:0},delivery).confirmedPrice,0);
  assert.equal(priceWithAdjustment({...order,confirmedPrice:12000},{extra:4000,options:[]}),13000);
  const entries=[{id:'fixed',name:'追加',priceText:'¥2,000'},{id:'range',name:'別途制作',priceText:'2,000円〜'},{id:'booked',name:'申込済み',priceText:'3,000円'}];
  assert.equal(JSON.stringify(fixedRevenueOptions({options:'申込済み (3,000円)'},entries)),JSON.stringify([{id:'fixed',name:'追加',amount:2000}]));
});

test('admin client rejects lossy money parsing and reports API/network/calendar failures', async () => {
  const load = loader(); const {parseAdminMoney}=load('src/lib/admin-order-client.ts');
  for (const value of ['-100','1.5','1e3','1,00','a100']) assert.throws(()=>parseAdminMoney(value));
  for (const value of ['15,000', '¥15,000', '１５，０００円', '￥１５，０００円']) assert.equal(parseAdminMoney(value),15000);
  assert.equal(parseAdminMoney('0'),0); assert.equal(parseAdminMoney(''),null);
  for (const response of [Response.json({error:'内訳を確認してください'},{status:400}),new Response('bad',{status:500}),Response.json({success:true,order:{id:'other'}})]) {
    const {patchAdminOrder}=loader({fetch:async()=>response})('src/lib/admin-order-client.ts');
    await assert.rejects(()=>patchAdminOrder('qa',{price:0}));
  }
  const network=loader({fetch:async()=>{throw Error('offline');}})('src/lib/admin-order-client.ts');
  await assert.rejects(()=>network.patchAdminOrder('qa',{}),/入力内容は保持/);
  const calendar=loader({fetch:async()=>Response.json({success:false},{status:503})})('src/lib/admin-order-client.ts');
  await assert.rejects(()=>calendar.syncAdminDeadline('qa','2026-10-31'),/納期は保存しましたが/);
});

test('integration status reports missing/partial config, never implies connectivity or leaks credentials', () => {
  const {adminIntegrationStatuses}=loader()('src/lib/admin-integrations.ts');
  assert.ok(adminIntegrationStatuses({}).every(status=>status.state==='missing'));
  assert.equal(adminIntegrationStatuses({SMTP_USER:'qa'})[2].state,'incomplete');
  const statuses=adminIntegrationStatuses({SMTP_USER:'qa@example.invalid',SMTP_PASS:'must-not-leak',DISCORD_WEBHOOK_URL:'https://example.invalid/not-discord'});
  assert.equal(statuses[2].state,'configured');assert.match(statuses[2].label,/接続未確認/);
  assert.equal(statuses[1].state,'incomplete');assert.ok(!JSON.stringify(statuses).includes('must-not-leak'));
  assert.equal(adminIntegrationStatuses({SMTP_HOST:'relay',SMTP_FROM:'from@example.invalid'})[2].state,'incomplete');
});

test('publication validation keeps drafts private and blocks incomplete plans, placeholders and invalid prices', () => {
  const {validatePlanContent,validateOptionContent}=loader()('src/lib/admin-plan-input.ts');
  const draft={name:'QAプラン',category:'MIX',price:0};
  assert.equal(validatePlanContent(draft).isActive,false);
  assert.throws(()=>validatePlanContent({...draft,isActive:true}),/説明文/);
  const valid={...draft,description:'説明',period:'7日',revisions:'5回',isActive:true};
  assert.equal(validatePlanContent(valid).price,0);
  for (const price of [-1,1.5,'1e3','bad'])assert.throws(()=>validatePlanContent({...valid,price}));
  assert.throws(()=>validatePlanContent({...valid,name:'新規プラン'}));
  assert.throws(()=>validateOptionContent({name:'QA',category:'MIX',isActive:true,priceText:'2000円'}),/説明文/);
  assert.equal(validateOptionContent({name:'QA',category:'COMMON'}).isActive,false);
});

test('plan and option server actions persist drafts privately and only publish complete confirmed content', async () => {
  const plans=[],options=[];
  const collection=rows=>({findFirst:async()=>null,create:async({data})=>{const row={...data,id:'qa-'+rows.length};rows.push(row);return row;},update:async({where,data})=>{const index=rows.findIndex(row=>row.id===where.id);rows[index]={...rows[index],...data};return rows[index];}});
  const actions=loader({'@/lib/auth':{requireAdmin:async()=>{}},'@/lib/prisma':{prisma:{plan:collection(plans),option:collection(options)}}})('src/app/actions/plans.ts');
  const result=await actions.createPlan({name:'QAプラン',category:'MIX',price:0});
  assert.equal(result.success,true);assert.equal(plans[0].isActive,false);
  const invalid=await actions.updatePlan(result.data.id,{...plans[0],isActive:true});
  assert.equal(invalid.success,false);assert.equal(plans[0].isActive,false);
  const publish=await actions.updatePlan(result.data.id,{...plans[0],description:'説明',period:'7日',revisions:'5回',isActive:true});
  assert.equal(publish.success,true);assert.equal(plans[0].isActive,true);assert.equal(plans[0].price,0);
  const option=await actions.createOption({name:'QAオプション',category:'MIX',priceText:'要相談'});
  assert.equal(option.success,true);assert.equal(options[0].isActive,false);
});

test('adding or editing a plan makes no write until explicit save, and failed saves retain the editor', async () => {
  let writes=0;const errors=[];
  const client=clientHarness('src/components/admin/PlansOptionsClient.tsx','default',{initialPlans:[],initialOptions:[]},{
    '@dnd-kit/core':{useSensor(){},useSensors:()=>[]},
    'react-hot-toast':{error:message=>errors.push(message),success(){}},
    '@/app/actions/plans':{createPlan:async()=>{writes++;return{success:false,error:'保存失敗'};}},
  });
  client.render().find(n=>n.props.onClick&&n.props.children==='＋ プラン追加').props.onClick();
  assert.equal(writes,0);
  const input=client.render().find(n=>n.type==='input'&&n.props.id==='plansoptionsclient-field-2');
  input.props.onChange({target:{value:'QA入力'}});assert.equal(writes,0);
  const draft=client.render().find(n=>n.props.onClick&&n.props.children==='下書き保存');
  draft.props.onClick();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(writes,1);assert.equal(errors.length,1);
  assert.equal(client.render().find(n=>n.type==='input'&&n.props.id==='plansoptionsclient-field-2').props.value,'QA入力');
  client.render().find(n=>n.props['aria-label']==='編集を閉じる').props.onClick();
  assert.equal(client.render().filter(n=>n.type==='input'&&n.props.id==='plansoptionsclient-field-2').length,0);
  assert.equal(writes,1);
});

test('plan arrow actions reorder only the visible category using the existing persistence queue', async () => {
  const tasks=[],saved=[];
  const plans=[{id:'a',name:'A',category:'MIX',orderIndex:0},{id:'b',name:'B',category:'MIX',orderIndex:1},{id:'c',name:'C',category:'ORIGINAL',orderIndex:0}];
  const client=clientHarness('src/components/admin/PlansOptionsClient.tsx','default',{initialPlans:plans,initialOptions:[]},{
    '@dnd-kit/core':{useSensor(){},useSensors:()=>[]},
    '@/lib/save-queue':{SaveQueue:class{enqueue(key,task){tasks.push(task);}flush(){}}},
    '@/app/actions/plans':{updatePlanOrders:async values=>{saved.push(values);return{success:true};}},
  });
  const row=client.render().find(n=>n.props.p?.id==='a');assert.equal(row.props.canMoveUp,false);assert.equal(row.props.canMoveDown,true);
  row.props.onMove(1);await tasks[0]();
  assert.deepEqual(Array.from(saved[0],row=>row.id),['b','a']);
  const next=client.render().filter(n=>n.props.p).map(n=>n.props.p.id);assert.deepEqual(next,['b','a']);
});

function clientHarness(file, name, props, mocks = {}) {
  const values=[];let cursor=0;
  const react={...nativeRequire('react'),useState(initial){const index=cursor++;if(!(index in values))values[index]=typeof initial==='function'?initial():initial;return[values[index],value=>{values[index]=typeof value==='function'?value(values[index]):value;}];},useRef(initial){return this.useState(()=>({current:initial}))[0];},useEffect(){},useMemo:fn=>fn()};
  // Hooks are invoked as functions by compiled modules, without a receiver.
  react.useRef=initial=>react.useState(()=>({current:initial}))[0];
  const component=loader({react,'next/navigation':{useRouter:()=>({push(){},refresh(){}})},...mocks})(file)[name];
  function render(){cursor=0;const tree=component(props);const nodes=[];function walk(node){if(Array.isArray(node)){node.forEach(walk);return;}if(!node||typeof node!=='object')return;if(node.props){nodes.push(node);walk(node.props.children);}}walk(tree);return nodes;}
  return {render};
}

test('order prices identify applied sale discounts from the receipt, including after an estimate edit', async () => {
  const receipt = {
    entityId: 'sale',
    quote: { price: 4000, autumnSale: { name: 'ブラックフライデーMIXセール', discount: 20, normalTotal: 5000 } },
  };
  const load = loader({ '@/lib/prisma': { prisma: { submissionReceipt: { findMany: async ({ where }) => {
    assert.equal(where.entityType, 'ORDER');
    assert.equal(Array.from(where.entityId.in).join(','), 'sale,regular');
    return [receipt, { entityId: 'regular', quote: { price: 4000 } }];
  } } } } });
  const sales = await load('src/lib/admin-order-sales.ts').loadOrderSales(['sale', 'regular']);
  const { OrderSaleNote } = load('src/components/admin/OrderSaleNote.tsx');
  const { renderToStaticMarkup } = nativeRequire('react-dom/server');
  const note = (id, price) => renderToStaticMarkup(OrderSaleNote({ sale: sales[id], price }));
  assert.match(note('sale', 4000), /20% OFF適用済み/);
  assert.match(note('sale', 4000), /通常 ¥5,000/);
  assert.match(note('sale', 4500), /受付時 20% OFF適用済み/);
  assert.match(note('sale', 4500), /通常 ¥5,000 → ¥4,000/);
  assert.equal(note('regular', 4000), '');
});

test('archived orders include all statuses and restore only after a successful save', async () => {
  const errors=[]; let fail=true;
  const order={id:'archived',status:'COMPLETED',serviceType:'MIX',clientName:'QA',clientEmail:'qa@example.invalid',createdAt:new Date(),price:0,deadline:null,isArchived:true};
  const client=clientHarness('src/components/admin/OrderListClient.tsx','OrderListClient',{initialOrders:[order],archived:true},{
    'react-hot-toast':{toast:{success(){},error:message=>errors.push(message)}},
    '@/lib/admin-order-client':{patchAdminOrder:async(id,body)=>{assert.equal(id,order.id);assert.equal(body.isArchived,false);if(fail)throw Error('offline');return {...order,...body};}},
  });
  const restore=()=>client.render().find(n=>n.props['aria-label']==='依頼を復元');
  assert.ok(restore());
  await restore().props.onClick({stopPropagation(){}}); await new Promise(resolve=>setImmediate(resolve));
  assert.ok(restore());assert.equal(errors.length,1);
  fail=false;await restore().props.onClick({stopPropagation(){}});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(restore(),undefined);
});

test('archive undo restores the saved record without deleting it', async () => {
  const previousWindow=global.window,calls=[];
  global.window={confirm:()=>true};
  try {
    const order={id:'undo',status:'CANCELED',serviceType:'MIX',clientName:'QA',clientEmail:'qa@example.invalid',createdAt:new Date(),price:0,deadline:null,isArchived:false};
    const client=clientHarness('src/components/admin/OrderListClient.tsx','OrderListClient',{initialOrders:[order],initialFilters:{status:'CANCELED',due:'ALL',service:'ALL',q:'',sort:'desc'}},{
      'react-hot-toast':{toast:{success(){},error:message=>assert.fail(message)}},
      '@/lib/admin-order-client':{patchAdminOrder:async(id,body)=>{assert.equal(id,'undo');calls.push(body.isArchived);return{...order,...body};}},
    });
    client.render().find(n=>n.props['aria-label']==='依頼をアーカイブ').props.onClick({stopPropagation(){}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(client.render().find(n=>n.props['aria-label']==='依頼をアーカイブ'),undefined);
    client.render().find(n=>n.type==='button'&&n.props.children==='アーカイブを取り消す').props.onClick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(client.render().find(n=>n.props['aria-label']==='依頼をアーカイブ'));assert.deepEqual(calls,[true,false]);
  } finally { if(previousWindow===undefined)delete global.window;else global.window=previousWindow; }
});

test('archived default lists every status and respects explicit status filters while normal default stays in progress', () => {
  const orders = ['PENDING', 'WORKING', 'COMPLETED', 'CANCELLED'].map((status, i) => ({ id: `scope-${status}`, status, serviceType: 'MIX', clientName: `QA-${status}`, clientEmail: `scope-${i}@example.invalid`, createdAt: new Date(), price: 0, deadline: null, isArchived: true }));
  const defaults = { status: 'ALL', due: 'ALL', service: 'ALL', q: '', sort: 'desc' };
  const nodes = (archived, status = 'ALL') => clientHarness('src/components/admin/OrderListClient.tsx', 'OrderListClient', { initialOrders: orders, archived, initialFilters: { ...defaults, status } }).render();
  const listedOrderIds = tree => tree.filter(node => node.type === 'tr' && node.key?.startsWith('scope-')).map(node => node.key).sort();
  assert.deepEqual(listedOrderIds(nodes(true)), orders.map(order => order.id).sort());
  assert.deepEqual(listedOrderIds(nodes(true, 'COMPLETED')), ['scope-COMPLETED']);
  assert.deepEqual(listedOrderIds(nodes(true, 'CANCELED')), ['scope-CANCELLED']);
  assert.deepEqual(listedOrderIds(nodes(true, 'PENDING')), ['scope-PENDING']);
  assert.deepEqual(listedOrderIds(nodes(false)), ['scope-PENDING', 'scope-WORKING']);
});

test('order list keeps edited input on save failure, saves once, and supports explicit cancellation', async () => {
  let calls=0,release;const errors=[];
  const order={id:'qa',status:'WORKING',serviceType:'MIX',clientName:'QA',clientEmail:'qa@example.invalid',createdAt:new Date(),updatedAt:new Date(),price:0,deadline:null};
  const client=clientHarness('src/components/admin/OrderListClient.tsx','OrderListClient',{initialOrders:[order]}, {
    'react-hot-toast':{toast:{success(){},error:message=>errors.push(message)}},
    '@/lib/admin-order-client':{parseAdminMoney:value=>Number(value),syncAdminDeadline:async()=>'',patchAdminOrder:async()=>{calls++;await new Promise(resolve=>{release=resolve;});throw Error('保存に失敗しました');}},
  });
  const event={stopPropagation(){},preventDefault(){}};
  client.render().find(n=>n.props['aria-label']==='見積もりを編集').props.onClick(event);
  let input=client.render().find(n=>n.type==='input'&&n.props['aria-label']==='合計金額');
  assert.equal(input.props.value,'0');assert.equal(input.props.onBlur,undefined);
  input.props.onChange({target:{value:'123'}});
  let button=client.render().find(n=>n.type==='button'&&n.props.children==='保存');
  button.props.onClick();button.props.onClick();assert.equal(calls,1);release();
  await new Promise(resolve=>setImmediate(resolve));
  input=client.render().find(n=>n.type==='input'&&n.props['aria-label']==='合計金額');
  assert.equal(input.props.value,'123');assert.equal(errors.length,1);
  input.props.onKeyDown({...event,key:'Escape'});
  assert.equal(client.render().filter(n=>n.type==='input'&&n.props['aria-label']==='合計金額').length,0);
});

test('order list previews pasted totals and keeps the intake subtotal on subsequent edits', async () => {
  const order = { id: 'quote', status: 'ESTIMATING', serviceType: 'MIX', clientName: 'QA', clientEmail: 'qa@example.invalid', createdAt: new Date(), price: null, deadline: null };
  const saves = [];
  const { parseAdminMoney } = loader()('src/lib/admin-order-client.ts');
  const client = clientHarness('src/components/admin/OrderListClient.tsx', 'OrderListClient', { initialOrders: [order], quoteBases: { quote: { amount: 12000, source: 'receipt' } } }, {
    'react-hot-toast': { toast: { success() {}, error: message => assert.fail(message) } },
    '@/lib/admin-order-client': { parseAdminMoney, patchAdminOrder: async (id, body) => { saves.push(body); return { ...order, id, price: body.price }; } },
  });
  const event = { stopPropagation() {}, preventDefault() {} };
  const edit = () => client.render().find(node => node.props['aria-label'] === '見積もりを編集').props.onClick(event);
  const input = () => client.render().find(node => node.props['aria-label'] === '合計金額');
  const shows = text => client.render().some(node => node.props.children === text);
  edit();
  input().props.onChange({ target: { value: '￥１５，０００円' } });
  assert.ok(shows('要見積分 +¥3,000'));
  input().props.onKeyDown({ ...event, key: 'Enter' });
  assert.equal(saves.length, 0);
  client.render().find(node => node.type === 'button' && node.props.children === '保存').props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(saves, [{ price: 15000, quoteBasis: 12000, previousPrice: null }]);
  assert.ok(shows('要見積分 +¥3,000'));
  edit();
  input().props.onChange({ target: { value: '17,000円' } });
  assert.ok(shows('要見積分 +¥5,000'));
});
const request = body => new Request('http://localhost/api/test', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: new URL(process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.sien-official.com').origin }, body: JSON.stringify(body),
});

test('customer repeater updates persist both directions across email matches, never grouping empty addresses', async () => {
  const rows=[{id:'a',clientEmail:'qa@example.invalid',isRepeater:false},{id:'b',clientEmail:'QA@example.invalid',isRepeater:false,isArchived:true},{id:'c',clientEmail:'other@example.invalid',isRepeater:false},{id:'empty',clientEmail:'',isRepeater:false},{id:'empty2',clientEmail:'',isRepeater:false}];
  const db={order:{findUnique:async({where})=>rows.find(row=>row.id===where.id),findMany:async({where})=>rows.filter(row=>where.id?row.id===where.id:row.clientEmail.toLowerCase()===where.clientEmail.equals.toLowerCase()),updateMany:async({where,data})=>{rows.filter(row=>where.id.in.includes(row.id)).forEach(row=>Object.assign(row,data));}}};
  db.$transaction=async fn=>fn(db);
  const route=loader({'@/lib/prisma':{prisma:db},'@/lib/admin-api-auth':{isAdminRequest:async()=>true}})('src/app/api/admin/orders/[id]/repeater/route.ts');
  for(const value of [true,false]) {
    const response=await route.PATCH(request({isRepeater:value}),{params:Promise.resolve({id:'a'})});
    assert.equal(response.status,200);assert.deepEqual((await response.json()).ids,['a','b']);
    assert.equal(rows[0].isRepeater,value);assert.equal(rows[1].isRepeater,value);assert.equal(rows[2].isRepeater,false);
  }
  await route.PATCH(request({isRepeater:true}),{params:Promise.resolve({id:'empty'})});
  assert.equal(rows[3].isRepeater,true);assert.equal(rows[4].isRepeater,false);
  assert.equal((await route.PATCH(request({isRepeater:'true'}),{params:Promise.resolve({id:'a'})})).status,400);
  assert.equal((await route.PATCH(request({isRepeater:true}),{params:Promise.resolve({id:'missing'})})).status,404);
  const denied=loader({'@/lib/admin-api-auth':{isAdminRequest:async()=>false}})('src/app/api/admin/orders/[id]/repeater/route.ts');
  assert.equal((await denied.PATCH(request({isRepeater:true}),{params:Promise.resolve({id:'a'})})).status,401);
});

test('dashboard deadline filters share strict dates and Japan-time boundaries with the order list', () => {
  const {confirmedDeadline,todayInJapan,matchesOrderDue,compareOrderDeadlines,parseOrderFilters,orderFilterUrl,matchesOrderStatus}=loader()('src/lib/admin-order-filters.ts');
  assert.equal(todayInJapan(new Date('2026-12-31T15:00:00Z')),'2027-01-01');
  for(const value of ['1/1','2026-02-30','2026-01-01ごろ','未定'])assert.equal(confirmedDeadline(value),null);
  assert.equal(confirmedDeadline('2026年1月2日'),'2026-01-02');assert.equal(confirmedDeadline('2028/2/29'),'2028-02-29');
  assert.equal(matchesOrderDue({status:'WAITING_PAYMENT',formalDeadline:'2026-10-01'},'overdue','2026-10-11'),true);
  assert.equal(matchesOrderDue({status:'COMPLETED',formalDeadline:'2026-10-01'},'overdue','2026-10-11'),false);
  assert.equal(matchesOrderDue({status:'WORKING',formalDeadline:null,deadline:'2026-10-01',requestedDeadline:'2026-10-11'},'overdue','2026-10-11'),false);
  assert.equal(matchesOrderDue({status:'WORKING',formalDeadline:null,requestedDeadline:'2026-10-11'},'today','2026-10-11'),false);
  assert.equal(matchesOrderDue({status:'WORKING',formalDeadline:'2026-10-11'},'today','2026-10-11'),true);
  assert.ok(compareOrderDeadlines({formalDeadline:'2026-10-01',createdAt:new Date()},{formalDeadline:null,createdAt:new Date()})<0);
  const { validateAdminOrderUpdate } = loader()('src/lib/admin-order-input.ts');
  assert.deepEqual(validateAdminOrderUpdate({ formalDeadline: '2026-10-11' }), { formalDeadline: '2026-10-11' });
  assert.deepEqual(validateAdminOrderUpdate({ deadline: null }), { formalDeadline: null });
  assert.throws(() => validateAdminOrderUpdate({ requestedDeadline: '変更' }), { status: 400 });
  assert.equal(matchesOrderStatus('CANCELLED','CANCELED'),true);
  const filters=parseOrderFilters({status:'WAITING_PAYMENT',due:'overdue',service:'MIX',q:'QA',sort:'deadline'});
  assert.equal(orderFilterUrl(filters,true),'/admin/orders?archive=1&status=WAITING_PAYMENT&due=overdue&service=MIX&q=QA&sort=deadline');
  assert.equal(orderFilterUrl(parseOrderFilters({q:'ALL'})),'/admin/orders?q=ALL');
  assert.equal(parseOrderFilters({status:'INVALID',due:'INVALID'}).status,'ALL');
});

test('notification filters retain page parameters and reject invalid date ranges', () => {
  const {notificationFilters,notificationPageUrl,canRetryNotification}=loader()('src/lib/admin-notifications.ts');
  const filters=notificationFilters({status:'failed',kind:'ORDER_RECEIPT_EMAIL',from:'2026-10-01',to:'2026-10-11',q:'QA-001',page:'2'});
  assert.deepEqual(filters.where.status.in,['FAILED','EXHAUSTED']);assert.equal(filters.where.createdAt.gte.toISOString(),'2026-09-30T15:00:00.000Z');assert.equal(filters.where.createdAt.lt.toISOString(),'2026-10-11T15:00:00.000Z');
  assert.match(notificationPageUrl(filters,3),/q=QA-001&page=3/);
  assert.deepEqual(notificationFilters({status:'failed'}).where.kind.notIn,['ORDER_RECEIPT_EMAIL','BUSINESS_RECEIPT_EMAIL','ORDER_AUTUMN_SALE_CONFIRMATION']);
  assert.equal(filters.where.kind,'ORDER_RECEIPT_EMAIL');
  assert.ok(notificationFilters({from:'2026-02-30'}).error);assert.ok(notificationFilters({from:'2026/1/1'}).error);assert.ok(notificationFilters({from:'2026-10-11',to:'2026-10-01'}).error);
  for(const status of ['PENDING','PROCESSING','DELIVERED'])assert.equal(canRetryNotification({status,lockedUntil:null}),false);
  assert.equal(canRetryNotification({status:'EXHAUSTED',lockedUntil:new Date(Date.now()+10000)}),false);
});

test('manual notification retry targets one failed job and refuses delivered, processing and concurrent updates', async () => {
  let job={id:'job',status:'FAILED',lockedUntil:null,updatedAt:new Date()},claimed=1,calls=0;
  const db={notificationJob:{findUnique:async()=>job,updateMany:async({where,data})=>{assert.equal(where.id,'job');assert.equal(where.updatedAt,job.updatedAt);if(claimed)job={...job,...data};return{count:claimed};}}};
  const route=loader({'@/lib/prisma':{prisma:db},'@/lib/admin-api-auth':{isAdminRequest:async()=>true},'@/lib/notifications':{processPendingNotifications:async(limit,budget,id)=>{calls++;assert.equal(limit,1);assert.equal(id,'job');job.status='DELIVERED';}}})('src/app/api/admin/notifications/[id]/retry/route.ts');
  const params={params:Promise.resolve({id:'job'})};
  assert.equal((await route.POST(request({}),params)).status,200);assert.equal(calls,1);
  for(const status of ['DELIVERED','PROCESSING','PENDING']){job.status=status;assert.equal((await route.POST(request({}),params)).status,409);}
  job.status='EXHAUSTED';claimed=0;assert.equal((await route.POST(request({}),params)).status,409);assert.equal(calls,1);
  const denied=loader({'@/lib/admin-api-auth':{isAdminRequest:async()=>false}})('src/app/api/admin/notifications/[id]/retry/route.ts');
  assert.equal((await denied.POST(request({}),params)).status,401);
});

test('autosave retains independent records, keeps latest edits and serializes writes', async () => {
  const { SaveQueue } = loader()('src/lib/save-queue.ts');
  const values = [], errors = [];
  let running = 0, maximum = 0;
  const queue = new SaveQueue(error => errors.push(error), 1000);
  const save = value => async () => {
    running++; maximum = Math.max(maximum, running);
    await Promise.resolve(); values.push(value); running--;
  };
  queue.enqueue('A', save('old'));
  queue.enqueue('B', save('B'));
  queue.enqueue('A', save('latest'));
  queue.enqueue('failed', async () => { throw Error('offline'); });
  queue.enqueue('C', save('C'));
  await queue.flush();
  assert.deepEqual(values, ['latest', 'B', 'C']);
  assert.equal(maximum, 1);
  assert.equal(errors.length, 1);
});

test('authenticated management writes require the configured site origin', async () => {
  const authorize = loader({ '@/lib/auth': { isAdmin: async () => true } })('src/lib/admin-api-auth.ts').isAdminRequest;
  const base = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.sien-official.com';
  const origin = new URL(base).origin;
  assert.equal(await authorize(new Request(base, { method: 'POST', headers: { Origin: origin } })), true);
  assert.equal(await authorize(new Request(base, { method: 'POST', headers: { Origin: 'https://attacker.invalid' } })), false);
  assert.equal(await authorize(new Request(base, { method: 'POST' })), false);
  assert.equal(await authorize(new Request(base)), true);
});
test('AI policy consent requires a recorded date and a covered terms version', () => {
  const { TERMS_VERSION, aiPolicyConsentStatus } = loader()('src/lib/contract-terms.ts');
  const consentedAt = new Date();
  assert.equal(aiPolicyConsentStatus({ termsVersion: TERMS_VERSION, consentedAt }), '同意済み');
  assert.equal(aiPolicyConsentStatus({ termsVersion: '2026-12-12', consentedAt }), '第13条のみ同意済み（第14条追加前）');
  assert.equal(aiPolicyConsentStatus({ termsVersion: '2026-10-11', consentedAt }), '制定前の規約');
  for (const record of [null, { termsVersion: null, consentedAt }, { termsVersion: TERMS_VERSION, consentedAt: null }, { termsVersion: 'unknown', consentedAt }]) {
    assert.notEqual(aiPolicyConsentStatus(record), '同意済み');
  }
});
const validOrder = { termsAccepted: true, termsVersion: '2026-12-12.2', contactMethod: 'メール', paymentMethod: '銀行振込', songTitle: 'QA', vocalKey: '±0（原曲キー）', idempotencyKey: 'qa-order-key-12345678', clientName: 'Test', clientEmail: 'test@example.com', serviceType: 'MIX', planId: 'plan-1', optionIds: [] };
const plan = { id: 'plan-1', name: 'スタンダードプラン', category: 'MIX', price: 10000, period: '7日', revisions: '5回' };
test('plan selection preserves the chosen service and handles obsolete IDs and zero prices', () => {
  const { resolveOrderSelection } = loader()('src/lib/order-selection.ts');
  const plans = [plan, { id: 'original', name: '制作', category: 'ORIGINAL', price: 66000 }, { id: 'free', name: '無料', category: 'MIX', price: 0 }];
  assert.deepEqual(resolveOrderSelection(plans, 'original'), { serviceType: 'ORIGINAL', planId: 'original', selectionNotice: '' });
  assert.equal(resolveOrderSelection(plans, 'free').planId, 'free');
  assert.equal(resolveOrderSelection(plans, undefined, 'ORIGINAL').planId, 'original');
  assert.match(resolveOrderSelection(plans, 'retired').selectionNotice, /利用できません/);
});
function orderHarness({ unavailable = false, options = [], missingPlan = false, now = Date.parse('2026-11-20T00:00:00+09:00') } = {}) {
  const saved = [], queued = [];
  const db = {
    $transaction: async fn => fn(db),
    $queryRaw: async () => [{ locked: 1 }],
    submissionReceipt: { findUnique: async () => null, create: async ({ data }) => ({ id: 'receipt-1', ...data }) },
    notificationJob: { createMany: async ({data}) => { queued.push(...data); return { count: data.length }; } },
    campaign: { findMany: async () => [] },
    siteSetting: { findUnique: async () => ({ orderStatus: unavailable ? 'UNAVAILABLE' : 'AVAILABLE' }) },
    plan: { findFirst: async () => missingPlan ? null : plan },
    option: { findMany: async () => options },
    order: { create: async ({ data }) => { saved.push(data); return { id: 'order-1', ...data }; } },
  };
  const load = loader({
    '@/lib/prisma': { prisma: db }, '@/lib/rate-limit': { consumeRateLimit: async () => {} },
    '@/lib/repeater': { checkIsRepeater: async () => false, updateAllClientOrdersToRepeater: async () => {} },
    '@/lib/autumn-sale': { saleClock: () => ({now}), saleCampaignSnapshot: {name:'QAセール',discount:20,audioDueDay:'2026-12-06',paymentAfterAudioReview:true} },
  });
  return { handler: load('src/app/api/orders/route.ts').POST, saved, queued };
}

test('sale orders retain the discount and queue only administrator notifications', async () => {
  const {handler,saved,queued}=orderHarness({now:Date.parse('2026-11-22T12:00:00+09:00')});
  assert.equal((await handler(request(validOrder))).status,201);
  assert.equal(saved[0].price,8000);
  assert.ok(queued.some(job=>job.kind==='ORDER_ADMIN_EMAIL'));
  assert.ok(queued.every(job=>['ORDER_ADMIN_EMAIL','ORDER_DISCORD'].includes(job.kind)));
});

test('anonymous requests cannot reach any administrative API or AI operation', async () => {
  function files(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]); }
  const routes = [...files(path.join(root, 'src/app/api/admin')), path.join(root, 'src/app/api/posts/route.ts')];
  const load = loader({
    '@/lib/auth': { isAdmin: async () => false }, '@/lib/prisma': { prisma: {} },
    '@/lib/rate-limit': { consumeRateLimit: async () => { throw Error('Unexpected rate-limit call'); } },
    'googleapis': {}, '@google/generative-ai': {},
  });
  let checked = 0;
  for (const file of routes.filter(f => f.endsWith('route.ts'))) {
    for (const [method, fn] of Object.entries(load(file))) {
      if (!['GET', 'POST', 'PATCH', 'DELETE', 'PUT'].includes(method)) continue;
      const response = await fn(request({}), { params: Promise.resolve({ id: '1' }) });
      assert.equal(response.status, 401, file + ' ' + method); checked++;
    }
  }
  assert.ok(checked >= 15);
});

test('all exported management mutations reject an unauthenticated caller', async () => {
  const load = loader({ '@/lib/auth': { requireAdmin: async () => { throw Error('Unauthorized'); } }, '@/lib/prisma': { prisma: {} } });
  for (const name of ['cms', 'plans', 'portfolio', 'settings']) {
    for (const [key, fn] of Object.entries(load('src/app/actions/' + name + '.ts'))) {
      if (key === 'getSiteSetting') continue;
      await assert.rejects(() => fn(), /Unauthorized/, key);
    }
  }
});

test('order ignores forged prices and labels, preserving the authoritative price', async () => {
  const { handler, saved } = orderHarness();
  const response = await handler(request({ ...validOrder, price: -999, basePrice: 1, optionPrice: -100, options: '無料', isRepeater: true }));
  assert.equal(response.status, 201);
  assert.equal(saved[0].price, 10000);
  assert.equal(saved[0].basePrice, 10000);
  assert.equal(saved[0].optionPrice, 0);
  assert.equal(saved[0].planId, plan.name);
  assert.equal(saved[0].options, '');
  const result = await response.json();
  assert.equal(result.orderId, 'order-1');
  assert.equal(Object.hasOwn(result, 'receiptNumber'), false);
  assert.equal(Object.hasOwn(result, 'estimate'), false);
});

test('six tracks share one order and receipt, including per-track prices and administrator notifications', async () => {
  const { handler, saved, queued } = orderHarness();
  const extras = Array.from({ length: 5 }, (_, index) => ({
    planId: validOrder.planId, optionIds: [], songTitle: `曲 ${index + 2}`, vocalKey: validOrder.vocalKey, materialsUrl: `https://example.invalid/song-${index + 2}`, deadline: `${index + 2}曲目の希望`,
  }));
  assert.equal((await handler(request({ ...validOrder, extraTracks: [{ ...extras[0], price: 1 }] }))).status, 400);
  assert.equal((await handler(request({ ...validOrder, extraTracks: [{ ...extras[0], materialsUrl: 'javascript:alert(1)' }] }))).status, 400);
  assert.equal(saved.length, 0);
  const response = await handler(request({ ...validOrder, deadline: '2026-12-24', extraTracks: extras }));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { success: true, orderId: 'order-1', trackCount: 6 });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].trackCount, 6);
  assert.equal(saved[0].price, 60000);
  assert.equal(saved[0].tracks.create[5].songTitle, '曲 6');
  assert.equal(saved[0].tracks.create[5].price, 10000);
  assert.equal(saved[0].requestedDeadline, '2026-12-24');
  assert.equal(saved[0].deadline, undefined);
  assert.equal(saved[0].formalDeadline, undefined);
  assert.equal(saved[0].tracks.create[0].details.deadline, '2026-12-24');
  assert.equal(saved[0].tracks.create[5].details.deadline, '6曲目の希望');
  assert.equal(queued.length, 2);
});

test('track completion books the order only after the last delivery and reopening clears only automatic accounting', () => {
  const { updateOrderFromTracks } = loader()('src/lib/admin-track-delivery.ts');
  const order = { status: 'WORKING', trackCount: 2, price: 18000, confirmedPrice: null, revenueAt: null };
  const first = { status: 'COMPLETED', deliveredAt: new Date('2026-11-29T01:00:00Z') };
  const second = { status: 'COMPLETED', deliveredAt: new Date('2026-11-30T16:00:00Z') };
  const pending = { status: 'PENDING', deliveredAt: null };
  assert.equal(updateOrderFromTracks(order, [first, pending]).revenueAt, undefined);
  const completed = updateOrderFromTracks(order, [first, second]);
  assert.equal(completed.status, 'COMPLETED');
  assert.equal(completed.confirmedPrice, 18000);
  assert.equal(completed.revenueAt.toISOString(), '2026-11-30T15:00:00.000Z');
  assert.equal(updateOrderFromTracks({ ...order, revenueOnHold: true }, [first, second]).revenueAt, undefined);
  assert.equal(updateOrderFromTracks({ ...order, ...completed }, [first, pending]).revenueAt, null);
  assert.equal(updateOrderFromTracks({ ...order, ...completed, autoTrackRevenue: false }, [first, pending]).revenueAt, undefined);
});

test('closed reception rejects previously opened forms before saving', async () => {
  const { handler, saved } = orderHarness({ unavailable: true });
  assert.equal((await handler(request(validOrder))).status, 409);
  assert.equal(saved.length, 0);
});

test('invalid, inactive, or wrong-category selections cannot create orders', async () => {
  for (const config of [{ body: { ...validOrder, optionIds: ['unknown'] } }, { body: validOrder, missingPlan: true }, { body: { ...validOrder, optionIds: ['a', 'a'] } }]) {
    const { handler, saved } = orderHarness(config);
    assert.equal((await handler(request(config.body))).status, 400);
    assert.equal(saved.length, 0);
  }
});

test('consultation is not stored as a final price, and options come from DB', async () => {
  const { handler, saved } = orderHarness({ options: [{ id: 'opt', name: '追加作業', priceText: '要相談' }] });
  assert.equal((await handler(request({ ...validOrder, optionIds: ['opt'] }))).status, 201);
  assert.equal(saved[0].price, null);
  assert.equal(saved[0].options, '追加作業 (要相談)');
});

test('encoding threshold and paid options match the existing quotation rule', () => {
  const { calculateOrderPrice } = loader()('src/lib/order-pricing.ts');
  const encode = { name: 'エンコード', priceText: '1,000円' };
  assert.equal(calculateOrderPrice({ price: 8000 }, [encode]).total, 9000);
  assert.equal(calculateOrderPrice({ price: 10000 }, [encode]).total, 10000);
  assert.equal(calculateOrderPrice({ price: 8000 }, [encode, { name: '追加', priceText: '2,000円' }]).total, 10000);
  assert.equal(calculateOrderPrice({ price: null }, []).hasConsultation, true);
});

test('human vocal guide has one authoritative selection and adds its quoted fee', () => {
  const load = loader();
  const { vocalGuideFromOptions } = load('src/lib/vocal-guide.ts');
  const { calculateOrderPrice } = load('src/lib/order-pricing.ts');
  const guide = { name: '人間による仮歌歌唱', priceText: '5,000円〜' };
  assert.equal(vocalGuideFromOptions('不要', [guide]), '人間による仮歌');
  assert.equal(vocalGuideFromOptions('ボーカロイド仮歌（無料）', []), 'ボーカロイド仮歌（無料）');
  assert.deepEqual(calculateOrderPrice({ price: 66000 }, [guide]), { basePrice: 66000, optionPrice: 5000, total: 71000, hasConsultation: true });
});
test('deadline descriptions distinguish initial draft from final delivery', () => {
  const { initialDraftDescription, DELIVERY_TERMS } = loader()('src/lib/contract-terms.ts');
  assert.equal(initialDraftDescription('1日以内に納品します。'), '1日以内に初稿を提出します。');
  assert.match(DELIVERY_TERMS, /最終納品日.*別途/);
});
test('featured works query accepts both canonical and legacy category values', async () => {
  let query;
  const load = loader({ '@/lib/prisma': { prisma: { portfolio: { findMany: async value => { query = value; return []; } } } } });
  await load('src/lib/data/cms.ts').getFeaturedPortfolios('ORIGINAL', 3);
  assert.deepEqual(query.where.serviceCategory.in, ['ORIGINAL', 'オリジナル楽曲制作']);
  const { serviceCategory } = load('src/lib/service-category.ts');
  assert.equal(serviceCategory('ボーカルMIX'), 'MIX');
  assert.equal(serviceCategory('オリジナル楽曲制作'), 'ORIGINAL');
});
test('campaign pricing applies only within its valid period and target plan', () => {
  const { currentPlanCampaign } = loader()('src/lib/campaign-pricing.ts');
  const now = new Date('2026-10-01T00:00:00Z');
  const current = { id: 'sale', name: 'Sale', targetPlanId: 'plan-1', campaignPrice: 8000, isActive: true, startDate: new Date('2026-09-01'), endDate: new Date('2026-10-05') };
  assert.equal(currentPlanCampaign('plan-1', [current], now).campaignPrice, 8000);
  assert.equal(currentPlanCampaign('another', [current], now), undefined);
  assert.equal(currentPlanCampaign('plan-1', [{ ...current, endDate: new Date('2026-07-17') }], now), undefined);
  assert.equal(currentPlanCampaign('plan-1', [{ ...current, isActive: false }], now), undefined);
});
test('autumn sale only discounts MIX within the JST window and the former form cannot accept new posts', async () => {
  const start = Date.parse('2026-11-21T00:00:00+09:00');
  const end = Date.parse('2026-12-01T00:00:00+09:00');
  const load = loader({
    '@/lib/autumn-sale': { saleClock: () => ({ now: end }) },
    '@/lib/submission': { submissionIdentity: () => ({}), existingSubmission: async () => null },
  });
  const { autumnSale, salePhase, salePrice, isAutumnMixSale, salePolicyVersion } = load('src/config/autumn-sale.ts');
  const configuredEnabled = autumnSale.enabled;
  autumnSale.enabled = false;
  assert.equal(isAutumnMixSale('MIX', start), false);
  assert.equal(salePhase(start), 'closed');
  autumnSale.enabled = true;
  assert.deepEqual([start - 1, start, end - 1, end].map(salePhase), ['upcoming', 'open', 'open', 'closed']);
  assert.deepEqual([10000, 13000, 5000, 4000].map(salePrice), [8000, 10400, 4000, 3200]);
  assert.deepEqual([start - 1, start, end - 1, end].map(now => isAutumnMixSale('MIX', now)), [false, true, true, false]);
  assert.equal(isAutumnMixSale('ORIGINAL', start), false);
  assert.equal(isAutumnMixSale('GUIDE', start), false);
  autumnSale.enabled = configuredEnabled;
  const { POST } = load('src/app/api/autumn-sale/route.ts');
  const post = (path, body) => new Request(`http://localhost${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idempotencyKey: '00000000-0000-4000-8000-000000000000', ...body }),
  });
  const response = await POST(post('/api/autumn-sale', {}));
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /通常のご依頼フォーム/);

  const { TERMS_VERSION } = load('src/lib/contract-terms.ts');
  const normalOrder = load('src/app/api/orders/route.ts');
  const stale = await normalOrder.POST(post('/api/orders', {
    clientName: 'QA', clientEmail: 'qa@example.invalid', serviceType: 'MIX',
    termsAccepted: true, termsVersion: TERMS_VERSION, autumnSaleVersion: salePolicyVersion,
  }));
  assert.equal(stale.status, 409);
  assert.match((await stale.json()).error, /再読み込み/);
});
test('public settings never pass financial settings or unsafe URLs to the client', async () => {
  const load = loader({ '@/lib/data/cms': { getSiteSettings: async () => ({ targetMonthlySales: 999, twitterUrl: 'javascript:alert(1)', youtubeUrl: 'https://www.youtube.com/@sien_mc09', footerText: '<script>text only</script>' }) } });
  const settings = await load('src/lib/data/public-settings.ts').getPublicSettings();
  assert.equal(settings.targetMonthlySales, undefined);
  assert.match(settings.twitterUrl, /^https:/);
  assert.equal(settings.footerText, '<script>text only</script>');
});
test('rate limit identity ignores untrusted IP headers and respects explicit proxy configuration', () => {
  const original = process.env.TRUSTED_CLIENT_IP_HEADER;
  const { requestIdentity } = loader()('src/lib/request-identity.ts');
  try {
    delete process.env.TRUSTED_CLIENT_IP_HEADER;
    const headers = new Headers({ 'x-forwarded-for': '203.0.113.10' });
    assert.equal(requestIdentity(headers, 'TEST@example.com'), 'fallback:test@example.com');
    process.env.TRUSTED_CLIENT_IP_HEADER = 'x-forwarded-for';
    assert.equal(requestIdentity(headers, 'TEST@example.com'), 'ip:203.0.113.10');
    assert.equal(requestIdentity(new Headers({ 'x-forwarded-for': 'invalid' }), 'mail'), 'fallback:mail');
  } finally { if (original === undefined) delete process.env.TRUSTED_CLIENT_IP_HEADER; else process.env.TRUSTED_CLIENT_IP_HEADER = original; }
});
test('rate limit responses include retry timing', () => {
  const { ApiError, apiErrorResponse } = loader()('src/lib/api-input.ts');
  assert.equal(apiErrorResponse(new ApiError(429, 'limit', 60)).headers.get('Retry-After'), '60');
});

test('input parser rejects malformed and oversized JSON, arrays, and email lists', async () => {
  const { readJson, emailField } = loader()('src/lib/api-input.ts');
  await assert.rejects(() => readJson(new Request('http://localhost', { method: 'POST', body: '{' })), { status: 400 });
  await assert.rejects(() => readJson(request([])), { status: 400 });
  await assert.rejects(() => readJson(request({ message: 'x'.repeat(25000) })), { status: 413 });
  assert.throws(() => emailField({ email: 'a@example.com,b@example.com' }, 'email'), { status: 400 });
});

test('corporate contact limits run before database saves and email sends', async () => {
  let calls = 0;
  const load = loader({ '@/lib/prisma': { prisma: { submissionReceipt: { findUnique: async () => null }, businessContact: { create() { calls++; } } } },
    '@/lib/rate-limit': { consumeRateLimit: async () => { throw new (load('src/lib/api-input.ts').ApiError)(429, 'limit'); } },
  });
  const response = await load('src/app/api/business-contact/route.ts').POST(request({ idempotencyKey: 'qa-business-key-12345678', termsAccepted: true, termsVersion: '2026-12-12.2', companyName: 'Test', contactName: 'Test', email: 'test@example.com', inquiryType: '歌ってみたMIX・マスタリング', message: 'Test' }));
  assert.equal(response.status, 429); assert.equal(calls, 0);
});

test('unused admin AI generators and their routes are removed, keeping public chat available', () => {
  for (const file of ['src/components/admin/AiReplyPanel.tsx', 'src/components/admin/AiPostGeneratorPanel.tsx', 'src/app/api/generate-reply/route.ts', 'src/app/api/generate-post/route.ts']) assert.equal(fs.existsSync(path.join(root, file)), false);
  assert.equal(fs.existsSync(path.join(root, 'src/app/api/chat/route.ts')), true);
});

test('corporate acceptance atomically queues notifications instead of sending before saving', async () => {
  const jobs = [];
  const db = { $queryRaw: async () => [{ locked: 1 }], submissionReceipt: { findUnique: async () => null, create: async ({ data }) => ({ id: 'receipt-1', ...data }) }, businessContact: { create: async ({ data }) => ({ id: 'contact-1', ...data }) }, order: { create: async ({ data }) => { assert.equal(data.businessContactId, 'contact-1'); assert.equal(data.customerType, 'BUSINESS'); assert.equal(data.isTest, false); } }, notificationJob: { createMany: async ({ data }) => { jobs.push(...data); } }, $transaction: async fn => fn(db) };
  const load = loader({ '@/lib/prisma': { prisma: db }, '@/lib/rate-limit': { consumeRateLimit: async () => {} } });
  const response = await load('src/app/api/business-contact/route.ts').POST(request({ idempotencyKey: 'qa-business-key-12345678', termsAccepted: true, termsVersion: '2026-12-12.2', companyName: 'Test', contactName: 'Test', email: 'test@example.com', inquiryType: '歌ってみたMIX・マスタリング', message: 'Test' }));
  assert.equal(response.status, 201);
  assert.ok(jobs.some(j => j.kind === 'BUSINESS_ADMIN_EMAIL' && j.entityId === 'contact-1'));
  assert.ok(jobs.every(j => !j.kind.endsWith('_RECEIPT_EMAIL')));
});

test('Discord overview covers order inputs and uses the original server quote, including zero and consultation prices', () => {
  const { discordNotification } = loader()('src/lib/notification-content.ts');
  const order = { clientName:'通知QA',clientEmail:'qa@example.invalid',contactMethod:'Discord',twitterId:'@qa',discordId:'qa',serviceType:'ORIGINAL',planId:'変更後のプラン',songTitle:"no man's world",options:'変更後',vocalKey:'-3',referenceUrl:'https://example.invalid/reference',referenceFidelity:'2',materialsUrl:'https://example.invalid/material',paymentMethod:'銀行振込',deadline:'2026-12-31',message:'ご要望 @everyone',activityPurpose:'YouTube',genre:'ポップス',lyricsStatus:'未定',vocalGuideStatus:'不要',price:999,basePrice:999,optionPrice:999 };
  const quote={plan:{name:'受付時のプラン'},price:12000,basePrice:10000,optionPrice:2000,options:[{name:'カットアップ',priceText:'1,000円',quantity:2}]};
  const {payload,fullText}=discordNotification(order,quote,'https://example.invalid/admin/orders/qa');
  const fields=Object.fromEntries(payload.embeds[0].fields.map(field=>[field.name,field.value]));
  assert.equal(fields['依頼者名'],order.clientName);assert.equal(fields['メールアドレス'],order.clientEmail);assert.equal(fields['希望する連絡手段'],'Discord');
  assert.equal(fields['プラン'],'受付時のプラン');assert.equal(fields['受付時点の概算金額'],'12,000円（税込）');assert.match(fields['オプション'],/×2単位/);
  for(const value of [order.twitterId,order.discordId,order.songTitle,order.vocalKey,order.referenceUrl,order.materialsUrl,order.paymentMethod,order.deadline,order.message,order.activityPurpose,order.genre,order.lyricsStatus,order.vocalGuideStatus]) assert.ok(Object.values(fields).includes(value));
  assert.deepEqual(payload.allowed_mentions,{parse:[]});assert.equal(fullText,null);assert.doesNotMatch(JSON.stringify(payload),/受付番号|receiptNumber/);
  assert.equal(discordNotification(order,{...quote,price:0},'https://example.invalid/admin').payload.embeds[0].fields.find(f=>f.name==='受付時点の概算金額').value,'0円（税込）');
  assert.match(discordNotification({...order,planId:'無料相談'},{intent:'CONSULTATION',price:null},'https://example.invalid/admin').payload.embeds[0].fields.find(f=>f.name==='受付時点の概算金額').value,/無料相談/);
  assert.equal(discordNotification(order,{...quote,price:null},'https://example.invalid/admin').payload.embeds[0].fields.find(f=>f.name==='受付時点の概算金額').value,'内容確認後にご案内');
});

test('Discord long content stays within embed limits and includes an unabridged text attachment', () => {
  const { discordNotification } = loader()('src/lib/notification-content.ts');
  const record={companyName:'QA',contactName:'QA担当',email:'qa@example.invalid',inquiryType:'お見積り',budget:'10万円',deadline:'来月',message:'長文😀'.repeat(1000)};
  const {payload,fullText}=discordNotification(record,null,'https://example.invalid/admin');
  assert.ok(fullText.includes(record.message));assert.ok(payload.content.length<=2000);assert.ok(payload.embeds[0].fields.length<=25);
  assert.ok(payload.embeds[0].title.length+payload.embeds[0].fields.reduce((sum,f)=>sum+f.name.length+f.value.length,0)<=6000);
  assert.ok(payload.embeds[0].fields.every(f=>f.value.length<=1024&&!/[\uD800-\uDBFF]…$/.test(f.value)));
  for(const value of [record.companyName,record.contactName,record.email,record.inquiryType,record.budget,record.deadline]) assert.ok(fullText.includes(value));
});

test('admin email preserves full order details and the quoted prices while escaping customer HTML', () => {
  const {adminEmailNotification,notificationDetails}=loader()('src/lib/notification-content.ts');
  const record={createdAt:new Date('2026-11-21T15:00:00Z'),clientName:'<img src=x onerror=alert(1)>',clientEmail:'customer@example.invalid',contactMethod:'メール',twitterId:'@qa',discordId:'qa',serviceType:'MIX',planId:'旧プラン',isRepeater:true,songTitle:'A & B',options:'旧選択',vocalKey:'-3',referenceUrl:'javascript:alert(1)',referenceFidelity:'2',materialsUrl:'https://example.invalid/audio?x=1&y=2',paymentMethod:'銀行振込',deadline:'2026-12-20',message:'<script>alert(1)</script>\n'+'長文😀'.repeat(2000),price:999,basePrice:999,optionPrice:999};
  const quote={plan:{name:'受付時のプラン'},price:0,basePrice:0,optionPrice:0,options:[{name:'カットアップ',priceText:'1,000円',quantity:2}],autumnSale:{name:'セール',discount:20,normalTotal:10000,audioDueDay:'2026-12-06'}};
  const {text,html}=adminEmailNotification(record,quote,'https://example.invalid/admin/orders/qa');
  for(const {value}of notificationDetails(record,quote).details)assert.ok(text.includes(value));
  assert.ok(text.includes(record.message));assert.match(text,/0円（税込）/);assert.match(text,/×2単位/);assert.match(text,/10,000円（税込）/);assert.match(text,/2026-12-06 23:59/);assert.ok(text.includes('2026/11/22'));
  assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script|<img|href="javascript:/i);assert.match(html,/href="https:\/\/example.invalid\/audio\?x=1&amp;y=2"/);assert.match(html,/<br>/);
  assert.match(text,/音源確認済みとは限りません/);assert.match(text,/正式なお見積もり/);
});

test('admin email includes the full corporate inquiry without truncation', () => {
  const {adminEmailNotification}=loader()('src/lib/notification-content.ts');
  const record={companyName:'QA & 会社',contactName:'担当者',email:'corporate@example.invalid',inquiryType:'お見積り',budget:'10万円',deadline:'来月',message:'依頼内容\n'.repeat(1000)};
  const {text,html}=adminEmailNotification(record,null,'https://example.invalid/admin/business/qa');
  for(const value of Object.values(record))assert.ok(text.includes(value));
  assert.match(html,/QA &amp; 会社/);assert.match(html,/法人お問い合わせ/);
});

test('notifications queue only admin channels and customer emails never send, including queued sale confirmations', async () => {
  const previous=process.env.DISCORD_WEBHOOK_URL;process.env.DISCORD_WEBHOOK_URL='https://discord.com/api/webhooks/qa/test';
  try {
    const queued=[],updates=[],mails=[];
    const kinds=['ORDER_RECEIPT_EMAIL','BUSINESS_RECEIPT_EMAIL','ORDER_AUTUMN_SALE_CONFIRMATION'];
    const jobs=kinds.flatMap(kind=>['PENDING','FAILED','PROCESSING'].map(status=>({id:`${kind}-${status}`,kind,entityId:'qa',status,attempts:1,updatedAt:new Date(),lockedUntil:new Date(0)})));
    let index=0;
    const db={notificationJob:{createMany:async({data})=>queued.push(...data),findFirst:async()=>jobs[index]??null,updateMany:async()=>({count:1}),update:async({data})=>{updates.push(data);index++;}}};
    const {queueNotifications,processPendingNotifications}=loader({'@/lib/prisma':{prisma:db},'@/lib/mail':{sendMail:async data=>mails.push(data)}})('src/lib/notifications.ts');
    await queueNotifications(db,'ORDER','qa');await queueNotifications(db,'BUSINESS','qb');
    assert.deepEqual(queued.map(j=>j.kind),['ORDER_ADMIN_EMAIL','ORDER_DISCORD','BUSINESS_ADMIN_EMAIL','BUSINESS_DISCORD']);
    assert.deepEqual(await processPendingNotifications(),{delivered:0,failed:0});assert.equal(mails.length,0);assert.equal(updates.length,jobs.length);
    for(const update of updates){assert.equal(update.status,'SKIPPED');assert.equal(update.sentAt,null);}
    const {canRetryNotification}=loader()('src/lib/admin-notifications.ts');
    for(const kind of kinds)for(const status of ['FAILED','EXHAUSTED'])assert.equal(canRetryNotification({kind,status,lockedUntil:null}),false);
  } finally {if(previous===undefined)delete process.env.DISCORD_WEBHOOK_URL;else process.env.DISCORD_WEBHOOK_URL=previous;}
});

test('Discord worker sends long-form multipart data with mentions disabled, and admin mail never targets the customer', async () => {
  const keys=['DISCORD_WEBHOOK_URL','ADMIN_NOTIFICATION_EMAIL'];const previous=keys.map(key=>[key,process.env[key]]);
  Object.assign(process.env,{DISCORD_WEBHOOK_URL:'https://discord.com/api/webhooks/qa/test',ADMIN_NOTIFICATION_EMAIL:'owner@example.invalid'});
  try {
    const record={companyName:'QA',contactName:'QA',email:'customer@example.invalid',inquiryType:'お見積り',message:'長文'.repeat(2500)};
    const jobs=['BUSINESS_DISCORD','BUSINESS_ADMIN_EMAIL'].map((kind,i)=>({id:`job-${i}`,kind,entityId:'qa',status:'PENDING',attempts:0,updatedAt:new Date(),lockedUntil:null}));
    const mailed=[],statuses=[];let index=0;
    const db={businessContact:{findUnique:async()=>record},submissionReceipt:{findUnique:async()=>({quote:{}})},notificationJob:{findFirst:async()=>jobs[index]??null,updateMany:async()=>({count:1}),update:async({data})=>{statuses.push(data.status);index++;}}};
    const {processPendingNotifications}=loader({'@/lib/prisma':{prisma:db},'@/lib/mail':{sendMail:async data=>mailed.push(data)},fetch:async(url,init)=>{
      assert.equal(new URL(url).searchParams.get('wait'),'true');assert.ok(init.body instanceof FormData);assert.equal(init.headers,undefined);
      const payload=JSON.parse(init.body.get('payload_json'));assert.deepEqual(payload.allowed_mentions,{parse:[]});
      assert.ok((await init.body.get('files[0]').text()).includes(record.message));return new Response(null,{status:204});
    }})('src/lib/notifications.ts');
    assert.deepEqual(await processPendingNotifications(),{delivered:2,failed:0});assert.deepEqual(statuses,['DELIVERED','DELIVERED']);
    assert.equal(mailed.length,1);assert.equal(mailed[0].to,'owner@example.invalid');assert.doesNotMatch(mailed[0].text,/受付番号/);
    assert.ok(mailed[0].text.includes(record.message));assert.ok(mailed[0].html.includes(record.message.replaceAll('\n','<br>')));
  } finally {for(const[key,value]of previous){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('sitemap separates news and blog URLs and excludes unsupported types', async () => {
  const load = loader({ '@/lib/data/cms': { getAllPublishedPosts: async () => ['NEWS', 'BLOG', 'WORKS'].map(type => ({ id: type, type, updatedAt: new Date() })) } });
  const urls = (await load('src/app/sitemap.ts').default()).map(entry => entry.url);
  assert.ok(urls.some(url => url.endsWith('/news/NEWS')));
  assert.ok(urls.some(url => url.endsWith('/blog/BLOG')));
  assert.ok(!urls.some(url => url.endsWith('/blog/NEWS') || url.endsWith('/blog/WORKS')));
});

test('initial animation produces no SSR overlay', () => {
  const load = loader({ react: { useEffect() {}, useState: () => [false, () => {}] }, 'next/image': () => null });
  assert.equal(load('src/components/ui/OpeningAnimation.tsx').OpeningAnimation(), null);
});

test('shared rate store rejects exhausted budgets and fails closed on DB failure', async () => {
  for (const broken of [false, true]) {
    const db = {
      $transaction: async fn => fn(db),
      $executeRaw: async () => 0,
      $queryRaw: async query => {
        if (broken) throw Error('DB offline');
        return query.join('').includes('INSERT INTO') ? [] : [{ locked: 1 }];
      },
    };
    const load = loader({ '@/lib/prisma': { prisma: db } });
    await assert.rejects(() => load('src/lib/rate-limit.ts').consumeRateLimit('test', 1, 60), { status: broken ? 503 : 429 });
  }
});

test('public rate limit does not execute DDL or cleanup on request path', async () => {
  const queries = [];
  const db = { $queryRaw: async query => { queries.push(query.join('')); return [{ count: 1 }]; } };
  const load = loader({ '@/lib/prisma': { prisma: db } });
  await load('src/lib/rate-limit.ts').consumeRateLimit('test', 5, 60, 'visitor');
  assert.equal(queries.length, 1);
  assert.match(queries[0], /INSERT INTO/);
  assert.doesNotMatch(queries[0], /CREATE|DELETE/);
});

test('chat visitor cookie validates signature and separates independent visitors', () => {
  const prior = process.env.NEXTAUTH_SECRET;
  process.env.NEXTAUTH_SECRET = 'qa-secret-with-at-least-thirty-two-characters';
  try {
    const load = loader();
    const visitor = load('src/lib/chat-visitor.ts').chatVisitor;
    const first = visitor(new Request('https://qa.invalid/api/chat'));
    const second = visitor(new Request('https://qa.invalid/api/chat'));
    assert.notEqual(first.identity, second.identity);
    const cookie = first.cookie.split(';')[0];
    const same = visitor(new Request('https://qa.invalid/api/chat', { headers: { cookie } }));
    assert.equal(first.identity, same.identity);
    assert.equal(same.cookie, undefined);
    const forged = visitor(new Request('https://qa.invalid/api/chat', { headers: { cookie: cookie.slice(0, -1) + (cookie.endsWith('0') ? '1' : '0') } }));
    assert.notEqual(first.identity, forged.identity);
  } finally {
    if (prior === undefined) delete process.env.NEXTAUTH_SECRET; else process.env.NEXTAUTH_SECRET = prior;
  }
});

test('image uploads decode safely and reject corrupt data, SVG and unsafe URLs', async () => {
  const validate = loader()('src/lib/image-input.ts').validateImageSource;
  const sharp = nativeRequire('sharp');
  const image = await sharp({ create: { width: 20, height: 10, channels: 4, background: '#c2410c' } }).png().toBuffer();
  const result = await validate(`data:image/png;base64,${image.toString('base64')}`);
  assert.match(result, /^data:image\/webp;base64,/);
  for (const invalid of ['data:image/png;base64,YmFk', 'data:image/jpeg;base64,' + image.toString('base64'), 'data:image/svg+xml;base64,PHN2Zz4=', 'javascript:alert(1)', '//evil.invalid/a.png', 'https://user:password@evil.invalid/a.png']) {
    await assert.rejects(() => validate(invalid), { status: 400 });
  }
  assert.equal(await validate('/profile.jpg'), '/profile.jpg');
  assert.equal(await validate('https://qa.invalid/photo.png'), 'https://qa.invalid/photo.png');
});

test('login checks shared limits for both invalid and valid credentials', async () => {
  const previous = ['ADMIN_USERNAME', 'ADMIN_PASSWORD', 'NEXTAUTH_SECRET'].map(key => [key, process.env[key]]);
  Object.assign(process.env, { ADMIN_USERNAME: 'admin-test', ADMIN_PASSWORD: 'test-password', NEXTAUTH_SECRET: 'test-secret' });
  try {
    for (const failure of [null, 429, 503]) {
      const calls = [];
      const load = loader({
        'next-auth': { getServerSession: async () => null },
        'next-auth/providers/credentials': options => options,
        '@/lib/rate-limit': { consumeRateLimit: async (...args) => {
          calls.push(args);
          if (failure) throw new (load('src/lib/api-input.ts').ApiError)(failure, 'blocked');
        } },
      });
      const authorize = load('src/lib/auth.ts').authOptions.providers[0].authorize;
      const credentials = { username: 'admin-test', password: 'test-password' };
      if (failure) {
        await assert.rejects(() => authorize({ username: 'admin-test', password: 'wrong' }), new RegExp(failure === 429 ? 'LOGIN_RATE_LIMITED' : 'LOGIN_UNAVAILABLE'));
      } else {
        assert.equal(await authorize({ username: 'different-name', password: 'wrong' }), null);
      }
      const beforeSuccess = calls.length;
      assert.equal((await authorize(credentials)).id, '1');
      assert.equal(calls.length, beforeSuccess, 'Valid administrator is not blocked by failed attempts');
      assert.equal(calls[0][0], 'admin-login-client');
      assert.equal(calls[0][1], 10);
      assert.match(calls[0][3], /^fallback:/);
      assert.ok(calls.length > 0);
    }
  } finally {
    for (const [key, value] of previous) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

test('reading missing or existing reception settings never creates a DB record', async () => {
  for (const saved of [null, { acceptingOrders: false, orderStatus: 'UNAVAILABLE', announcement: 'Closed' }]) {
    let query;
    const load = loader({ '@/lib/prisma': { prisma: { siteSetting: {
      findUnique: async options => { query = options; return saved; },
      create() { throw Error('Public read must not create records'); },
      upsert() { throw Error('Public read must not update records'); },
    } } } });
    const result = await load('src/lib/data/site-setting.ts').getSiteSetting();
    assert.equal(result.orderStatus, saved?.orderStatus ?? 'UNAVAILABLE');
    assert.equal(result.acceptingOrders, false);
    assert.deepEqual(Object.keys(query.select).sort(), ['acceptingOrders', 'announcement', 'orderStatus']);
  }
});

function renderArticle(content, { chapterLayout = false } = {}) {
  const React = nativeRequire('react');
  const { renderToStaticMarkup } = nativeRequire('react-dom/server');
  const Markdown = nativeRequire('react-markdown').default;
  const raw = nativeRequire('rehype-raw').default;
  const slug = nativeRequire('rehype-slug').default;
  const gfm = nativeRequire('remark-gfm').default;
  const load = loader();
  const { rehypeArticleSanitize } = load('src/lib/article-sanitize.ts');
  const rehypePlugins = [raw, slug, rehypeArticleSanitize];
  if (chapterLayout) rehypePlugins.push(load('src/lib/blog-markdown-layout.ts').rehypeBlogMarkdownLayout);
  return renderToStaticMarkup(React.createElement(Markdown, {
    remarkPlugins: [gfm], rehypePlugins,
  }, content));
}

test('article rendering strips executable HTML and unsafe URLs', () => {
  const html = renderArticle('<script>alert(1)</script><iframe src="https://example.com"></iframe><style>body{display:none}</style><img src="/safe.png" onerror="alert(1)" style="position:fixed"><a href="javascript:alert(1)">bad</a><svg onload="alert(1)"></svg>');
  assert.doesNotMatch(html, /<script|<iframe|<style|<svg|onerror|onload|javascript:|position:fixed|alert\(1\)/);
  assert.match(html, /src="\/safe.png"/);
});

test('article rendering preserves safe structures, custom boxes, and heading links', () => {
  const html = renderArticle('## 見出し\n\n[移動](#見出し)\n\n<keypoints title="大切なこと">\n<ul><li>要点</li></ul>\n</keypoints>\n\n<details><summary>質問</summary>回答</details>\n\n| A | B |\n|---|---|\n| 1 | 2 |');
  assert.match(html, /id="user-content-見出し"/);
  assert.match(decodeURIComponent(html), /href="#user-content-見出し"/);
  assert.match(html, /<keypoints title="大切なこと">\s*<ul><li>要点<\/li><\/ul>\s*<\/keypoints>/);
  assert.match(html, /<table>/); assert.match(html, /<details><summary>質問<\/summary>/);
});

test('article footnote links stay aligned after sanitizing IDs', () => {
  const html = renderArticle('説明[^1]\n\n[^1]: 出典');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const links = [...html.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
  assert.ok(links.length >= 2);
  for (const target of links) assert.ok(ids.includes(target), 'Missing fragment target: ' + target);
});

test('blog chapters keep duplicate heading anchors, nesting and cross-chapter references intact', () => {
  const html = decodeURIComponent(renderArticle([
    '<articlesummary>概要</articlesummary>',
    '導入 [参考][source]',
    '## 折り返し',
    '### **確認**',
    '本文[^1]',
    '## 折り返し',
    '[前の章](#折り返し)',
    '~~~md\n## コード内の見出し\n~~~',
    '[source]: https://example.com',
    '[^1]: 出典',
  ].join('\n\n'), { chapterLayout: true }));

  assert.match(html, /<div class="blog-intro">[\s\S]*<articlesummary>概要<\/articlesummary>[\s\S]*href="https:\/\/example\.com"/);
  assert.match(html, /<blog-toc><ol><li><a href="#user-content-折り返し">折り返し<\/a><ul><li><a href="#user-content-確認">確認<\/a>/);
  assert.match(html, /href="#user-content-折り返し-1">折り返し<\/a>/);
  assert.equal([...html.matchAll(/<section class="blog-chapter">/g)].length, 2);
  assert.doesNotMatch(html, /<blog-toc>[\s\S]* href="#[^"]*(?:コード内の見出し|footnote-label)"[\s\S]*<\/blog-toc>/);
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(ids.has(target), 'Missing fragment target: ' + target);
  }
});

test('short blog posts still render their content without an empty table of contents', () => {
  const html = renderArticle('お知らせ\n\n- その1\n- その2', { chapterLayout: true });
  assert.match(html, /<div class="blog-chapter"><p>お知らせ<\/p>[\s\S]*<li>その2<\/li>/);
  assert.doesNotMatch(html, /<blog-toc>|class="blog-intro"/);
});

test('opted-in guides keep semantic fee groups and build a top-level-only index', () => {
  const html = decodeURIComponent(renderArticle([
    '<div data-blog-guide="intro" style="position:fixed">見積もりをご案内します。</div>',
    '<blogtoc></blogtoc>',
    '## トラック',
    '<dl data-blog-guide="rates"><div><dt>トラック追加</dt><dd>3,000円未満</dd></div></dl>',
    '<div data-blog-guide="cases"><div data-blog-tone="included">基本料金内</div><div data-blog-tone="unknown">その他</div></div>',
    '### 補足',
    '<details data-blog-guide="detail"><summary>例を確認</summary><p>説明</p></details>',
  ].join('\n\n'), { chapterLayout: true }));

  assert.match(html, /class="blog-guide"/);
  assert.match(html, /<blog-toc-compact><ol role="list"><li><a href="#user-content-トラック">トラック<\/a><\/li><\/ol><\/blog-toc-compact>/);
  assert.match(html, /<h3 id="user-content-補足">補足<\/h3>/);
  assert.match(html, /<dl data-blog-guide="rates"><div><dt>トラック追加<\/dt><dd>3,000円未満<\/dd><\/div><\/dl>/);
  assert.match(html, /<div data-blog-guide="cases"><div data-blog-tone="included">基本料金内<\/div><div>その他<\/div><\/div>/);
  assert.match(html, /<details data-blog-guide="detail"><summary>例を確認<\/summary><p>説明<\/p><\/details>/);
  assert.doesNotMatch(html, /style=|blog-intro-label|<blogtoc>/);
});

test('block editor preserves legacy Markdown and generates sanitized figures, buttons and a movable TOC', () => {
  const load = loader();
  const { blogMarkdown, draftFromPost } = load('src/lib/blog-blocks.ts');
  const { readBlogDocument, getBlogSaveContent } = load('src/lib/blog-editor-input.ts');
  const legacy = '\n## 見出し\r\n\r\n**そのまま**\n';
  assert.equal(blogMarkdown(draftFromPost({ title: '既存記事', content: legacy, imageUrl: null, category: null }).blocks), legacy);
  const document = readBlogDocument({
    format: 1, title: 'ガイド', category: '', imageUrl: null,
    blocks: [
      { id: 'a', type: 'heading', level: 2, text: '準備' },
      { id: 'b', type: 'toc' },
      { id: 'c', type: 'image', src: '/images/example.png', alt: '" onload="bad', caption: '<script>禁止</script>' },
      { id: 'd', type: 'button', label: '料金表', href: '/pricing' },
    ],
  });
  const raw = getBlogSaveContent(document, true);
  const html = renderArticle(raw, { chapterLayout: true });
  assert.match(html, /<h2[^>]*>準備<\/h2>[\s\S]*<blog-toc>/);
  assert.match(html, /<figure><img[^>]*src="\/images\/example.png"[^>]*\/><figcaption>&lt;script&gt;/);
  assert.match(html, /<a class="blog-button" href="\/pricing">料金表<\/a>/);
  assert.doesNotMatch(html, /<script|<blogtoc/);
  const noToc = { ...document, blocks: document.blocks.filter(block => block.type !== 'toc') };
  assert.doesNotMatch(renderArticle(getBlogSaveContent(noToc, true), { chapterLayout: true }), /<blog-toc>|<blogtocoff>/);
  assert.throws(() => readBlogDocument({ ...document, blocks: [{ id: 'x', type: 'link', label: '禁止', href: 'javascript:alert(1)' }] }), /リンク先/);
  const emptyDraft = readBlogDocument({ ...document, title: '', blocks: [] });
  assert.ok(getBlogSaveContent(emptyDraft, false));
  assert.throws(() => getBlogSaveContent(emptyDraft, true), /タイトル/);
});

test('blog diagram blocks round-trip through the editor and preserve safe Markdown captions', () => {
  const load = loader();
  const { emptyBlock, blogMarkdown } = load('src/lib/blog-blocks.ts');
  const { readBlogBlocks } = load('src/lib/blog-editor-input.ts');
  const diagram = { ...emptyBlock('diagram', 'test-diagram'), preset: 'take-comping', description: 'テイク "1"', caption: '<b>キャプション</b>' };
  const blocks = readBlogBlocks([diagram]);
  assert.deepEqual(blocks, [diagram]);
  const html = renderArticle(blogMarkdown(blocks));
  assert.match(html, /<figure data-blog-diagram="take-comping" data-blog-description="テイク &quot;1&quot;"><figcaption>&lt;b&gt;キャプション&lt;\/b&gt;<\/figcaption><\/figure>/);
  assert.throws(() => readBlogBlocks([{ ...diagram, preset: 'constructor' }]), /図解テンプレート/);
});

test('API requires current consent and rejects forged enums and unsafe links before saving', async () => {
  for (const changes of [{termsAccepted:false},{termsVersion:'old'},{contactMethod:'unknown'},{contactMethod:'X (DM)',twitterId:''},{paymentMethod:'unknown'},{referenceUrl:'javascript:alert(1)'},{materialsUrl:'https://user:password@example.com'},{songTitle:''}]) {
    const {handler,saved}=orderHarness();const r=await handler(request({...validOrder,...changes}));assert.ok([400,409].includes(r.status));assert.equal(saved.length,0);
  }
});

test('every administrative page and layout checks authorization before reading data', async () => {
  function files(dir) { return fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => e.isDirectory() ? files(path.join(dir,e.name)) : [path.join(dir,e.name)]); }
  const filesToCheck=files(path.join(root,'src/app/admin')).filter(f=>/(page|layout)\.tsx$/.test(f));
  for(const file of filesToCheck){
    const source=fs.readFileSync(file,'utf8');const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    const fn=ast.statements.find(s=>ts.isFunctionDeclaration(s)&&s.modifiers?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword));
    assert.match(fn.body.statements[0].getText(ast), /^await requireAdminPage\(\);$/,file);
  }
  assert.ok(filesToCheck.length>=20);
});

test('consultations accept an undecided plan without creating a paid quotation', async () => {
  const {handler,saved}=orderHarness();const r=await handler(request({...validOrder,intent:'CONSULTATION',planId:'',message:'どのプランがよいですか？'}));assert.equal(r.status,201);assert.equal(saved[0].price,null);assert.equal(saved[0].planId,'無料相談');assert.equal((await r.json()).orderId,'order-1');
});

test('cut-up price uses rounded ten-second quantities and rejects forged quantities', () => {
 const load=loader();const {calculateOrderPrice}=load('src/lib/order-pricing.ts');const {validateOptionQuantities}=load('src/lib/order-validation.ts');const options=[{id:'cut',name:'カットアップ',priceText:'2,000円'}];assert.equal(calculateOrderPrice({price:10000},options,{cut:3}).total,16000);assert.throws(()=>validateOptionQuantities({cut:0},options),{status:400});assert.throws(()=>validateOptionQuantities({unknown:3},options),{status:400});
});

test('submission failures explain uncertainty and retry limits, requiring a saved entity instead of a receipt number', async () => {
  for(const fetchMock of [async()=>{throw Error('network');},async()=>new Response('<html>upstream failure</html>',{status:502}),async()=>Response.json({success:true})]){
    const {submitForm}=loader({fetch:fetchMock})('src/lib/form-submission.ts');await assert.rejects(()=>submitForm('/api/orders',{}),/入力内容は保持/);
  }
  const {submitForm}=loader({fetch:async()=>Response.json({error:'limit'},{status:429,headers:{'Retry-After':'60'}})})('src/lib/form-submission.ts');await assert.rejects(()=>submitForm('/api/orders',{}),{retryAfter:60,status:429});
  const accepted=loader({fetch:async()=>Response.json({success:true,orderId:'saved-order'})})('src/lib/form-submission.ts');
  assert.deepEqual(await accepted.submitForm('/api/orders',{}),{entityId:'saved-order'});
  const business=loader({fetch:async()=>Response.json({success:true,contactId:'saved-contact'})})('src/lib/form-submission.ts');
  assert.deepEqual(await business.submitForm('/api/business-contact',{}),{entityId:'saved-contact'});
});

test('calendar titles include the customer and song, handling missing titles and existing honorifics', () => {
 const { deadlineEvent } = loader()('src/lib/calendar-event.ts');
 const order = { id: 'qa-order', serviceType: 'MIX', clientName: ' ゑゐ ', songTitle: " no man's world " };
 assert.equal(deadlineEvent(order, '2026-12-31').summary, "[納品期限] ゑゐ様 - ボーカルMIX (no man's world)");
 for (const songTitle of [null, '', '   ']) {
  assert.equal(deadlineEvent({ ...order, clientName: 'ゑゐ様', songTitle }, '2026-12-31').summary, '[納品期限] ゑゐ様 - ボーカルMIX');
 }
 assert.equal(deadlineEvent({ ...order, serviceType: 'GUIDE' }, '2026-12-31').summary, "[納品期限] ゑゐ様 - ボーカルガイド (no man's world)");
 assert.equal(deadlineEvent({ ...order, serviceType: 'ORIGINAL' }, '2026-12-31').summary, "[納品期限] ゑゐ様 - オリジナル楽曲 (no man's world)");
 assert.equal(deadlineEvent({ ...order, clientName: ' ' }, '2026-12-31').summary, "[納品期限] 受付 qa-order - ボーカルMIX (no man's world)");
});

test('calendar dates use an exclusive end and synchronization renames the existing event without duplication', async () => {
 const { deadlineEvent, upsertDeadlineEvent } = loader()('src/lib/calendar-event.ts');
 const order = { id: 'qa-order', serviceType: 'MIX', clientName: 'ゑゐ', songTitle: "no man's world" };
 const event = deadlineEvent(order, '2026-12-31');
 assert.equal(event.end.date, '2027-01-01');
 assert.throws(() => deadlineEvent(order, '2026-02-30'));
 assert.equal(event.id, deadlineEvent(order, '2027-01-05').id);
 const stored = new Map(); let inserted = 0;
 const calendar = { events: {
  async update({ eventId, requestBody }) { if (!stored.has(eventId)) throw { code: 404 }; stored.set(eventId, requestBody); },
  async insert({ requestBody }) { inserted++; stored.set(requestBody.id, requestBody); }
 } };
 await upsertDeadlineEvent(calendar, 'qa', event);
 stored.set(event.id, { ...event, summary: '[納品期限] 受付 qa-order - ボーカルMIX' });
 await upsertDeadlineEvent(calendar, 'qa', deadlineEvent(order, '2027-01-05'));
 assert.equal(inserted, 1); assert.equal(stored.size, 1); assert.equal(stored.get(event.id).start.date, '2027-01-05');
 assert.equal(stored.get(event.id).summary, "[納品期限] ゑゐ様 - ボーカルMIX (no man's world)");
});

test('admin calendar sync uses saved customer and song data and rejects anonymous requests', async () => {
 const previous = ['GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_PRIVATE_KEY', 'GOOGLE_CALENDAR_ID'].map(key => [key, process.env[key]]);
 Object.assign(process.env, { GOOGLE_SERVICE_ACCOUNT_EMAIL: 'qa@example.invalid', GOOGLE_PRIVATE_KEY: 'qa-only', GOOGLE_CALENDAR_ID: 'qa-calendar' });
 try {
  let authorized = false, reads = 0, formalDeadline = '2026-12-31';
  const events = [], deleted = [];
  const route = loader({
   '@/lib/admin-api-auth': { isAdminRequest: async () => authorized },
   '@/lib/prisma': { prisma: { order: { async findUnique({ where }) {
    reads++; assert.equal(where.id, 'qa-order');
    return { id: where.id, serviceType: 'MIX', clientName: 'ゑゐ', songTitle: "no man's world", formalDeadline, requestedDeadline: '2026-12-24' };
   } } } },
   googleapis: { google: { auth: { JWT: class {} }, calendar: () => ({ events: {
    async update({ calendarId, requestBody }) { assert.equal(calendarId, 'qa-calendar'); events.push(requestBody); },
    async insert() { assert.fail('existing event should be updated'); },
    async delete({ calendarId, eventId }) { assert.equal(calendarId, 'qa-calendar'); deleted.push(eventId); },
   } }) } },
  })('src/app/api/admin/calendar/sync/route.ts');
  const body = { orderId: 'qa-order', deadline: '2026-12-31', clientName: 'untrusted input', songTitle: 'untrusted input' };
  assert.equal((await route.POST(request(body))).status, 401);
  assert.equal(reads, 0); assert.equal(events.length, 0);
  authorized = true;
  const response = await route.POST(request(body));
  assert.equal(response.status, 200); assert.equal((await response.json()).synced, true);
  assert.equal(events.length, 1);
  assert.equal(events[0].summary, "[納品期限] ゑゐ様 - ボーカルMIX (no man's world)");
  assert.equal((await route.POST(request({ ...body, deadline: '2026-12-24' }))).status, 409);
  assert.equal((await route.POST(request({ ...body, deadline: null }))).status, 409);
  formalDeadline = null;
  assert.equal((await route.POST(request({ ...body, deadline: null }))).status, 200);
  assert.deepEqual(deleted, [events[0].id]);
 } finally {
  for (const [key, value] of previous) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
 }
});

test('Proxy denies anonymous management APIs and redirects pages, allowing only the admin token', async () => {
 const secret = process.env.NEXTAUTH_SECRET; process.env.NEXTAUTH_SECRET = 'qa-test-secret';
 try {
  let token = null;
  const responses = { json: Response.json, next: () => new Response(null, {status: 204}), redirect: url => new Response(null,{status:307,headers:{Location:url.toString()}}) };
  const proxy = loader({'next-auth/jwt': { getToken: async () => token }, 'next/server': { NextResponse: responses }})('src/proxy.ts').proxy;
  const req = pathname => ({ url:'http://localhost'+pathname, nextUrl: new URL('http://localhost'+pathname) });
  assert.equal((await proxy(req('/api/admin/orders/test'))).status, 401);
  assert.match((await proxy(req('/admin/orders'))).headers.get('Location'), /login\?callbackUrl=/);
  token = { email: 'someone@example.invalid' }; assert.equal((await proxy(req('/api/admin/orders/test'))).status,401);
  token = { email: 'admin@sien-official.com' }; assert.equal((await proxy(req('/admin/orders'))).status,204);
 } finally { if(secret===undefined)delete process.env.NEXTAUTH_SECRET;else process.env.NEXTAUTH_SECRET=secret; }
});

test('additive migrations are repeatable and leave unrelated existing data intact', async () => {
 const { PGlite } = await import('@electric-sql/pglite'); const db = await PGlite.create();
 try {
  await db.exec(`CREATE TABLE "ExistingOrder" (id text primary key); INSERT INTO "ExistingOrder" VALUES ('qa-existing'); CREATE TABLE "Order" (id text primary key); INSERT INTO "Order" VALUES ('qa-feedback');`);
  const directories = ['202610010001_notification_outbox','202610010002_submission_receipts','202610010003_rate_limit','202610110001_retire_receipt_numbers','202610270001_order_feedback'];
  const sql = directories.map(name => fs.readFileSync(path.join(root,'prisma/migrations',name,'migration.sql'),'utf8')).join('\n');
  await db.exec(sql); await db.exec(sql);
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM "ExistingOrder"')).rows[0].count,1);
  const result = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`);
  assert.ok(['NotificationJob','SubmissionReceipt','ApiRateLimit','OrderFeedback'].every(name => result.rows.some(row => row.table_name===name)));
  await db.exec(`INSERT INTO "OrderFeedback" ("orderId",content,"updatedAt") VALUES ('qa-feedback','{}',CURRENT_TIMESTAMP); DELETE FROM "Order" WHERE id='qa-feedback';`);
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM "OrderFeedback"')).rows[0].count,0);
  await db.exec(`INSERT INTO "SubmissionReceipt" (id,"requestKey","payloadHash","receiptNumber","entityType","entityId",quote) VALUES ('old','old-key','hash','S-OLD','ORDER','old-order','{}');`);
  await db.exec(sql);
  assert.equal((await db.query(`SELECT "receiptNumber" FROM "SubmissionReceipt" WHERE id='old'`)).rows[0].receiptNumber,'S-OLD');
  await db.exec(`INSERT INTO "SubmissionReceipt" (id,"requestKey","payloadHash","entityType","entityId",quote) VALUES ('new','new-key','hash','ORDER','new-order','{}');`);
  assert.equal((await db.query(`SELECT "receiptNumber" FROM "SubmissionReceipt" WHERE id='new'`)).rows[0].receiptNumber,null);
 } finally { await db.close(); }
});

test('deadline and intake note columns preserve old requests and accounting rows', async () => {
 const { PGlite } = await import('@electric-sql/pglite'); const db = await PGlite.create();
 try {
  await db.exec(`
    CREATE TABLE "Order" (id text primary key, deadline text, "confirmedPrice" int, message text);
    CREATE TABLE "PaymentRecord" (id text primary key, "orderId" text REFERENCES "Order"(id), amount int);
    INSERT INTO "Order" VALUES ('old', '2026-12-12', 12300, '受付フォームからのご要望');
    INSERT INTO "PaymentRecord" VALUES ('receipt', 'old', 12300);
  `);
  await db.exec(fs.readFileSync(path.join(root,'prisma/migrations/202612090001_order_deadlines/migration.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'prisma/migrations/202612100001_order_intake_notes/migration.sql'),'utf8'));
  assert.deepEqual((await db.query('SELECT * FROM "Order"')).rows,
    [{ id: 'old', deadline: '2026-12-12', confirmedPrice: 12300, message: '受付フォームからのご要望', requestedDeadline: null, formalDeadline: null, intakeNotes: null }]);
  await db.exec(`UPDATE "Order" SET "formalDeadline" = '2026-12-20', "intakeNotes" = '電話での追加条件' WHERE id = 'old'`);
  assert.deepEqual((await db.query('SELECT deadline, "formalDeadline", message, "intakeNotes" FROM "Order"')).rows,
    [{ deadline: '2026-12-12', formalDeadline: '2026-12-20', message: '受付フォームからのご要望', intakeNotes: '電話での追加条件' }]);
  assert.deepEqual((await db.query('SELECT * FROM "PaymentRecord"')).rows, [{ id: 'receipt', orderId: 'old', amount: 12300 }]);
 } finally { await db.close(); }
});
