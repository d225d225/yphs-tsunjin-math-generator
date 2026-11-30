/* 把 AI 产生的 webContent 组成一个可独立开启的学生自学网页（单一 HTML 档）。 */
(function () {
  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // 保留换行；$...$ 交给 KaTeX auto-render
  const txt = s => esc(s).replace(/\n/g, '<br>');
  const letter = i => 'ABCD'[i] || '';
  const ansIndex = a => {
    if (typeof a === 'number') return a;
    const s = String(a || '').trim().toUpperCase();
    if (/^[A-D]$/.test(s)) return 'ABCD'.indexOf(s);
    const n = parseInt(s, 10);
    return isNaN(n) ? 0 : n;
  };

  window.buildStudentPage = function (c, meta) {
    meta = meta || {};
    const lang = meta.lang === 'zh-Hant' ? 'zh-Hant' : 'zh-Hans';
    const t = lang === 'zh-Hant'
      ? { goals: '學習目標', key: '重點整理', ex: '例題', sol: '看詳解', prac: '互動練習', right: '答對了！', wrong: '再想想，正確答案是 ', terms: '數學名詞（華／英／馬來）', ch: '挑戰題', self: '自我檢核', foot: '本網頁由循中AI強化數學教材產生器產生，內容經老師審閱後使用。', period: '第 {n} 節', zh: '華文', en: '英文', ms: '馬來文' }
      : { goals: '学习目标', key: '重点整理', ex: '例题', sol: '看详解', prac: '互动练习', right: '答对了！', wrong: '再想想，正确答案是 ', terms: '数学名词（华／英／马来）', ch: '挑战题', self: '自我检核', foot: '本网页由循中AI强化数学教材产生器产生，内容经老师审阅后使用。', period: '第 {n} 节', zh: '华文', en: '英文', ms: '马来文' };
    const sections = (c.sections || []).map((s, si) => `
<section class="sec" id="s${si + 1}">
  <h2><span class="pill">${t.period.replace('{n}', esc(s.period || si + 1))}</span>${txt(s.title)}</h2>
  ${(s.keyPoints || []).length ? `<h3>${t.key}</h3><ul class="keys">${s.keyPoints.map(k => `<li>${txt(k)}</li>`).join('')}</ul>` : ''}
  ${(s.examples || []).map((e, i) => `
  <div class="ex"><p><strong>${t.ex} ${i + 1}</strong>　${txt(e.question)}</p>
    <details><summary>${t.sol}</summary><div class="sol">${txt(e.answer)}</div></details></div>`).join('')}
  ${(s.practice || []).length ? `<h3>${t.prac}</h3>` : ''}
  ${(s.practice || []).map((q, i) => `
  <div class="q" data-ans="${ansIndex(q.answer)}">
    <p><strong>${i + 1}.</strong> ${txt(q.question)}</p>
    <div class="opts">${(q.options || []).map((o, k) => `<button type="button" data-k="${k}">${letter(k)}. ${txt(o)}</button>`).join('')}</div>
    <p class="fb" aria-live="polite"></p>
    <div class="exp" hidden>${txt(q.explain)}</div>
  </div>`).join('')}
</section>`).join('');

    const terms = (meta.terms || []).length ? `
<section class="sec"><h2>${t.terms}</h2>
<table><thead><tr><th>${t.zh}</th><th>English</th><th>Bahasa Melayu</th></tr></thead><tbody>
${meta.terms.map(x => `<tr><td>${esc(x.zh)}</td><td>${esc(x.en)}</td><td>${esc(x.ms)}</td></tr>`).join('')}
</tbody></table></section>` : '';

    const challenge = c.challenge && c.challenge.question ? `
<section class="sec"><h2>${t.ch}</h2><p>${txt(c.challenge.question)}</p>
<details><summary>${t.sol}</summary><div class="sol">${txt(c.challenge.answer)}</div></details></section>` : '';

    const selfCheck = (c.selfCheck || []).length ? `
<section class="sec"><h2>${t.self}</h2><ul class="self">
${c.selfCheck.map((s, i) => `<li><label><input type="checkbox" data-i="${i}"> ${txt(s)}</label></li>`).join('')}
</ul></section>` : '';

    const nav = (c.sections || []).map((s, i) => `<a href="#s${i + 1}">${t.period.replace('{n}', esc(s.period || i + 1))}</a>`).join('');

    return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.title || meta.topic || '教学网页')}</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.css">
<style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font:17px/1.75 "Noto Sans SC","Noto Sans TC","PingFang SC","PingFang TC","Microsoft YaHei",sans-serif}
a{color:#000}.wrap{max-width:820px;margin:0 auto;padding:0 16px}
header{border-bottom:4px solid #B91C1C;padding:22px 0 14px}header h1{margin:0;font-size:1.6rem;line-height:1.3}
header p{margin:8px 0 0}nav{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}nav a{border:1px solid #000;border-radius:999px;padding:2px 12px;text-decoration:none;font-size:.92rem}
.goals{background:#FDF2F2;border-radius:10px;padding:12px 16px;margin:18px 0}.goals h2{font-size:1.05rem;margin:0 0 4px}
.sec{border-top:1px solid #D6D3D1;padding:18px 0}.sec h2{font-size:1.3rem;margin:0 0 10px}.sec h3{font-size:1.05rem;margin:16px 0 6px}
.pill{display:inline-block;font-size:.85rem;border:1px solid #B91C1C;background:#FDF2F2;border-radius:6px;padding:0 8px;margin-right:8px;vertical-align:3px}
.keys li{margin-bottom:6px}.ex{border:1px solid #D6D3D1;border-radius:10px;padding:10px 14px;margin:10px 0}
details summary{cursor:pointer;font-weight:700;text-decoration:underline}.sol{margin-top:8px;padding:10px 12px;background:#FAFAF8;border-left:3px solid #B91C1C}
.q{border:1px solid #D6D3D1;border-radius:10px;padding:10px 14px;margin:10px 0}.opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.opts button{font:inherit;color:#000;text-align:left;background:#fff;border:1px solid #000;border-radius:8px;padding:8px 10px;cursor:pointer}
.opts button.right{background:#E8F5E9;font-weight:700}.opts button.wrong{background:#FDECEA}.fb{font-weight:700;min-height:1em;margin:8px 0 0}
.exp{margin-top:6px;padding:8px 12px;background:#FAFAF8}table{border-collapse:collapse;width:100%}th,td{border:1px solid #D6D3D1;padding:6px 10px;text-align:left}th{background:#FAFAF8}
.self{list-style:none;padding:0}.self li{margin:6px 0}.self input{width:18px;height:18px;accent-color:#B91C1C;vertical-align:-3px}
footer{border-top:1px solid #D6D3D1;margin-top:20px;padding:16px 0 40px;font-size:.88rem}
@media (max-width:600px){.opts{grid-template-columns:1fr}header h1{font-size:1.35rem}}
</style>
</head>
<body>
<header><div class="wrap">
<h1>${txt(c.title || meta.topic)}</h1>
${c.intro ? `<p>${txt(c.intro)}</p>` : ''}
<nav>${nav}</nav>
</div></header>
<main class="wrap">
${(c.objectives || []).length ? `<div class="goals"><h2>${t.goals}</h2><ul>${c.objectives.map(o => `<li>${txt(o)}</li>`).join('')}</ul></div>` : ''}
${sections}
${terms}
${challenge}
${selfCheck}
</main>
<footer class="wrap">${t.foot}</footer>
<script src="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/contrib/auto-render.min.js"></script>
<script>
(function(){
  function math(){ if (window.renderMathInElement) renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false}); }
  if (document.readyState === 'complete') math(); else window.addEventListener('load', math);
  document.querySelectorAll('.q').forEach(function(q){
    var ans = +q.getAttribute('data-ans');
    q.querySelectorAll('.opts button').forEach(function(b){
      b.addEventListener('click', function(){
        var k = +b.getAttribute('data-k');
        q.querySelectorAll('.opts button').forEach(function(x){ x.classList.remove('right','wrong'); });
        b.classList.add(k === ans ? 'right' : 'wrong');
        if (k !== ans) { var r = q.querySelector('[data-k="'+ans+'"]'); if (r) r.classList.add('right'); }
        q.querySelector('.fb').textContent = k === ans ? ${JSON.stringify(t.right)} : ${JSON.stringify(t.wrong)} + 'ABCD'.charAt(ans);
        q.querySelector('.exp').hidden = false;
      });
    });
  });
  var key = 'self-' + location.pathname + document.title;
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) {}
  document.querySelectorAll('.self input').forEach(function(c){
    var i = c.getAttribute('data-i'); c.checked = !!saved[i];
    c.addEventListener('change', function(){ saved[i] = c.checked; try { localStorage.setItem(key, JSON.stringify(saved)); } catch (e) {} });
  });
})();
</script>
</body>
</html>`;
  };
})();
