/* 示范模式：没有设定后端网址（或网址加上 ?mock=1）时，用这些示范资料走完整个流程。 */
(function () {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const periodTemplates = [
    {
      title: '从生活中的抛物线认识二次函数', situationMethod: '连结学生的生活',
      goals: ['认识一元二次函数 y=ax²+bx+c 的形式', '能描点画出 y=x² 与 y=−x² 的图像'],
      activities: [
        { phase: '准备活动', minutes: 5, title: '吉隆坡喷水池的水柱', teacher: '播放 KLCC 公园喷水池照片，提问水柱的形状', students: '观察并描述水柱的路径', resources: '投影片、照片', assessment: '口头回答' },
        { phase: '发展活动', minutes: 12, title: '描点画图', teacher: '引导学生列表计算 y=x² 的值并描点', students: '分组完成表格并在方格纸上描点', resources: '方格纸、学习单', assessment: '学习单' },
        { phase: '发展活动', minutes: 10, title: 'GeoGebra 探索 a 的影响', teacher: '示范拖动滑杆改变 a 值', students: '记录 a>0 与 a<0 时开口方向的变化', resources: 'GeoGebra', assessment: '观察记录' },
        { phase: '综合活动', minutes: 8, title: '随堂练习与归纳', teacher: '用 Kahoot! 出 4 题检核', students: '作答并说出开口方向的判断方法', resources: 'Kahoot!', assessment: '即时答题正确率' },
      ],
      keyPoints: ['一元二次函数的一般式为 y=ax²+bx+c（a≠0）', 'a>0 开口向上，a<0 开口向下', '|a| 越大，抛物线开口越窄'],
      examples: [{ question: '判断 y=−2x²+3 的开口方向，并求 x=1 时的 y 值。', solution: '因为 a=−2<0，所以开口向下。x=1 时，y=−2(1)²+3=1。' }],
      boardPlan: '左：y=ax²+bx+c 定义；中：y=x² 表格与图像；右：a 的正负与开口方向',
    },
    {
      title: '配方法求顶点与对称轴', situationMethod: '新旧知识连接点',
      goals: ['能用配方法把一般式化成顶点式', '能说出对称轴与顶点坐标'],
      activities: [
        { phase: '准备活动', minutes: 4, title: '复习完全平方式', teacher: '请学生口答 (x+3)² 的展开式', students: '口答并说明规律', resources: '白板', assessment: '口头回答' },
        { phase: '发展活动', minutes: 14, title: '配方法步骤', teacher: '以 y=x²−6x+5 示范配方法', students: '跟着步骤完成并说出顶点', resources: '投影片', assessment: '课堂观察' },
        { phase: '发展活动', minutes: 10, title: '小组挑战', teacher: '发下 4 题配方练习，巡视指导', students: '分组完成并上台分享', resources: '学习单', assessment: '小组发表' },
        { phase: '综合活动', minutes: 7, title: '归纳与出口卡', teacher: '归纳顶点式 y=a(x−h)²+k', students: '完成出口卡一题', resources: '出口卡', assessment: '出口卡' },
      ],
      keyPoints: ['顶点式 y=a(x−h)²+k 的顶点为 (h, k)', '对称轴为直线 x=h'],
      examples: [{ question: '把 y=x²−6x+5 化成顶点式，并写出顶点与对称轴。', solution: 'y=x²−6x+9−9+5=(x−3)²−4，顶点 (3, −4)，对称轴 x=3。' }],
      boardPlan: '配方法四步骤；顶点式与顶点、对称轴的对应',
    },
    {
      title: '最大值与最小值的应用', situationMethod: '利用问题假设问题情境',
      goals: ['能利用顶点求二次函数的最大值或最小值', '能解决生活中的最值问题'],
      activities: [
        { phase: '准备活动', minutes: 5, title: '夜市摊位的定价', teacher: '提出：摊位定价多少，利润最大？', students: '猜测并说明理由', resources: '投影片', assessment: '口头回答' },
        { phase: '发展活动', minutes: 13, title: '建立利润函数', teacher: '引导学生列出利润 P 与定价 x 的关系', students: '分组列式并配方求最大值', resources: '学习单', assessment: '学习单' },
        { phase: '发展活动', minutes: 9, title: 'Desmos 验证', teacher: '用 Desmos 画出利润函数验证答案', students: '比较图像顶点与计算结果', resources: 'Desmos', assessment: '课堂观察' },
        { phase: '综合活动', minutes: 8, title: '统考题型练习', teacher: '出两题统考题型练习并讲评', students: '个人作答后互评', resources: '练习卷', assessment: '练习卷' },
      ],
      keyPoints: ['a>0 时顶点的 y 值为最小值', 'a<0 时顶点的 y 值为最大值'],
      examples: [{ question: '某摊位每份炒粿条定价 RM x，每天利润 P=−5x²+80x−200。定价多少时利润最大？最大利润是多少？', solution: 'P=−5(x−8)²+120，所以定价 RM8 时利润最大，为 RM120。' }],
      boardPlan: '利润函数 → 配方 → 顶点 → 最大值',
    },
  ];

  function blueprint(p) {
    const n = Math.max(1, Math.min(12, +p.periods || 2));
    const periods = Array.from({ length: n }, (_, i) => Object.assign({ no: i + 1 }, JSON.parse(JSON.stringify(periodTemplates[i % 3]))));
    return {
      unitTitle: p.topic || '一元二次函数的图像与最值', grade: p.grade || '初二下', summary: '从马来西亚生活情境出发，透过描点、GeoGebra 探索与配方法，让学生掌握二次函数的图像与最值。',
      objectives: (p.objectives || '').split('\n').filter(Boolean),
      prerequisites: ['完全平方式', '直角坐标系与描点'],
      contentStandards: ['11.3 一元二次式的图像、对称轴、顶点'],
      learningStandards: [{ code: 'Cb', dimension: '认知', description: '理解二次函数图像与系数的关系' }, { code: 'Pa', dimension: '技能', description: '能用配方法化简并画图' }, { code: 'Ab', dimension: '情意', description: '主动探索图像变化的规律' }],
      performanceStandards: [{ code: 'Cb3', level: '运用', description: '运用顶点式求顶点与最值' }, { code: 'Pa3', level: '精确', description: '准确完成配方与作图' }, { code: 'Ab3', level: '价值判断', description: '主动探索数学背后的原理' }],
      coreLiteracies: ['A2 善用知识与运用科技', 'A3 创意思维与解决问题'],
      terms: [{ zh: '抛物线', en: 'parabola', ms: 'parabola' }, { zh: '顶点', en: 'vertex', ms: 'bucu' }, { zh: '对称轴', en: 'axis of symmetry', ms: 'paksi simetri' }, { zh: '最大值', en: 'maximum value', ms: 'nilai maksimum' }],
      resources: ['GeoGebra', 'Desmos', 'Kahoot!', '方格纸'], aiIntegration: ['课前用 AI 产生分层练习，老师验算后使用', '学生用 Desmos 验证配方结果'],
      materialNotes: p.fileNames && p.fileNames.length ? '依上传教材设计' : '未上传教材，依课程标准设计',
      differentiation: '基础组提供配方步骤提示卡；挑战组加做含参数的最值问题。', homework: '课本习题与教学网页互动练习',
      references: ['董总《初中数学》初二下 第 11 章'], worksheet: { title: '二次函数学习单', items: ['写出 y=x²−4x+1 的顶点', 'y=−2(x+1)²+3 的最大值是多少？'] },
      periods, periodMinutes: 35, input: p,
    };
  }

  function slides(p) {
    const out = [];
    p.blueprint.periods.filter(x => p.periodNos.indexOf(x.no) >= 0).forEach(pd => {
      out.push({ period: pd.no, kind: 'cover', title: pd.title, bullets: pd.goals, notes: '⏱ 约 1 分钟。今天我们要学习：' + pd.title });
      pd.activities.forEach(a => out.push({ period: pd.no, kind: 'activity', title: a.title, bullets: [a.teacher, a.students], notes: '⏱ 约 ' + a.minutes + ' 分钟。' + a.teacher }));
    });
    return { slides: out };
  }

  function quiz(p) {
    const qs = [
      { type: '选择', level: '基础', marks: 5, question: '函数 y=−3x²+2 的图像开口方向为何？', options: ['向上', '向下', '向左', '向右'], answer: 'B', solution: 'a=−3<0，开口向下。', rubric: '答对得 5 分' },
      { type: '选择', level: '进阶', marks: 5, question: 'y=(x−2)²+5 的顶点坐标是？', options: ['(2, 5)', '(−2, 5)', '(2, −5)', '(5, 2)'], answer: 'A', solution: '顶点式 y=a(x−h)²+k 的顶点为 (h, k)=(2, 5)。', rubric: '答对得 5 分' },
      { type: '填充', level: '基础', marks: 10, question: 'y=x²−4x+1 的对称轴为直线 x=____。', options: [], answer: '2', solution: 'x=−b/(2a)=4/2=2。', rubric: '答对得 10 分' },
      { type: '计算', level: '挑战', marks: 20, question: '美玲用 40 m 的围篱围一块长方形菜园，一边靠墙。求菜园的最大面积。', options: [], answer: '200 m²', solution: '设垂直墙的边长 x m，面积 A=x(40−2x)=−2(x−10)²+200，最大面积 200 m²。', rubric: '列式 8 分，配方 8 分，答案 4 分' },
    ];
    const avoid = (p.config && p.config.avoid) || [];
    return { title: ((p.config && p.config.topic) || '二次函数') + ' 评量卷', questions: qs.map(q => avoid.length ? Object.assign({}, q, { question: q.question + '（第 ' + (avoid.length / qs.length + 1) + ' 组）' }) : q) };
  }

  function web(p) {
    return {
      title: p.blueprint.unitTitle, intro: '一起从吉隆坡的喷水池出发，认识会「转弯」的抛物线吧！', objectives: p.blueprint.objectives,
      sections: p.blueprint.periods.map(pd => ({
        period: pd.no, title: pd.title, keyPoints: ['顶点式为 $y=a(x-h)^2+k$', '当 $a>0$ 时开口向上，顶点的 $y$ 值是最小值'],
        examples: [{ question: '把 $y=x^2-6x+5$ 化成顶点式。', answer: '$y=(x-3)^2-4$，顶点为 $(3,-4)$。' }],
        practice: [{ question: '$y=-(x+1)^2+4$ 的最大值是多少？', options: ['$-1$', '$1$', '$4$', '$-4$'], answer: 2, explain: '$a=-1<0$，顶点 $(-1,4)$，最大值为 $4$。' }],
      })),
      challenge: { question: '若 $y=x^2+bx+9$ 的顶点在 $x$ 轴上，求 $b$。', answer: '判别式 $b^2-36=0$，所以 $b=\\pm 6$。' },
      selfCheck: ['我能说出抛物线的开口方向', '我能用配方法求顶点', '我能解决最大值与最小值的问题'],
    };
  }

  const fakeFile = name => ({ id: 'demo-' + name, name, url: '#', copyUrl: '#', pdfUrl: '#', officeUrl: '#' });

  window.MOCK_API = async function (action, payload) {
    await wait(action === 'ping' ? 200 : 900);
    switch (action) {
      case 'ping': return { app: 'mock' };
      case 'blueprint': return { blueprint: blueprint(payload), folderId: 'demo', folderUrl: '#', shared: false, model: '示范', retried: false, autoFixed: false, remainingProblems: [] };
      case 'buildLessonPlan': return fakeFile('教学活动设计');
      case 'slidesContent': return slides(payload);
      case 'buildSlides': return fakeFile('教学简报');
      case 'quizContent': return quiz(payload);
      case 'buildQuiz': return { paper: fakeFile('评量卷'), answers: fakeFile('答案卷') };
      case 'webContent': return web(payload);
      case 'saveWebpage': return { id: 'demo', pageUrl: '#', fileUrl: '#' };
      case 'exportFile': return { name: '示范档案.txt', mimeType: 'text/plain', data: btoa('demo ' + payload.format) };
      default: throw new Error('示范模式不支援：' + action);
    }
  };
})();
