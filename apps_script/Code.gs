/**
 * 循中AI强化数学教材产生器 — Google Apps Script 后端
 *
 * 部署：网页应用程序，执行身分「我」，存取权「任何人」。
 * 指令码属性（专案设定 → 指令码属性）：
 *   GEMINI_API_KEY    Google AI Studio 申请的金钥（必填）
 *   OUTPUT_FOLDER_ID  产出档案存放的云端资料夹 ID（必填）
 *   ACCESS_PASSWORD   通关密码（必填）
 *   GEMINI_MODEL      选填，可用逗号列出多个模型，依序尝试；预设 gemini-2.5-flash,gemini-flash-latest,gemini-2.5-flash-lite
 *
 * 第一次贴上程式后，请在编辑器上方选择 testSetup 按「执行」，完成授权并检查设定。
 */

const APP_NAME = '循中AI强化数学教材产生器';
const PERIOD_MIN = 35;
const DEFAULT_MODELS = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite'];
const PHASES = ['引起动机', '发展活动', '综合活动'];

// ───────────────────────── 进入点 ─────────────────────────

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    const pw = prop_('ACCESS_PASSWORD', true);
    if (String(p.password || '') !== pw) return json_({ ok: false, error: '通关密码不正确' });
    const fn = ACTIONS[p.action];
    if (!fn) return json_({ ok: false, error: '未知的动作：' + p.action });
    return json_({ ok: true, result: fn(p.payload || {}) });
  } catch (err) {
    console.error(err && err.stack || err);
    return json_({ ok: false, error: friendlyError_(err) });
  }
}

/** ?page=<档案ID> 显示存在云端的教学网页；没有参数时回报服务状态。 */
function doGet(e) {
  const id = e && e.parameter && e.parameter.page;
  if (!id) return json_({ ok: true, result: APP_NAME + ' 后端运作中' });
  let file;
  try { file = DriveApp.getFileById(id); } catch (err) { file = null; }
  if (!file || !isInside_(file, prop_('OUTPUT_FOLDER_ID', true))) {
    return HtmlService.createHtmlOutput('<p style="color:#000">找不到这个教学网页。</p>');
  }
  const html = file.getBlob().getDataAsString('UTF-8');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [null, '教学网页'])[1];
  return HtmlService.createHtmlOutput(html).setTitle(title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

const ACTIONS = {
  ping: () => ({ app: APP_NAME, periodMinutes: PERIOD_MIN }),
  blueprint: blueprint_,
  buildLessonPlan: buildLessonPlan_,
  slidesContent: slidesContent_,
  buildSlides: buildSlides_,
  quizContent: quizContent_,
  buildQuiz: buildQuiz_,
  webContent: webContent_,
  saveWebpage: saveWebpage_,
};

/** 在编辑器手动执行：完成授权，并检查三个指令码属性与 Gemini 连线。 */
function testSetup() {
  const key = prop_('GEMINI_API_KEY', true);
  const folder = DriveApp.getFolderById(prop_('OUTPUT_FOLDER_ID', true));
  prop_('ACCESS_PASSWORD', true);
  console.log('✔ 资料夹：' + folder.getName());
  const doc = DocumentApp.create('授权测试（可删除）');
  const slides = SlidesApp.create('授权测试（可删除）');
  DriveApp.getFileById(doc.getId()).setTrashed(true);
  DriveApp.getFileById(slides.getId()).setTrashed(true);
  console.log('✔ Google 文件与简报权限正常');
  const r = gemini_([{ text: '请只输出 JSON：{"ok":true,"msg":"你好"}' }]);
  console.log('✔ Gemini 连线正常：' + JSON.stringify(r.data) + '（模型 ' + r.model + '）');
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    console.log('✔ 资料夹可设为「知道连结的任何人可检视」');
  } catch (err) {
    console.warn('⚠ 学校帐号不允许对外分享，外校老师可能打不开产出的文件：' + err);
  }
  return key ? '设定完成' : '';
}

// ───────────────────────── 1. 教学蓝图 ─────────────────────────

function blueprint_(p) {
  const n = clampInt_(p.periods, 1, 12);
  const folder = makeOutputFolder_(p.topic);
  const parts = [{ text: blueprintPrompt_(p, n) }];
  (p.files || []).forEach(f => {
    if (f && f.data && f.mimeType) parts.push({ inlineData: { mimeType: f.mimeType, data: f.data } });
  });
  const links = fetchLinks_(p.links || []);
  if (links) parts.push({ text: links });

  let r = gemini_(parts);
  let bp = r.data;
  let problems = checkBlueprint_(bp, n);
  let retried = false;
  if (problems.length) {
    retried = true;
    const fix = gemini_([{
      text: '以下是你上一版输出的教学蓝图 JSON，它有这些问题：\n- ' + problems.join('\n- ') +
        '\n\n请修正上述问题后，输出完整的 JSON（结构不变）。提醒：共 ' + n + ' 节，每节所有活动的 minutes 加总必须刚好等于 ' +
        PERIOD_MIN + '，每节都要有引起动机、发展活动、综合活动。\n\n' + JSON.stringify(bp),
    }]);
    bp = fix.data;
    problems = checkBlueprint_(bp, n);
  }
  const autoFixed = autoFixMinutes_(bp);
  bp.periodMinutes = PERIOD_MIN;
  bp.input = {
    topic: p.topic, objectives: p.objectives, periods: n, source: p.source, grade: p.grade,
    chapterRef: p.chapterRef, teacher: p.teacher, lang: p.lang, links: p.links || [],
    fileNames: (p.files || []).map(f => f.name).concat((p.texts || []).map(t => t.name)),
  };
  return {
    blueprint: bp, folderId: folder.id, folderUrl: folder.url, shared: folder.shared,
    model: r.model, retried: retried, autoFixed: autoFixed,
    remainingProblems: checkBlueprint_(bp, n),
  };
}

function blueprintPrompt_(p, n) {
  const texts = (p.texts || []).map(t => '【档案：' + t.name + '】\n' + String(t.text || '').slice(0, 30000)).join('\n\n');
  return [
    langRule_(p.lang),
    '请为以下单元设计 ' + n + ' 节课的教学蓝图。循人中学一节课 ' + PERIOD_MIN + ' 分钟，所以共 ' + n * PERIOD_MIN + ' 分钟。',
    '',
    '【教学主题】' + (p.topic || ''),
    '【教学目标（老师填写）】\n' + (p.objectives || ''),
    '【适用年级／课程】' + (p.grade || '未指定'),
    '【对应课程标准】' + (p.chapterRef || '请依主题自行对应独中课程标准'),
    '【教材来源】' + (p.source || '未指定'),
    '【设计者】' + (p.teacher || ''),
    (p.files && p.files.length) ? '【老师上传的教材】见附件（' + p.files.map(f => f.name).join('、') + '）' : '',
    texts ? '【老师上传的教材（文字）】\n' + texts : '',
    (p.links && p.links.length) ? '【教学相关连结】\n' + p.links.join('\n') : '',
    '',
    '设计要求：',
    '1. 恰好 ' + n + ' 节。每一节都必须包含「引起动机」「发展活动」「综合活动」三个阶段（phase 只能填这三个词），每个活动的 minutes 为正整数，且每一节所有活动的 minutes 加总必须刚好等于 ' + PERIOD_MIN + '。建议引起动机 3–6 分钟、发展活动 20–26 分钟、综合活动 5–8 分钟。',
    '2. 以学生为主体：安排探究、分组讨论、任务学习；引起动机采用课程标准建议的问题情境法之一（借助故事、猜想和验证、连结生活、利用问题、利用游戏、设立疑点、动手实验操作、设置悬念、新旧知识连接点），并写明是哪一种。',
    '3. 学习标准与表现标准使用独中《高中数学课程标准》的代码：认知 Ca 数学元素、Cb 数学知识、Cc 数学程序（层次 1记忆 2理解 3运用 4分析 5评估 6创造）；技能 Pa 数学化、Pb 分析、Pc 解决问题、Pd 沟通、Pe 使用工具（层次 1模仿 2操作 3精确 4协调 5自然化）；情意 Aa 学习信心、Ab 动机、Ac 数学观（层次 1接受 2反应 3价值判断 4价值的组织 5价值的性格化）。表现标准的 code 写成如 Cb2、Pa3、Aa4。',
    '4. 核心素养从独中九项核心素养中选 2–3 项：A1 身心平衡与美感素养、A2 善用知识与运用科技、A3 创意思维与解决问题、B1 积极态度与正面价值、B2 领导能力与团队合作、B3 语言素养与沟通表达、C1 品德素质与人文关怀、C2 国家认同与多元文化、C3 全球视野与永续发展。',
    '5. 若老师上传了教材，例题与活动必须以教材内容为依据，并在 materialNotes 说明用到教材的哪些部分；若没有上传，materialNotes 写「未上传教材，依课程标准设计」。',
    '6. 合理融入 AI 与数位工具（如 GeoGebra、Desmos、Kahoot!、Google Form、生成式 AI 讨论），写出具体做法与教师把关重点。',
    '7. terms 列出本单元 6–10 个重要数学名词的华文、英文、马来文对照（课程目标 CO6 要求）。',
    '8. 每节 examples 2–3 题，附完整解答；数学必须正确，请自行验算。',
    '9. 数学式一律用一般文字与 Unicode 符号书写（如 x²、√3、≤、π、△ABC、∠A），不要使用 LaTeX 或 $ 符号。',
    '',
    '只输出 JSON，结构如下：',
    JSON.stringify({
      unitTitle: '单元名称', grade: '适用年级／课程', summary: '本单元设计理念（2–3 句）',
      objectives: ['学生能……'], prerequisites: ['先备知识'],
      contentStandards: ['课程标准内容条目，例如 2.3.2 一元二次函数的图像、开口方向、对称轴、顶点、最值'],
      learningStandards: [{ code: 'Cb', dimension: '认知', description: '……' }],
      performanceStandards: [{ code: 'Cb2', level: '理解', description: '……' }],
      coreLiteracies: ['A3 创意思维与解决问题'],
      terms: [{ zh: '抛物线', en: 'parabola', ms: 'parabola' }],
      resources: ['教具与数位资源'], aiIntegration: ['AI 融入方式'], materialNotes: '……',
      differentiation: '差异化教学（照顾不同程度学生）', homework: '课后作业',
      periods: [{
        no: 1, title: '本节标题', goals: ['本节目标'], situationMethod: '问题情境法名称',
        activities: [{
          phase: '引起动机', minutes: 5, title: '活动名称', teacher: '教师做什么', students: '学生做什么',
          resources: '教学资源', assessment: '评量方式',
        }],
        keyPoints: ['本节重点'], examples: [{ question: '例题', solution: '完整解答' }], boardPlan: '板书设计',
      }],
    }),
  ].filter(s => s !== '').join('\n');
}

function checkBlueprint_(bp, n) {
  const out = [];
  if (!bp || !Array.isArray(bp.periods)) return ['缺少 periods'];
  if (bp.periods.length !== n) out.push('应有 ' + n + ' 节，实际有 ' + bp.periods.length + ' 节');
  bp.periods.forEach((pd, i) => {
    const acts = Array.isArray(pd.activities) ? pd.activities : [];
    const sum = acts.reduce((s, a) => s + (Number(a.minutes) || 0), 0);
    if (sum !== PERIOD_MIN) out.push('第 ' + (i + 1) + ' 节时间加总为 ' + sum + ' 分钟，应为 ' + PERIOD_MIN + ' 分钟');
    PHASES.forEach(ph => {
      if (!acts.some(a => a.phase === ph)) out.push('第 ' + (i + 1) + ' 节缺少「' + ph + '」');
    });
  });
  return out;
}

/** AI 修正后仍不等于 35 分钟时，调整发展活动中最长的活动，使每节刚好 35 分钟。回传是否有调整。 */
function autoFixMinutes_(bp) {
  let changed = false;
  (bp.periods || []).forEach((pd, i) => {
    pd.no = i + 1;
    const acts = Array.isArray(pd.activities) ? pd.activities : (pd.activities = []);
    if (!acts.length) acts.push({ phase: '发展活动', minutes: PERIOD_MIN, title: '课堂活动' });
    acts.forEach(a => {
      const m = Math.max(1, Math.round(Number(a.minutes) || 0));
      if (m !== a.minutes) changed = true;
      a.minutes = m;
    });
    let diff = PERIOD_MIN - acts.reduce((s, a) => s + a.minutes, 0);
    if (diff) changed = true;
    let guard = 500;
    while (diff !== 0 && guard-- > 0) {
      const step = diff > 0 ? 1 : -1;
      const pool = acts.filter(a => step > 0 || a.minutes > 2);
      const dev = pool.filter(a => a.phase === '发展活动');
      const pick = (dev.length ? dev : pool).reduce((a, b) => (b.minutes > a.minutes ? b : a), (dev.length ? dev : pool)[0]);
      if (!pick) break;
      pick.minutes += step;
      diff -= step;
    }
  });
  return changed;
}

// ───────────────────────── 2. 教学活动设计（Google 文件） ─────────────────────────

function buildLessonPlan_(p) {
  const bp = p.blueprint;
  const inp = bp.input || {};
  const folder = DriveApp.getFolderById(p.folderId);
  const n = bp.periods.length;
  const doc = DocumentApp.create(fileTitle_(bp, '教学活动设计'));
  const body = doc.getBody();
  pageSetup_(body);

  heading_(body, '循中AI强化数学　教学活动设计', DocumentApp.ParagraphHeading.TITLE, true);
  para_(body, '单元：' + T(bp.unitTitle || inp.topic) + '　｜　' + n + ' 节，共 ' + n * PERIOD_MIN + ' 分钟（每节 ' + PERIOD_MIN + ' 分钟）', true);

  const info = [
    ['单元名称', T(bp.unitTitle || inp.topic)],
    ['适用年级／课程', T(bp.grade || inp.grade || '')],
    ['教材来源', T(inp.source || '')],
    ['设计者', T(inp.teacher || '')],
    ['节数与时间', n + ' 节，共 ' + n * PERIOD_MIN + ' 分钟'],
    ['设计理念', T(bp.summary)],
    ['先备知识', lines_(bp.prerequisites)],
    ['教学目标', numbered_(bp.objectives)],
    ['内容标准', lines_(bp.contentStandards)],
    ['学习标准', lines_((bp.learningStandards || []).map(s => s.code + '（' + (s.dimension || '') + '）' + (s.description || '')))],
    ['表现标准', lines_((bp.performanceStandards || []).map(s => s.code + ' ' + (s.level || '') + '：' + (s.description || '')))],
    ['核心素养', lines_(bp.coreLiteracies)],
    ['三语数学名词', lines_((bp.terms || []).map(t => t.zh + '｜' + t.en + '｜' + t.ms))],
    ['教学资源', lines_(bp.resources)],
    ['AI 融入教学', lines_(bp.aiIntegration)],
    ['教材运用说明', T(bp.materialNotes)],
    ['差异化教学', T(bp.differentiation)],
  ];
  const t1 = body.appendTable(info);
  styleTable_(t1, [110, 370], false);
  for (let r = 0; r < t1.getNumRows(); r++) shade_(t1.getCell(r, 0), '#EFEFEF', true);

  bp.periods.forEach(pd => {
    heading_(body, '第 ' + pd.no + ' 节　' + T(pd.title) + '（' + PERIOD_MIN + ' 分钟）', DocumentApp.ParagraphHeading.HEADING1);
    if (pd.goals && pd.goals.length) para_(body, '本节目标：' + pd.goals.map(T).join('；'));
    if (pd.situationMethod) para_(body, '问题情境法：' + T(pd.situationMethod));
    const rows = [['教学活动', '时间', '教学资源', '评量方式']];
    const phaseRows = [];
    PHASES.forEach((ph, k) => {
      const acts = pd.activities.filter(a => a.phase === ph);
      if (!acts.length) return;
      phaseRows.push(rows.length);
      rows.push(['一二三'[k] + '、' + ph, acts.reduce((s, a) => s + a.minutes, 0) + ' 分钟', '', '']);
      acts.forEach(a => rows.push([
        '【' + T(a.title) + '】\n教师：' + T(a.teacher) + '\n学生：' + T(a.students),
        a.minutes + ' 分钟', T(a.resources), T(a.assessment),
      ]));
    });
    const other = pd.activities.filter(a => PHASES.indexOf(a.phase) < 0);
    other.forEach(a => rows.push(['【' + T(a.title) + '】\n教师：' + T(a.teacher) + '\n学生：' + T(a.students), a.minutes + ' 分钟', T(a.resources), T(a.assessment)]));
    rows.push(['合计', pd.activities.reduce((s, a) => s + a.minutes, 0) + ' 分钟', '', '']);
    const t = body.appendTable(rows);
    styleTable_(t, [250, 55, 90, 85], true);
    phaseRows.forEach(r => { for (let c = 0; c < 4; c++) shade_(t.getCell(r, c), '#F6F6F6', true); });
    for (let c = 0; c < 4; c++) shade_(t.getCell(rows.length - 1, c), '#EFEFEF', true);

    if (pd.keyPoints && pd.keyPoints.length) {
      heading_(body, '本节重点', DocumentApp.ParagraphHeading.HEADING3);
      pd.keyPoints.forEach(k => body.appendListItem(T(k)).setGlyphType(DocumentApp.GlyphType.BULLET));
    }
    if (pd.examples && pd.examples.length) {
      heading_(body, '例题', DocumentApp.ParagraphHeading.HEADING3);
      pd.examples.forEach((ex, i) => {
        para_(body, '例题 ' + (i + 1) + '：' + T(ex.question), true);
        para_(body, '解：' + T(ex.solution));
      });
    }
    if (pd.boardPlan) {
      heading_(body, '板书设计', DocumentApp.ParagraphHeading.HEADING3);
      para_(body, T(pd.boardPlan));
    }
  });

  heading_(body, '课后作业', DocumentApp.ParagraphHeading.HEADING1);
  para_(body, T(bp.homework || ''));

  heading_(body, '表现标准检核表', DocumentApp.ParagraphHeading.HEADING1);
  para_(body, '依《高中数学课程标准》附录 2 表现标准模板，圈选学生达到的层次。');
  const check = [['构面', '项目', '层次（圈选）']];
  [['认知 (C)', 'Ca 数学元素', 6], ['', 'Cb 数学知识', 6], ['', 'Cc 数学程序', 6],
   ['技能 (P)', 'Pa 数学化', 5], ['', 'Pb 分析', 5], ['', 'Pc 解决问题', 5], ['', 'Pd 沟通', 5], ['', 'Pe 使用工具', 5],
   ['情意 (A)', 'Aa 学习信心', 5], ['', 'Ab 动机', 5], ['', 'Ac 数学观', 5]]
    .forEach(r => check.push([r[0], r[1], Array.from({ length: r[2] }, (_, i) => String(i + 1)).join('　　')]));
  const t2 = body.appendTable(check);
  styleTable_(t2, [80, 120, 280], true);

  heading_(body, '教学反思', DocumentApp.ParagraphHeading.HEADING1);
  ['学生学习表现：', '目标达成情形：', '下次改进：'].forEach(s => para_(body, s + '\n\n'));

  dropLeadingBlank_(body);
  doc.saveAndClose();
  return fileResult_(DriveApp.getFileById(doc.getId()), folder, 'document');
}

// ───────────────────────── 3. 教学简报（Google 简报） ─────────────────────────

function slidesContent_(p) {
  const bp = p.blueprint;
  const nos = (p.periodNos && p.periodNos.length) ? p.periodNos : bp.periods.map(x => x.no);
  const sel = bp.periods.filter(x => nos.indexOf(x.no) >= 0);
  const prompt = [
    langRule_((bp.input || {}).lang),
    '根据以下教学蓝图，为第 ' + nos.join('、') + ' 节制作上课用的投影片内容与讲稿。每节 ' + PERIOD_MIN + ' 分钟。',
    '要求：',
    '1. 每节 7–10 张，依活动顺序：节标题与目标 → 引起动机 → 概念讲解 → 例题（题目一张、解答一张）→ 学生活动／随堂练习 → 小结。',
    '2. 投影片要大字、精简：每张 bullets 最多 5 行，每行最多 28 个字。',
    '3. notes 是老师的讲稿：口语化、可直接照着讲，写出提问、预期学生回答、转场语句，并在开头标示建议时间（例如「⏱ 约 4 分钟」）。同一节所有投影片的建议时间加总应等于 ' + PERIOD_MIN + ' 分钟。',
    '4. 数学式一律用 Unicode 符号（x²、√3、≤、π、∠A），不要使用 LaTeX 或 $。',
    '5. kind 只能是 cover（本节标题）、content、example、activity、summary 之一。',
    '只输出 JSON：' + JSON.stringify({ slides: [{ period: 1, kind: 'content', title: '标题', bullets: ['重点'], notes: '⏱ 约 3 分钟。讲稿……' }] }),
    '',
    '教学蓝图：' + JSON.stringify(Object.assign({}, bp, { periods: sel, input: undefined })),
  ].join('\n');
  return gemini_([{ text: prompt }]).data;
}

function buildSlides_(p) {
  const bp = p.blueprint;
  const folder = DriveApp.getFolderById(p.folderId);
  const font = ((bp.input || {}).lang === 'zh-Hant') ? 'Noto Sans TC' : 'Noto Sans SC';
  const pres = SlidesApp.create(fileTitle_(bp, '教学简报'));
  const W = pres.getPageWidth(), H = pres.getPageHeight();
  const first = pres.getSlides()[0];

  const cover = pres.appendSlide(SlidesApp.PredefinedLayout.BLANK);
  band_(cover, W, H, true);
  box_(cover, T(bp.unitTitle || (bp.input || {}).topic), 40, H * 0.3, W - 80, 90, 40, true, font, true);
  box_(cover, (bp.grade ? T(bp.grade) + '　｜　' : '') + bp.periods.length + ' 节 × ' + PERIOD_MIN + ' 分钟', 40, H * 0.3 + 95, W - 80, 40, 22, false, font, true);
  box_(cover, '循中AI强化数学', 40, H - 50, W - 80, 30, 14, false, font, true);
  notes_(cover, '单元简介：' + T(bp.summary || ''));

  (p.slides || []).forEach(s => {
    const sl = pres.appendSlide(SlidesApp.PredefinedLayout.BLANK);
    const bullets = (s.bullets || []).map(T).filter(Boolean);
    if (s.kind === 'cover') {
      band_(sl, W, H, true);
      box_(sl, '第 ' + s.period + ' 节', 40, H * 0.22, W - 80, 50, 26, false, font, true);
      box_(sl, T(s.title), 40, H * 0.22 + 50, W - 80, 80, 36, true, font, true);
      if (bullets.length) box_(sl, bullets.join('\n'), 60, H * 0.22 + 135, W - 120, H * 0.4, 20, false, font, true);
    } else {
      band_(sl, W, H, false);
      box_(sl, T(s.title), 30, 14, W - 60, 56, 30, true, font, false);
      const len = bullets.join('').length;
      const size = len > 200 ? 18 : len > 130 ? 21 : 24;
      if (bullets.length) {
        const b = box_(sl, bullets.join('\n'), 40, 88, W - 80, H - 130, size, false, font, false);
        b.getText().getListStyle().applyListPreset(SlidesApp.ListPreset.DISC_CIRCLE_SQUARE);
        b.getText().getParagraphStyle().setSpaceBelow(8);
      }
      box_(sl, '第 ' + s.period + ' 节｜循中AI强化数学', 30, H - 32, W - 60, 22, 11, false, font, false);
    }
    notes_(sl, T(s.notes || ''));
  });
  first.remove();
  pres.saveAndClose();
  return fileResult_(DriveApp.getFileById(pres.getId()), folder, 'presentation');
}

function band_(slide, W, H, cover) {
  slide.getBackground().setSolidFill('#FFFFFF');
  const r = cover
    ? slide.insertShape(SlidesApp.ShapeType.RECTANGLE, 0, 0, 14, H)
    : slide.insertShape(SlidesApp.ShapeType.RECTANGLE, 0, 76, W, 3);
  r.getFill().setSolidFill('#B91C1C');
  r.getBorder().setTransparent();
}

function box_(slide, text, x, y, w, h, size, bold, font, center) {
  const tb = slide.insertTextBox(text || ' ', x, y, w, h);
  const st = tb.getText().getTextStyle();
  st.setFontSize(size).setBold(!!bold).setForegroundColor('#000000').setFontFamily(font);
  if (center) tb.getText().getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
  return tb;
}

function notes_(slide, text) {
  try { slide.getNotesPage().getSpeakerNotesShape().getText().setText(text || ' '); } catch (e) { /* 忽略 */ }
}

// ───────────────────────── 4. 评量卷 ─────────────────────────

function quizContent_(p) {
  const bp = p.blueprint || {};
  const inp = bp.input || {};
  const cfg = p.config || {};
  const types = (cfg.types && cfg.types.length) ? cfg.types : ['选择', '填充', '计算', '证明'];
  const levels = (cfg.levels && cfg.levels.length) ? cfg.levels : ['基础', '进阶', '挑战'];
  const count = clampInt_(cfg.count || 15, 3, 40);
  const prompt = [
    langRule_(cfg.lang || inp.lang),
    '请为「' + (cfg.topic || bp.unitTitle || inp.topic) + '」出一份评量卷，共 ' + count + ' 题。',
    '题型只用：' + types.join('、') + '。难度层次：' + levels.join('、') + '（依序由浅入深，各层次题数大致平均）。',
    cfg.note ? '老师的出题要求：' + cfg.note : '',
    '要求：',
    '1. 难度与用语符合马来西亚华文独中统考：选择题为四选一（A、B、C、D），作答题标示配分并要求写出过程。全卷配分合计 100 分。',
    '2. 情境本地化（RM、巴仙、马来西亚地名，人物可用美玲、Ahmad、Siti、Kumar 等）。',
    '3. 每一题都要自行验算，答案必须正确；选择题只有一个正确选项，干扰选项要合理。',
    '4. 避免一定要看图才能作答的题目；如需图形，请在题目中用文字完整描述。',
    '5. 数学式一律用 Unicode 符号（x²、√3、≤、π、∠A、△ABC），不要使用 LaTeX 或 $。',
    '6. type 只能是：' + types.join('、') + '；level 只能是：' + levels.join('、') + '。选择题 options 为 4 个选项文字（不含 A. 前缀），answer 填 A/B/C/D；其他题 options 为空阵列。',
    '7. solution 写完整解题过程；rubric 写评分标准（每一步几分）。',
    (cfg.avoid && cfg.avoid.length) ? '8. 不要与以下题目重复或只改数字：\n' + cfg.avoid.slice(0, 60).join('\n') : '',
    '只输出 JSON：' + JSON.stringify({
      title: '评量卷标题',
      questions: [{ type: '选择', level: '基础', marks: 3, question: '题目', options: ['选项1', '选项2', '选项3', '选项4'], answer: 'B', solution: '解题过程', rubric: '评分标准' }],
    }),
    bp.periods ? '\n教学蓝图（出题范围与重点）：' + JSON.stringify({ unitTitle: bp.unitTitle, objectives: bp.objectives, contentStandards: bp.contentStandards, keyPoints: bp.periods.map(x => x.keyPoints), examples: bp.periods.map(x => x.examples) }) : '',
  ].filter(Boolean).join('\n');
  const data = gemini_([{ text: prompt }]).data;
  data.questions = (data.questions || []).filter(q => q && q.question);
  return data;
}

function buildQuiz_(p) {
  const quiz = p.quiz;
  const bp = p.blueprint || {};
  const folder = DriveApp.getFolderById(p.folderId || makeOutputFolder_(quiz.title || '随堂出题').id);
  const base = fileTitle_(bp.unitTitle ? bp : { unitTitle: quiz.title }, p.suffix || '评量卷');
  const groups = groupQuestions_(quiz.questions || []);
  const total = (quiz.questions || []).reduce((s, q) => s + (Number(q.marks) || 0), 0);

  const paper = DocumentApp.create(base);
  let body = paper.getBody();
  pageSetup_(body);
  heading_(body, T(quiz.title || '评量卷'), DocumentApp.ParagraphHeading.TITLE, true);
  para_(body, '班级：________　姓名：______________　座号：____　得分：________', true);
  if (total) para_(body, '全卷共 ' + quiz.questions.length + ' 题，满分 ' + total + ' 分。作答题须写出过程。', true);
  let num = 0;
  groups.forEach((g, gi) => {
    const sub = g.items.reduce((s, q) => s + (Number(q.marks) || 0), 0);
    heading_(body, '一二三四五六'[gi] + '、' + g.type + '题' + (sub ? '（' + sub + ' 分）' : ''), DocumentApp.ParagraphHeading.HEADING2);
    g.items.forEach(q => {
      num++;
      para_(body, num + '. ' + (q.level ? '〔' + T(q.level) + '〕' : '') + T(q.question) + (q.marks ? '（' + q.marks + ' 分）' : ''));
      if (q.type === '选择' && q.options && q.options.length) {
        para_(body, q.options.map((o, i) => 'ABCD'[i] + '. ' + T(o)).join('　　　')).setIndentStart(20).setIndentFirstLine(20);
      } else {
        para_(body, q.type === '填充' ? '答：______________________' : '\n\n\n\n');
      }
    });
  });
  dropLeadingBlank_(body);
  paper.saveAndClose();

  const key = DocumentApp.create(base + '（答案卷）');
  body = key.getBody();
  pageSetup_(body);
  heading_(body, T(quiz.title || '评量卷') + '　答案与评分标准', DocumentApp.ParagraphHeading.TITLE, true);
  num = 0;
  groups.forEach((g, gi) => {
    heading_(body, '一二三四五六'[gi] + '、' + g.type + '题', DocumentApp.ParagraphHeading.HEADING2);
    g.items.forEach(q => {
      num++;
      para_(body, num + '. ' + T(q.question), true);
      para_(body, '答案：' + T(q.answer));
      if (q.solution) para_(body, '解：' + T(q.solution));
      if (q.rubric) para_(body, '评分：' + T(q.rubric));
    });
  });
  dropLeadingBlank_(body);
  key.saveAndClose();

  return {
    paper: fileResult_(DriveApp.getFileById(paper.getId()), folder, 'document'),
    answers: fileResult_(DriveApp.getFileById(key.getId()), folder, 'document'),
  };
}

function groupQuestions_(qs) {
  const order = ['选择', '填充', '计算', '证明'];
  const groups = [];
  qs.forEach(q => {
    let g = groups.find(x => x.type === q.type);
    if (!g) groups.push(g = { type: q.type || '作答', items: [] });
    g.items.push(q);
  });
  const rank = t => (order.indexOf(t) < 0 ? 99 : order.indexOf(t));
  groups.sort((a, b) => rank(a.type) - rank(b.type));
  return groups;
}

// ───────────────────────── 5. 教学网页 ─────────────────────────

function webContent_(p) {
  const bp = p.blueprint;
  const prompt = [
    langRule_((bp.input || {}).lang),
    '根据以下教学蓝图，写一个给学生课后自学用的教学网页内容。',
    '要求：',
    '1. 每节一个 section：重点整理（keyPoints，3–6 点，可含简短说明）、例题（2 题，附详解）、互动练习（3 题四选一，附答案编号 0–3 与解析）。',
    '2. 数学式使用 LaTeX，并用 $...$ 包住（例如 $y=a(x-h)^2+k$）。一般文字不要放进 $ 里面。JSON 字串里的反斜线要写成 \\\\。',
    '3. 语气亲切，适合初中／高中学生自学；情境本地化（马来西亚）。',
    '4. 最后附 challenge 挑战题一题（附详解），以及 selfCheck 自我检核 3–5 项（「我能……」）。',
    '只输出 JSON：' + JSON.stringify({
      title: '网页标题', intro: '开场白（2–3 句）', objectives: ['学习目标'],
      sections: [{ period: 1, title: '小节标题', keyPoints: ['重点'], examples: [{ question: '题目', answer: '详解' }], practice: [{ question: '题目', options: ['甲', '乙', '丙', '丁'], answer: 1, explain: '解析' }] }],
      challenge: { question: '挑战题', answer: '详解' }, selfCheck: ['我能……'],
    }),
    '',
    '教学蓝图：' + JSON.stringify(Object.assign({}, bp, { input: undefined })),
  ].join('\n');
  return gemini_([{ text: prompt }]).data;
}

function saveWebpage_(p) {
  const folder = DriveApp.getFolderById(p.folderId);
  const file = folder.createFile(Utilities.newBlob(p.html, 'text/html', (p.name || '教学网页') + '.html'));
  return {
    id: file.getId(),
    pageUrl: ScriptApp.getService().getUrl() + '?page=' + file.getId(),
    fileUrl: file.getUrl(),
  };
}

// ───────────────────────── Gemini ─────────────────────────

const SYSTEM_PROMPT = [
  '你是马来西亚华文独立中学的资深数学教研员，熟悉董总《初中数学课程标准》《高中数学课程标准》、统考（UEC）题型，也熟悉循人中学（吉隆坡）的教学情境。',
  '原则：',
  '- 循人中学一节课 ' + PERIOD_MIN + ' 分钟，所有时间规划以此为准。',
  '- 使用独中数学用语，例如：巴仙（%）、令吉（RM）、毕氏定理、范恩图、联集、交集、余集、泛集、正变、反变、联变、交叉相乘法、一元二次函数、直角坐标系。',
  '- 情境本地化：马来西亚地名、节庆、多元族群人物。',
  '- 数学内容必须正确；每个计算与答案都要验算。',
  '- 只输出合法的 JSON，不要加任何说明文字或 Markdown 符号。',
].join('\n');

function langRule_(lang) {
  return lang === 'zh-Hant'
    ? '【语言】全部内容使用繁体中文书写，但保留马来西亚独中的数学用语（如巴仙、毕氏定理、范恩图，改用繁体字）。'
    : '【语言】全部内容使用简体中文书写（马来西亚华文独中用语）。';
}

function gemini_(parts) {
  const key = prop_('GEMINI_API_KEY', true);
  const custom = (PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL') || '').split(',').map(s => s.trim()).filter(Boolean);
  const models = custom.length ? custom : DEFAULT_MODELS;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: parts }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.6, maxOutputTokens: 32768 },
  });
  let lastErr = '';
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'post', contentType: 'application/json', payload: body,
        headers: { 'x-goog-api-key': key }, muteHttpExceptions: true,
      });
      const code = res.getResponseCode();
      const text = res.getContentText();
      if (code === 200) {
        const j = JSON.parse(text);
        const cand = j.candidates && j.candidates[0];
        const out = cand && cand.content && cand.content.parts
          ? cand.content.parts.filter(x => !x.thought).map(x => x.text || '').join('') : '';
        if (!out) { lastErr = 'AI 没有回传内容（' + (cand && cand.finishReason || '未知原因') + '）'; break; }
        try { return { data: parseJson_(out), model: model }; } catch (e) {
          lastErr = 'AI 回传的格式不完整（' + (cand.finishReason || '') + '），请再试一次';
          if (attempt === 0) continue;
          break;
        }
      }
      if (code === 400 && /API key/i.test(text)) throw new Error('Gemini 金钥无效，请检查指令码属性 GEMINI_API_KEY');
      if (code === 403) throw new Error('Gemini 拒绝存取（403），可能是金钥被停用或帐号不允许使用 AI Studio');
      lastErr = 'Gemini 错误 ' + code + '：' + text.slice(0, 300);
      if (code === 404 || code === 429) break;          // 换下一个模型（不同模型额度分开计算）
      if (code >= 500 && attempt === 0) { Utilities.sleep(3000); continue; }
      break;
    }
  }
  if (/ 429：/.test(lastErr)) throw new Error('Gemini 免费额度暂时用完（每分钟或每日上限），请稍后再试。');
  throw new Error(lastErr || 'Gemini 呼叫失败');
}

function parseJson_(s) {
  s = String(s).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch (e) {
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
    throw e;
  }
}

function fetchLinks_(links) {
  const out = [];
  links.slice(0, 5).forEach(url => {
    if (!/^https?:\/\//i.test(url)) return;
    try {
      const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
      const type = String(r.getHeaders()['Content-Type'] || r.getHeaders()['content-type'] || '');
      if (r.getResponseCode() !== 200 || !/text|html|json/i.test(type)) { out.push('【连结】' + url + '（无法读取内容，仅供参考）'); return; }
      const text = r.getContentText().replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 6000);
      out.push('【连结】' + url + '\n' + text);
    } catch (e) { out.push('【连结】' + url + '（无法读取内容，仅供参考）'); }
  });
  return out.length ? '教学相关连结的内容摘录：\n' + out.join('\n\n') : '';
}

// ───────────────────────── 数学式转换（给 Google 文件／简报） ─────────────────────────

const SUP_ = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ', 'y': 'ʸ' };
const SUB_ = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', 'a': 'ₐ', 'e': 'ₑ', 'o': 'ₒ', 'x': 'ₓ', 'i': 'ᵢ', 'j': 'ⱼ', 'n': 'ₙ', 'k': 'ₖ', 'm': 'ₘ', 'r': 'ᵣ', 't': 'ₜ' };
const SYM_ = {
  times: '×', div: '÷', cdot: '·', pm: '±', mp: '∓', le: '≤', leq: '≤', leqslant: '≤', ge: '≥', geq: '≥', geqslant: '≥',
  ne: '≠', neq: '≠', approx: '≈', equiv: '≡', infty: '∞', pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ',
  delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'μ', sigma: 'σ', Sigma: 'Σ', phi: 'φ', varphi: 'φ', omega: 'ω', xi: 'ξ',
  angle: '∠', triangle: '△', circ: '°', degree: '°', parallel: '//', perp: '⊥', sim: '∽', cong: '≅',
  therefore: '∴', because: '∵', in: '∈', notin: '∉', cup: '∪', cap: '∩', subseteq: '⊆', subset: '⊂',
  emptyset: '∅', varnothing: '∅', Rightarrow: '⇒', implies: '⇒', Leftrightarrow: '⇔', iff: '⇔', rightarrow: '→',
  to: '→', leftarrow: '←', sum: 'Σ', int: '∫', ldots: '…', cdots: '⋯', dots: '…', prime: '′', setminus: '\\',
  quad: ' ', qquad: '  ', left: '', right: '', displaystyle: '', limits: '',
};

function sup_(a) { return a.split('').every(c => SUP_[c]) ? a.split('').map(c => SUP_[c]).join('') : '^(' + a + ')'; }
function sub_(a) { return a.split('').every(c => SUB_[c]) ? a.split('').map(c => SUB_[c]).join('') : '_(' + a + ')'; }
function wrap_(a) { return /^[A-Za-z0-9.]+$/.test(a) ? a : '(' + a + ')'; }

/** 把 LaTeX 或 ^ _ 写法转成 Google 文件可读的 Unicode 文字。 */
function mathText_(s) {
  if (s == null) return '';
  s = String(s);
  if (!/[\\$^_]/.test(s)) return s;
  s = s.replace(/\$\$?/g, '').replace(/\\\(|\\\)|\\\[|\\\]/g, '');
  s = s.replace(/\\(?:text|mathrm|mathbf|textbf|operatorname|mbox)\s*\{([^{}]*)\}/g, '$1');
  for (let i = 0; i < 6; i++) {
    s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (m, a, b) => wrap_(a) + '/' + wrap_(b));
    s = s.replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, (m, n, a) => sup_(n) + '√' + wrap_(a));
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, (m, a) => '√' + wrap_(a));
    s = s.replace(/\\(?:overline|bar|widehat|hat|overrightarrow|vec)\s*\{([^{}]*)\}/g, '$1');
  }
  s = s.replace(/\\[,;!:]/g, ' ').replace(/\\%/g, '%').replace(/\\\{/g, '{').replace(/\\\}/g, '}');
  s = s.replace(/\\angle(?![A-Za-z])\s*/g, '∠').replace(/\\triangle(?![A-Za-z])\s*/g, '△');
  s = s.replace(/\\([A-Za-z]+)/g, (m, name) => (Object.prototype.hasOwnProperty.call(SYM_, name) ? SYM_[name] : name));
  s = s.replace(/\^\s*\{\s*°\s*\}|\^\s*°/g, '°');
  s = s.replace(/\^\{([^{}]*)\}/g, (m, a) => sup_(a)).replace(/\^([A-Za-z0-9])/g, (m, a) => sup_(a));
  s = s.replace(/_\{([^{}]*)\}/g, (m, a) => sub_(a)).replace(/_([A-Za-z0-9])/g, (m, a) => sub_(a));
  s = s.replace(/[{}]/g, '').replace(/[ \t]{2,}/g, ' ');
  return s;
}
const T = mathText_;

// ───────────────────────── 文件排版小工具 ─────────────────────────

function pageSetup_(body) {
  body.setMarginTop(50).setMarginBottom(50).setMarginLeft(56).setMarginRight(56);
  const st = {};
  st[DocumentApp.Attribute.FOREGROUND_COLOR] = '#000000';
  st[DocumentApp.Attribute.FONT_SIZE] = 11;
  body.setAttributes(st);
}

/** 新文件开头会有一个空白段落，排版完成后删掉。 */
function dropLeadingBlank_(body) {
  if (body.getNumChildren() < 2) return;
  const first = body.getChild(0);
  if (first.getType() === DocumentApp.ElementType.PARAGRAPH && first.asParagraph().getText() === '') {
    first.removeFromParent();
  }
}

function heading_(body, text, level, center) {
  const p = body.appendParagraph(text).setHeading(level);
  p.editAsText().setForegroundColor('#000000').setBold(true);
  if (center) p.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  return p;
}

function para_(body, text, center) {
  const p = body.appendParagraph(text || '');
  p.editAsText().setForegroundColor('#000000');
  if (center === true) p.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  return p;
}

function styleTable_(t, widths, headerRow) {
  t.setBorderColor('#000000');
  widths.forEach((w, i) => { try { t.setColumnWidth(i, w); } catch (e) { /* 忽略 */ } });
  for (let r = 0; r < t.getNumRows(); r++) {
    const row = t.getRow(r);
    for (let c = 0; c < row.getNumCells(); c++) {
      const cell = row.getCell(c);
      cell.setPaddingTop(4).setPaddingBottom(4).setPaddingLeft(5).setPaddingRight(5);
      cell.editAsText().setForegroundColor('#000000').setFontSize(10);
    }
  }
  if (headerRow) for (let c = 0; c < t.getRow(0).getNumCells(); c++) shade_(t.getCell(0, c), '#E3E3E3', true);
}

function shade_(cell, color, bold) {
  cell.setBackgroundColor(color);
  if (bold) cell.editAsText().setBold(true);
}

function lines_(arr) { return (arr || []).map(T).join('\n'); }
function numbered_(arr) { return (arr || []).map((s, i) => (i + 1) + '. ' + T(s)).join('\n'); }

// ───────────────────────── 云端硬碟 ─────────────────────────

function makeOutputFolder_(topic) {
  const root = DriveApp.getFolderById(prop_('OUTPUT_FOLDER_ID', true));
  const stamp = Utilities.formatDate(new Date(), 'Asia/Kuala_Lumpur', 'yyyyMMdd-HHmm');
  const folder = root.createFolder(stamp + ' ' + String(topic || '教材').slice(0, 40));
  let shared = true;
  try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { shared = false; }
  return { id: folder.getId(), url: folder.getUrl(), shared: shared };
}

function fileResult_(file, folder, kind) {
  file.moveTo(folder);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* 依资料夹设定 */ }
  const id = file.getId();
  const base = kind === 'presentation' ? 'https://docs.google.com/presentation/d/' : 'https://docs.google.com/document/d/';
  return {
    id: id, name: file.getName(), url: file.getUrl(),
    copyUrl: base + id + '/copy',
    pdfUrl: base + id + '/export?format=pdf',
    officeUrl: base + id + '/export?format=' + (kind === 'presentation' ? 'pptx' : 'docx'),
  };
}

function fileTitle_(bp, kind) {
  return String((bp && (bp.unitTitle || (bp.input && bp.input.topic))) || '教材').slice(0, 60) + '｜' + kind;
}

function isInside_(file, rootId) {
  const seen = {};
  const queue = [];
  const ps = file.getParents();
  while (ps.hasNext()) queue.push(ps.next());
  while (queue.length) {
    const f = queue.shift();
    const id = f.getId();
    if (id === rootId) return true;
    if (seen[id]) continue;
    seen[id] = true;
    const up = f.getParents();
    while (up.hasNext()) queue.push(up.next());
  }
  return false;
}

// ───────────────────────── 共用 ─────────────────────────

function prop_(name, required) {
  const v = PropertiesService.getScriptProperties().getProperty(name);
  if (required && !v) throw new Error('尚未设定指令码属性 ' + name);
  return v || '';
}

function clampInt_(v, lo, hi) {
  const n = Math.round(Number(v) || lo);
  return Math.min(hi, Math.max(lo, n));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function friendlyError_(err) {
  const s = String(err && err.message || err);
  if (/Timeout|timed out/i.test(s)) return 'AI 回应超时，请再按一次重试（可减少节数或上传档案大小）';
  if (/Exceeded maximum execution time/i.test(s)) return '执行超过 6 分钟上限，请减少节数后再试';
  if (/Service invoked too many times/i.test(s)) return 'Google 服务今日使用次数已达上限，请明天再试';
  return s;
}
