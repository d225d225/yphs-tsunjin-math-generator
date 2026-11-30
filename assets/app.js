/* 循中AI强化数学教材产生器 — 前端主程序 */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const PERIOD = 35;
  const MAX_BYTES = 15 * 1024 * 1024;
  const API = (window.APP_CONFIG && window.APP_CONFIG.API_URL || '').trim();
  const MOCK = !API || /[?&]mock=1/.test(location.search);

  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* 忽略 */ } },
    lget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    lset(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ } },
  };
  const state = { password: store.get('tj-pw') || '', lang: store.lget('tj-lang') || 'zh-Hans', files: [], run: null, quick: null };

  // ───────── 后端呼叫 ─────────
  async function api(action, payload) {
    if (MOCK) return window.MOCK_API(action, payload);
    let res;
    try {
      res = await fetch(API, { method: 'POST', body: JSON.stringify({ password: state.password, action, payload }) });
    } catch (e) {
      throw new Error('无法连线到后端，请检查网路或稍后再试');
    }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error('后端回应格式错误（HTTP ' + res.status + '）'); }
    if (!j.ok) {
      if (/通关密码/.test(j.error)) { state.password = ''; store.set('tj-pw', ''); showLogin(true); }
      throw new Error(j.error || '未知错误');
    }
    return j.result;
  }

  // ───────── 登入 ─────────
  function showLogin(show) {
    $('#login').hidden = !show;
    $$('.tabpane').forEach(p => { if (show) p.hidden = true; });
    $('.tabs').hidden = show;
    if (!show) switchTab(store.get('tj-tab') || 'gen');
  }
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    state.password = $('#pw').value.trim();
    $('#loginMsg').textContent = '';
    const btn = e.submitter || $('#loginForm button');
    btn.disabled = true;
    try {
      await api('ping', {});
      store.set('tj-pw', state.password);
      showLogin(false);
    } catch (err) {
      $('#loginMsg').textContent = err.message;
    } finally { btn.disabled = false; }
  });

  // ───────── 分页 ─────────
  function switchTab(name) {
    $$('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === name));
    $$('.tabpane').forEach(p => { p.hidden = p.id !== 'tab-' + name; });
    store.set('tj-tab', name);
  }
  $$('.tab').forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab)));

  // ───────── 课程标准选单 ─────────
  const C = window.CURRICULUM || [];
  const fillSelect = (sel, items, placeholder) => {
    sel.innerHTML = '';
    if (placeholder) sel.add(new Option(placeholder, ''));
    items.forEach((it, i) => sel.add(new Option(it, String(i))));
  };
  fillSelect($('#selCourse'), C.map(c => c.course), '请选择课程');
  fillSelect($('#selTerm'), [], '—');
  fillSelect($('#selChapter'), [], '—');
  $('#selCourse').addEventListener('change', () => {
    const c = C[$('#selCourse').value];
    fillSelect($('#selTerm'), c ? c.terms.map(t => t.term) : [], c ? '请选择年段' : '—');
    fillSelect($('#selChapter'), [], '—');
    $('#chapterInfo').textContent = c && c.note ? c.note : '';
    convertLater();
  });
  $('#selTerm').addEventListener('change', () => {
    const c = C[$('#selCourse').value];
    const t = c && c.terms[$('#selTerm').value];
    fillSelect($('#selChapter'), t ? t.chapters.map(ch => '第 ' + ch[0]) : [], t ? '请选择章节' : '—');
    convertLater();
  });
  $('#selChapter').addEventListener('change', () => {
    const ch = currentChapter();
    $('#chapterInfo').textContent = ch ? '内容标准：' + ch.detail : '';
    if (ch) $('#topic').value = ch.name.replace(/^[0-9]+\s*/, '');
    if (ch && !$('#qqTopic').value) $('#qqTopic').value = $('#topic').value;
    if (ch && !$('#qqGrade').value) $('#qqGrade').value = ch.term;
    convertLater();
  });
  function currentChapter() {
    const c = C[$('#selCourse').value];
    const t = c && c.terms[$('#selTerm').value];
    const ch = t && t.chapters[$('#selChapter').value];
    return ch ? { course: c.course, term: t.term, name: ch[0], detail: ch[1] } : null;
  }

  $('#source').innerHTML = (window.SOURCES || []).map(s => `<option>${s}</option>`).join('');
  $('#source').addEventListener('change', () => { $('#sourceOther').hidden = $('#source').value !== '其他'; });

  const updateMinutes = () => {
    const n = Math.max(1, Math.min(12, parseInt($('#periods').value, 10) || 1));
    $('#minutes').textContent = '共 ' + n * PERIOD + ' 分钟';
    convertLater();
  };
  $('#periods').addEventListener('input', updateMinutes);
  updateMinutes();

  // ───────── 上传档案 ─────────
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
  $('#files').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });

  function addFiles(list) {
    Array.from(list || []).forEach(f => {
      if (!state.files.some(x => x.name === f.name && x.size === f.size)) state.files.push(f);
    });
    renderFiles();
  }
  function renderFiles() {
    const ul = $('#fileList');
    ul.innerHTML = '';
    state.files.forEach((f, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${escapeHtml(f.name)}（${(f.size / 1024 / 1024).toFixed(2)} MB）</span>`;
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = '移除';
      b.onclick = () => { state.files.splice(i, 1); renderFiles(); };
      li.appendChild(b);
      ul.appendChild(li);
    });
    const total = state.files.reduce((s, f) => s + f.size, 0);
    if (total > MAX_BYTES) $('#formMsg').textContent = '上传档案合计超过 15MB，请移除部分档案';
    else if (/15MB/.test($('#formMsg').textContent)) $('#formMsg').textContent = '';
    convertLater();
  }

  const readAs = (file, how) => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(new Error('无法读取档案：' + file.name));
    r[how](file);
  });

  /** PDF／图片转成 base64 交给 Gemini；Word／PPT／文字档在浏览器取出文字。 */
  async function prepareFiles() {
    const files = [], texts = [];
    for (const f of state.files) {
      const ext = f.name.split('.').pop().toLowerCase();
      if (ext === 'pdf' || /^(png|jpe?g|webp)$/.test(ext)) {
        const url = await readAs(f, 'readAsDataURL');
        const mime = ext === 'pdf' ? 'application/pdf' : (f.type || 'image/' + (ext === 'jpg' ? 'jpeg' : ext));
        files.push({ name: f.name, mimeType: mime, data: String(url).split(',')[1] });
      } else if (ext === 'docx' || ext === 'pptx') {
        texts.push({ name: f.name, text: await officeText(f, ext) });
      } else {
        texts.push({ name: f.name, text: await readAs(f, 'readAsText') });
      }
    }
    return { files, texts };
  }

  async function officeText(file, ext) {
    if (!window.JSZip) throw new Error('无法读取 Word／PPT 档（JSZip 未载入）');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const decode = xml => xml.replace(/<\/(w:p|a:p)>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    if (ext === 'docx') {
      const f = zip.file('word/document.xml');
      return f ? decode(await f.async('string')).replace(/\n{3,}/g, '\n\n').trim() : '';
    }
    const names = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));
    const out = [];
    for (const n of names) out.push('【第 ' + n.match(/\d+/)[0] + ' 张】\n' + decode(await zip.file(n).async('string')).trim());
    return out.join('\n\n');
  }

  // ───────── 产出卡片 ─────────
  const card = id => ({
    el: $('#out-' + id),
    status(cls, text) { const s = this.el.querySelector('.status'); s.className = 'status ' + cls; s.textContent = text; convertLater(); },
    body(html) { this.el.querySelector('.out-body').innerHTML = html; convertLater(); },
  });
  const linkBtn = (href, text, primary) => `<a class="btn small${primary ? ' primary' : ''}" href="${href}" target="_blank" rel="noopener">${text}</a>`;
  const fileLinks = (f, office) => `<div class="links">${linkBtn(f.url, '开启', true)}${linkBtn(f.copyUrl, '建立副本（可修改）')}${linkBtn(f.officeUrl, '下载 ' + office)}${linkBtn(f.pdfUrl, '下载 PDF')}</div>`;

  async function step(id, label, fn) {
    const c = card(id);
    c.status('run', label);
    c.body('');
    try {
      await fn(c);
    } catch (err) {
      c.status('err', '失败');
      c.body(`<p class="err-text">${escapeHtml(err.message)}</p><button class="btn small" type="button">重试</button>`);
      c.el.querySelector('.out-body button').onclick = () => step(id, label, fn);
      throw err;
    }
  }

  // ───────── 主流程 ─────────
  $('#genForm').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#formMsg');
    msg.textContent = '';
    const topic = $('#topic').value.trim();
    const objectives = $('#objectives').value.trim();
    const periods = parseInt($('#periods').value, 10);
    if (!topic) { msg.textContent = '请填写教学主题'; $('#topic').focus(); return; }
    if (!objectives) { msg.textContent = '请填写教学目标'; $('#objectives').focus(); return; }
    if (!(periods >= 1 && periods <= 12)) { msg.textContent = '节数请填 1 到 12'; $('#periods').focus(); return; }
    if (state.files.reduce((s, f) => s + f.size, 0) > MAX_BYTES) { msg.textContent = '上传档案合计超过 15MB，请移除部分档案'; return; }
    const qTypes = checked('#qTypes'), qLevels = checked('#qLevels');
    if (!qTypes.length || !qLevels.length) { msg.textContent = '评量卷请至少选择一种题型与一个难度层次'; return; }

    const btn = $('#goBtn');
    btn.disabled = true;
    $('#results').hidden = false;
    ['blueprint', 'plan', 'slides', 'web', 'quiz'].forEach(id => { card(id).status('wait', '等待中'); card(id).body(''); });
    $('#folderLine').textContent = '';
    $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });

    const ch = currentChapter();
    const source = $('#source').value === '其他' ? ($('#sourceOther').value.trim() || '其他') : $('#source').value;
    const run = state.run = {};
    try {
      await step('blueprint', 'AI 规划 ' + periods + ' 节课…', async c => {
        const prepared = await prepareFiles();
        const r = await api('blueprint', {
          topic, objectives, periods, source, lang: state.lang,
          grade: ch ? ch.course + ' ' + ch.term : '',
          chapterRef: ch ? ch.course + ' ' + ch.term + ' 第 ' + ch.name + '：' + ch.detail : '',
          teacher: $('#teacher').value.trim(),
          links: $('#links').value.split('\n').map(s => s.trim()).filter(Boolean),
          files: prepared.files, texts: prepared.texts,
        });
        Object.assign(run, r);
        renderBlueprint(c, r);
      });
    } catch (err) {
      btn.disabled = false;
      return;
    }

    const bp = run.blueprint;
    const quizConfig = { count: parseInt($('#qCount').value, 10) || 15, types: qTypes, levels: qLevels, lang: state.lang };
    await Promise.allSettled([
      step('plan', '建立 Google 文件…', async c => {
        const f = await api('buildLessonPlan', { blueprint: bp, folderId: run.folderId });
        c.status('ok', '完成');
        c.body(fileLinks(f, 'Word'));
      }),
      step('slides', 'AI 制作投影片…', async c => {
        const nos = bp.periods.map(p => p.no);
        const all = [];
        for (let i = 0; i < nos.length; i += 2) {
          const part = nos.slice(i, i + 2);
          c.status('run', 'AI 制作第 ' + part.join('、') + ' 节投影片…');
          const r = await api('slidesContent', { blueprint: bp, periodNos: part });
          (r.slides || []).forEach(s => all.push(s));
        }
        c.status('run', '建立 Google 简报（' + all.length + ' 张）…');
        const f = await api('buildSlides', { blueprint: bp, folderId: run.folderId, slides: all });
        c.status('ok', '完成');
        c.body(`<p>共 ${all.length + 1} 张投影片，讲稿在每张投影片下方的「演讲者备忘稿」。</p>` + fileLinks(f, 'PowerPoint'));
      }),
      step('web', 'AI 撰写教学网页…', async c => {
        const content = await api('webContent', { blueprint: bp });
        const html = window.buildStudentPage(content, { lang: state.lang, topic: bp.unitTitle, terms: bp.terms });
        c.status('run', '储存到云端…');
        const saved = await api('saveWebpage', { folderId: run.folderId, html, name: (bp.unitTitle || '教学网页') + '｜教学网页' });
        c.status('ok', '完成');
        c.body(`<div class="links">${linkBtn(saved.pageUrl, '开启学生网页', true)}<button class="btn small" type="button" data-dl>下载 HTML 档</button>${linkBtn(saved.fileUrl, '云端档案')}</div>
          <p class="hint">「开启学生网页」的连结可以直接发给学生；下载的 HTML 档也可以放到 GitHub Pages 或学校网站。</p>
          <iframe class="preview" title="教学网页预览" sandbox="allow-scripts"></iframe>`);
        c.el.querySelector('iframe').srcdoc = html;
        c.el.querySelector('[data-dl]').onclick = () => download(html, (bp.unitTitle || '教学网页') + '.html', 'text/html');
      }),
      step('quiz', 'AI 出题中…', async c => {
        const quiz = await api('quizContent', { blueprint: bp, config: quizConfig });
        c.status('run', '建立评量卷与答案卷…');
        const r = await api('buildQuiz', { blueprint: bp, folderId: run.folderId, quiz });
        c.status('ok', '完成');
        const count = (quiz.questions || []).length;
        const total = (quiz.questions || []).reduce((s, q) => s + (Number(q.marks) || 0), 0);
        c.body(`<p>共 ${count} 题${total ? '，满分 ' + total + ' 分' : ''}。</p>
          <p><strong>评量卷</strong></p>${fileLinks(r.paper, 'Word')}
          <p><strong>答案卷</strong></p>${fileLinks(r.answers, 'Word')}`);
      }),
    ]);
    btn.disabled = false;
  });

  function renderBlueprint(c, r) {
    const bp = r.blueprint;
    const notes = [];
    if (r.retried) notes.push('AI 第一次的时间分配不符合 35 分钟，已请 AI 重新调整。');
    if (r.autoFixed) notes.push('已自动微调活动时间，使每节刚好 35 分钟。');
    if (r.remainingProblems && r.remainingProblems.length) notes.push('请留意：' + r.remainingProblems.join('；'));
    const html = bp.periods.map(pd => {
      const sum = pd.activities.reduce((s, a) => s + a.minutes, 0);
      return `<p class="period-title">第 ${pd.no} 节　${escapeHtml(pd.title)}</p>
        <table class="ptable"><thead><tr><th>阶段</th><th>活动</th><th>时间</th></tr></thead><tbody>
        ${pd.activities.map(a => `<tr><td>${escapeHtml(a.phase)}</td><td>${escapeHtml(a.title)}</td><td class="min">${a.minutes} 分钟</td></tr>`).join('')}
        <tr><td colspan="2"><strong>合计</strong></td><td class="min sum-ok">${sum} 分钟 ${sum === PERIOD ? '✔' : '✘'}</td></tr></tbody></table>`;
    }).join('');
    c.status('ok', '完成');
    c.body(`<p><strong>${escapeHtml(bp.unitTitle || '')}</strong>　${bp.periods.length} 节，共 ${bp.periods.length * PERIOD} 分钟</p>
      ${notes.map(n => `<p class="hint">${escapeHtml(n)}</p>`).join('')}${html}`);
    $('#folderLine').innerHTML = `所有产出都放在同一个云端资料夹：<a href="${r.folderUrl}" target="_blank" rel="noopener">开启资料夹</a>` +
      (r.shared === false ? '<br>⚠ 学校帐号不允许「知道连结的任何人可检视」，外校老师可能无法开启，请改用可以对外分享的帐号。' : '');
    convertLater();
  }

  // ───────── 随时出题 ─────────
  $('#quickForm').addEventListener('submit', e => { e.preventDefault(); quickQuiz(false); });
  $('#qqMore').addEventListener('click', () => quickQuiz(true));
  $('#qqShow').addEventListener('change', e => $('#qqOut').classList.toggle('show-ans', e.target.checked));
  $('#qqSave').addEventListener('click', async () => {
    const q = state.quick;
    if (!q) return;
    const b = $('#qqSave');
    b.disabled = true;
    $('#qqMsg').textContent = '';
    $('#qqLinks').textContent = '建立 Google 文件中…';
    try {
      const r = await api('buildQuiz', { quiz: { title: q.title, questions: q.all }, suffix: '随堂练习' });
      $('#qqLinks').innerHTML = `<strong>题目卷</strong>${fileLinks(r.paper, 'Word')}<br><strong>答案卷</strong>${fileLinks(r.answers, 'Word')}`;
      convertLater();
    } catch (err) {
      $('#qqLinks').textContent = '';
      $('#qqMsg').textContent = err.message;
    } finally { b.disabled = false; }
  });

  async function quickQuiz(more) {
    const topic = $('#qqTopic').value.trim();
    const types = checked('#qqTypes'), levels = checked('#qqLevels');
    $('#qqMsg').textContent = '';
    if (!topic) { $('#qqMsg').textContent = '请填写题目主题'; return; }
    if (!types.length || !levels.length) { $('#qqMsg').textContent = '请至少选择一种题型与一个难度层次'; return; }
    if (!more) state.quick = { topic, all: [] };
    const prev = state.quick ? state.quick.all : [];
    const btns = [$('#qqGo'), $('#qqMore'), $('#qqSave')];
    btns.forEach(b => { b.disabled = true; });
    $('#qqGo').textContent = 'AI 出题中…';
    try {
      const grade = $('#qqGrade').value.trim();
      const r = await api('quizContent', {
        config: {
          topic: topic + (grade ? '（' + grade + '）' : ''), count: parseInt($('#qqCount').value, 10) || 8,
          types, levels, note: $('#qqNote').value.trim(), lang: state.lang, avoid: prev.map(q => q.question),
        },
      });
      state.quick.title = r.title || topic;
      state.quick.all = prev.concat(r.questions || []);
      renderQuick();
      $('#qqMore').hidden = false;
      $('#qqSave').hidden = false;
      $('#qqLinks').textContent = '';
    } catch (err) {
      $('#qqMsg').textContent = err.message;
    } finally {
      btns.forEach(b => { b.disabled = false; });
      $('#qqGo').textContent = '出题';
      convertLater();
    }
  }

  function renderQuick() {
    const q = state.quick;
    $('#qqOut').hidden = false;
    $('#qqList').innerHTML = q.all.map(x => `<li><span class="tag">${escapeHtml(x.type)}</span><span class="tag">${escapeHtml(x.level)}</span>${x.marks ? '（' + x.marks + ' 分）' : ''}
      <div>${escapeHtml(x.question).replace(/\n/g, '<br>')}</div>
      ${(x.options || []).length ? `<div class="opts">${x.options.map((o, i) => `<span>${'ABCD'[i]}. ${escapeHtml(o)}</span>`).join('')}</div>` : ''}
      <div class="ans"><strong>答案：</strong>${escapeHtml(x.answer)}${x.solution ? '<br><strong>解：</strong>' + escapeHtml(x.solution).replace(/\n/g, '<br>') : ''}</div></li>`).join('');
    convertLater();
  }

  // ───────── 简体／繁體 ─────────
  let toTrad = null;
  const original = new WeakMap();
  let observer = null;

  async function loadConverter() {
    if (toTrad) return toTrad;
    await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/umd/cn2t.js';
      s.onload = ok;
      s.onerror = () => no(new Error('繁体转换工具载入失败'));
      document.head.appendChild(s);
    });
    toTrad = window.OpenCC.Converter({ from: 'cn', to: 'tw' });
    return toTrad;
  }

  function walk(root, fn) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentElement && n.parentElement.closest('script,style,textarea,iframe,.katex') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let n;
    while ((n = tw.nextNode())) fn(n);
  }

  function applyLang(root) {
    root = root || document.body;
    if (observer) observer.disconnect();
    walk(root, n => {
      if (!n.nodeValue.trim()) return;
      if (state.lang === 'zh-Hant') {
        const conv = toTrad(n.nodeValue);
        if (conv !== n.nodeValue) { if (!original.has(n)) original.set(n, n.nodeValue); n.nodeValue = conv; }
      } else if (original.has(n)) {
        n.nodeValue = original.get(n);
        original.delete(n);
      }
    });
    root.querySelectorAll('[placeholder]').forEach(el => {
      if (state.lang === 'zh-Hant') {
        if (!el.dataset.ph) el.dataset.ph = el.placeholder;
        el.placeholder = toTrad(el.dataset.ph);
      } else if (el.dataset.ph) el.placeholder = el.dataset.ph;
    });
    if (state.lang === 'zh-Hant') {
      document.title = toTrad('循中AI强化数学教材产生器');
      observer = observer || new MutationObserver(() => convertLater());
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    } else {
      document.title = '循中AI强化数学教材产生器';
    }
    document.documentElement.lang = state.lang;
  }

  let pending = 0;
  function convertLater() {
    if (state.lang !== 'zh-Hant' || !toTrad) return;
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => applyLang(document.body));
  }

  async function setLang(lang) {
    state.lang = lang;
    store.lset('tj-lang', lang);
    $$('.seg').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
    if (lang === 'zh-Hant') {
      try { await loadConverter(); } catch (err) { alert(err.message); state.lang = 'zh-Hans'; setLang('zh-Hans'); return; }
    }
    applyLang(document.body);
  }
  $$('.seg').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));

  // ───────── 小工具 ─────────
  function checked(sel) { return $$(sel + ' input:checked').map(i => i.value); }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function download(text, name, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    a.download = name.replace(/[\\/:*?"<>|]/g, '_');
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ───────── 启动 ─────────
  $('#demoBanner').hidden = !MOCK;
  if (MOCK) state.password = 'demo';
  showLogin(!MOCK && !state.password);
  if (state.lang === 'zh-Hant') setLang('zh-Hant');
})();
