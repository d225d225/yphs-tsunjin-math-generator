// 用 Node 测试 Code.gs 里不需要 Google 服务的函数：node tests/test_code.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps_script/Code.gs'), 'utf8') +
  '\nthis.__t={mathText_,checkBlueprint_,autoFixMinutes_,parseJson_,groupQuestions_,clampInt_,normType_,normLevel_,T,lessonPlanHtml_,sourceLine_,rankModels_,stripNo_,stripLabel_,scaleMarks_,publicUrl_};', ctx);
const t = ctx.__t;
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };

// 数学式转换
const cases = [
  ['$x^2+2x+1$', 'x²+2x+1'], ['\\frac{1}{2}', '1/2'], ['\\frac{x+1}{3}', '(x+1)/3'],
  ['\\sqrt{3}', '√3'], ['\\sqrt{x+1}', '√(x+1)'], ['30^\\circ', '30°'], ['a \\leq b', 'a ≤ b'],
  ['\\angle ABC = 90^{\\circ}', '∠ABC = 90°'], ['x_1 + x_2', 'x₁ + x₂'], ['\\triangle ABC \\sim \\triangle DEF', '△ABC ∽ △DEF'],
  ['y=a(x-h)^2+k', 'y=a(x-h)²+k'], ['\\pi r^2', 'π r²'], ['\\text{RM}\\,500', 'RM 500'], ['50\\%', '50%'],
  ['普通文字没有符号', '普通文字没有符号'], ['\\sqrt[3]{8}', '³√8'], ['2^{x+1}', '2ˣ⁺¹'], ['2^{2a}', '2^(2a)'], ['\\left( x \\right)', '( x )'],
];
cases.forEach(([a, b]) => { assert.strictEqual(t.mathText_(a), b, a); pass++; });

// 时间验证与自动修正
const act = (phase, minutes) => ({ phase, minutes, title: 't' });
const good = { periods: [{ activities: [act('准备活动', 5), act('发展活动', 12), act('发展活动', 10), act('综合活动', 8)] }] };
ok(t.checkBlueprint_(good, 1).length === 0, 'good blueprint');
const bad = { periods: [
  { activities: [act('准备活动', 5), act('发展活动', 25), act('综合活动', 10)] },
  { activities: [act('准备活动', 3), act('发展活动', 20)] },
] };
const probs = t.checkBlueprint_(bad, 3);
ok(probs.some(p => p.includes('应有 3 节')), 'period count');
ok(probs.some(p => p.includes('40 分钟')), 'sum 40');
ok(probs.some(p => p.includes('缺少「综合活动」')), 'missing phase');
ok(t.autoFixMinutes_(bad) === true, 'fixed flag');
bad.periods.forEach(pd => ok(pd.activities.reduce((s, a) => s + a.minutes, 0) === 35, 'sum 35 after fix'));
ok(bad.periods[0].activities[0].minutes === 5, 'motivation untouched');
const tiny = { periods: [{ activities: [act('准备活动', 30), act('发展活动', 30), act('综合活动', 30)] }] };
t.autoFixMinutes_(tiny);
ok(tiny.periods[0].activities.reduce((s, a) => s + a.minutes, 0) === 35 && tiny.periods[0].activities.every(a => a.minutes >= 1), 'big overflow');
const strs = { periods: [{ activities: [act('准备活动', '5'), act('发展活动', '22.4'), act('综合活动', 8)] }] };
t.autoFixMinutes_(strs);
ok(strs.periods[0].activities.reduce((s, a) => s + a.minutes, 0) === 35, 'string minutes');
ok(t.autoFixMinutes_(JSON.parse(JSON.stringify(good))) === false, 'no change when ok');

// JSON 解析
ok(t.parseJson_('```json\n{"a":1}\n```').a === 1, 'fenced json');
ok(t.parseJson_('好的：{"a":2} 完').a === 2, 'embedded json');

// 题目分组排序
const g = t.groupQuestions_([{ type: '计算' }, { type: '选择' }, { type: '证明' }, { type: '选择' }, { type: '填充' }]);
ok(g.map(x => x.type).join() === '选择,填充,计算,证明' && g[0].items.length === 2, 'grouping');
ok(t.clampInt_('99', 1, 12) === 12 && t.clampInt_('', 1, 12) === 1, 'clamp');

// 繁体 AI 输出：阶段名称要能辨识
const hant = { periods: [{ activities: [act('引起動機', 5), act('發展活動', 12), act('發展活動', 10), act('綜合活動', 8)] }] };
ok(t.checkBlueprint_(hant, 1).length === 0, 'traditional phases accepted');
ok(hant.periods[0].activities.map(a => a.phase).join() === '准备活动,发展活动,发展活动,综合活动', 'phases normalized');
ok(t.normType_('選擇題') === '选择' && t.normType_('證明') === '证明' && t.normType_('計算題') === '计算', 'types');
ok(t.normLevel_('基礎') === '基础' && t.normLevel_('挑戰') === '挑战', 'levels');

// 教学活动设计表（依范本）
ok(t.checkBlueprint_({ periods: [{ activities: [act('引起动机', 5), act('发展活动', 12), act('发展活动', 10), act('综合活动', 8)] }] }, 1).length === 0, '引起动机 视为准备活动');
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample_blueprint.json'), 'utf8'));
const html = t.lessonPlanHtml_(sample);
['教学领域', '数学科', '教学单元', '授课班级', '教学教师', '实施节数', '每节 35 分钟', '教材来源', '教学目标',
 '壹、准备活动', '贰、发展活动', '参、综合活动', '活动一：', '活动二：', '参考资料（含论文', '附录（学习单'].forEach(k => ok(html.includes(k), 'plan has ' + k));
ok(html.includes('☑教科书<u>&nbsp;董总统一课本&nbsp;</u>版</span>'), 'source checked');
ok(!/<script/i.test(html) && html.includes('&lt;b&gt;'), 'escaped');
fs.writeFileSync(path.join(__dirname, 'out_lesson_plan.html'), html);

// 模型排序：新版本、正式版、非 lite 优先；排除图像／语音模型
const ranked = t.rankModels_(['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-flash-preview-09', 'gemini-3.5-flash-image', 'gemini-2.5-pro', 'gemini-2.5-flash-tts']);
ok(ranked.join() === 'gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.5-flash-preview-09,gemini-2.5-flash', 'rank: ' + ranked.join());

// 实测发现的问题
ok(t.stripNo_('1. 写出顶点') === '写出顶点' && t.stripNo_('(2) 求值') === '求值' && t.stripNo_('3、证明') === '证明' && t.stripNo_('2x+1=0 的解') === '2x+1=0 的解', 'stripNo');
ok(t.stripLabel_('例题 1：将 y 化成', '例题') === '将 y 化成' && t.stripLabel_('解：y = 3', '解') === 'y = 3' && t.stripLabel_('解方程', '解') === '解方程', 'stripLabel');
const qs = [5, 5, 5, 5, 8, 9, 8, 15, 15, 20].map(m => ({ marks: m }));
t.scaleMarks_(qs, 100);
ok(qs.reduce((s, q) => s + q.marks, 0) === 100 && qs.every(q => q.marks >= 1), 'marks 100: ' + qs.map(q => q.marks));
ok(t.publicUrl_('https://script.google.com/a/yphs.tw/macros/s/ABC/exec') === 'https://script.google.com/macros/s/ABC/exec', 'url a/domain');
ok(t.publicUrl_('https://script.google.com/a/macros/yphs.tw/s/ABC/exec') === 'https://script.google.com/macros/s/ABC/exec', 'url a/macros/domain');
ok(t.publicUrl_('https://script.google.com/macros/s/ABC/exec') === 'https://script.google.com/macros/s/ABC/exec', 'url plain');
const one = { periods: [{ activities: [act('准备活动', 5), act('发展活动', 25), act('综合活动', 5)] }] };
ok(t.checkBlueprint_(one, 1).some(p => p.includes('只有 1 个活动')), 'single dev activity flagged');
ok(!html.includes('<b>') && html.includes('font-weight:bold'), 'bold via style');

// 通关密码：没设定时不检查，有设定时要相符
const props = {};
const ctx2 = { console, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: x => ({ setMimeType: () => JSON.parse(x) }) } };
vm.createContext(ctx2);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps_script/Code.gs'), 'utf8'), ctx2);
const post = body => vm.runInContext('doPost', ctx2)({ postData: { contents: JSON.stringify(body) } });
ok(post({ action: 'ping' }).ok === true, 'no password set → ok');
ok(post({ action: 'ping' }).result.needPassword === false, 'needPassword false');
props.ACCESS_PASSWORD = 'abc';
ok(post({ action: 'ping', password: 'x' }).ok === false, 'wrong password rejected');
ok(post({ action: 'ping', password: 'abc' }).ok === true, 'right password ok');

// 预设模型全部 404 → 自动查询可用模型
const calls = [];
const ctx3 = { console, Utilities: { sleep() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => ({ GEMINI_API_KEY: 'k' })[k] || null }) },
  UrlFetchApp: { fetch(url) {
    calls.push(url.replace('https://generativelanguage.googleapis.com/v1beta/models', ''));
    const R = (code, obj) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(obj) });
    if (/\?pageSize/.test(url)) return R(200, { models: [
      { name: 'models/gemini-9.0-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-9.0-flash-image', supportedGenerationMethods: ['generateContent'] }] });
    if (/gemini-9\.0-flash:/.test(url)) return R(200, { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] });
    return R(404, { error: { message: 'no longer available' } });
  } } };
vm.createContext(ctx3);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps_script/Code.gs'), 'utf8'), ctx3);
const gr = vm.runInContext('gemini_', ctx3)([{ text: 'hi' }]);
ok(gr.model === 'gemini-9.0-flash' && gr.data.ok === true, 'discovered model used: ' + calls.join(' '));
ok(!calls.some(c => /image/.test(c)), 'image model skipped');

console.log('全部通过：' + pass + ' 项');
