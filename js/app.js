/*
 * IT日本語 —— 前端主程序（无框架、无构建，直接双击 index.html 即可运行）
 *
 * 日语文本里用 {漢字|かんじ} 标注读音：
 *   - 显示时转成 <ruby> 注音
 *   - 朗读时替换为假名，保证读音准确
 */
(function () {
  'use strict';

  const ITN = window.ITN;
  const $app = document.getElementById('app');

  /* ---------------- 常量 ---------------- */
  const REG = {
    biz: { label: '商务', sub: '敬語', who: '客户・上司' },
    polite: { label: '同事', sub: 'です・ます', who: '同事・前辈' },
    casual: { label: '朋友', sub: 'タメ口', who: '同期・朋友' },
  };
  const REG_KEYS = ['biz', 'polite', 'casual'];

  const ICON = {
    speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v2M12 20.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1.5 12h2M20.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>',
  };

  /* ---------------- 本地存储 ---------------- */
  const store = {
    get(key, def) {
      try {
        const v = localStorage.getItem('itn:' + key);
        return v == null ? def : JSON.parse(v);
      } catch (e) { return def; }
    },
    set(key, val) {
      try { localStorage.setItem('itn:' + key, JSON.stringify(val)); } catch (e) { /* 隐私模式等 */ }
    },
  };
  const settings = Object.assign({ furigana: true, zh: true, theme: 'auto', rate: 0.9, cardReverse: false }, store.get('settings', {}));
  const progress = store.get('progress', {}); // { L01: { visited, done, best: {c, t} } }
  const starred = store.get('starred', {});   // { 'L01:敬語': true }
  const cardBox = store.get('cards', {});      // { 'L01:敬語': 熟练度 0-5 }
  const mistakes = store.get('mistakes', {});  // { 'L05:3': { t: 最近答错时间, n: 答错次数 } }
  const saveSettings = () => store.set('settings', settings);
  const saveProgress = () => store.set('progress', progress);

  // 错题本：答错收进来，答对就移出
  function recordAnswer(key, ok) {
    if (!key) return;
    if (ok) { if (!mistakes[key]) return; delete mistakes[key]; }
    else mistakes[key] = { t: Date.now(), n: ((mistakes[key] && mistakes[key].n) || 0) + 1 };
    store.set('mistakes', mistakes);
    updateMistakeCount();
  }
  function mistakeList() {
    return Object.keys(mistakes)
      .map(key => {
        const [id, i] = key.split(':');
        const q = ((ITN.lessons[id] || {}).exercises || [])[+i];
        return q && { key, id, q, t: mistakes[key].t, n: mistakes[key].n };
      })
      .filter(Boolean)
      .sort((a, b) => b.t - a.t);
  }
  function updateMistakeCount() {
    const el = document.getElementById('mcount');
    if (el) el.textContent = mistakeList().length || '';
  }

  /* ---------------- 文本工具 ---------------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
  const RUBY = /\{([^|{}]+)\|([^{}]+)\}/g;
  const ja = s => esc(s).replace(RUBY, '<ruby>$1<rt>$2</rt></ruby>').replace(/\n/g, '<br>');
  const plain = s => String(s == null ? '' : s).replace(RUBY, '$1');
  // 朗读用：注音换成假名，去掉表情符号（避免语音把 👍 念出来）
  const kana = s => String(s == null ? '' : s).replace(RUBY, '$2').replace(/[\p{Extended_Pictographic}️]/gu, '').replace(/(?<=[぀-ヿ一-鿿])w+/g, '');
  // 解说文字：支持 **加粗** 和换行
  const fmt = s => esc(s).replace(RUBY, '<ruby>$1<rt>$2</rt></ruby>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

  const regBadge = (k, withSub = true) => k && REG[k]
    ? `<span class="reg-badge reg-${k}">${REG[k].label}${withSub ? ` <small>${REG[k].sub}</small>` : ''}</span>` : '';
  const sayBtn = (text, title = '朗读') => `<button class="icon-btn" data-say="${esc(text)}" title="${title}" aria-label="${title}">${ICON.speaker}</button>`;
  const starBtn = id => `<button class="icon-btn ${starred[id] ? 'starred' : ''}" data-action="star" data-id="${esc(id)}" title="加入 / 移出单词本" aria-label="收藏">${ICON.star}</button>`;

  /* ---------------- 课程数据索引 ---------------- */
  const allMeta = [];
  ITN.units.forEach(u => u.lessons.forEach(l => { l.unit = u; allMeta.push(l); }));
  const metaById = id => allMeta.find(l => l.id === id);
  const hasContent = id => !!ITN.lessons[id];

  function allVocab() {
    const out = [];
    allMeta.forEach(m => {
      const L = ITN.lessons[m.id];
      if (!L || !L.vocab) return;
      L.vocab.forEach(v => out.push(Object.assign({}, v, { id: m.id + ':' + v.word, lesson: m.id })));
    });
    return out;
  }

  // 附录 A 词汇表：和课程单词重复的词沿用课程里的 id，收藏和闪卡记录两边共用
  let glossCache = null;
  function glossVocab() {
    if (glossCache) return glossCache;
    const G = ITN.glossary;
    if (!G) return (glossCache = []);
    const byWord = {};
    allVocab().forEach(v => { if (!byWord[v.word]) byWord[v.word] = v; });
    const catOf = {};
    G.cats.forEach(c => { catOf[c.id] = c; });
    glossCache = G.words.map(w => {
      const lv = byWord[w.word];
      return Object.assign({}, w, {
        id: lv ? lv.id : 'G:' + w.word,
        lesson: lv ? lv.lesson : null,
        catName: catOf[w.cat].short,
        ex: lv && lv.ex,
      });
    });
    return glossCache;
  }
  // 收藏的单词：课程单词 + 只在词汇表里的词
  function starredVocab() {
    const list = allVocab().filter(v => starred[v.id]);
    const seen = new Set(list.map(v => v.id));
    glossVocab().forEach(v => {
      if (starred[v.id] && !seen.has(v.id)) { seen.add(v.id); list.push(v); }
    });
    return list;
  }

  /* ---------------- 提示 ---------------- */
  let toastTimer;
  function toast(msg, ms = 2600) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  /* ---------------- 朗读（Web Speech API） ---------------- */
  const canSpeak = 'speechSynthesis' in window;
  let jaVoice = null;
  let warnedVoice = false;
  function pickVoice() {
    if (!canSpeak) return;
    const vs = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang));
    jaVoice = vs.find(v => /natural|online|neural/i.test(v.name)) || vs.find(v => /google/i.test(v.name)) || vs[0] || null;
  }
  if (canSpeak) {
    pickVoice();
    speechSynthesis.addEventListener('voiceschanged', pickVoice);
  }

  function stopSpeaking() {
    if (canSpeak) speechSynthesis.cancel();
    document.querySelectorAll('.speaking').forEach(el => el.classList.remove('speaking'));
  }

  /** texts: 字符串或数组；els: 与之对应、朗读时高亮的元素（可选） */
  function speak(texts, els, onEnd) {
    if (!canSpeak) { toast('当前浏览器不支持语音朗读，建议使用 Edge 或 Chrome'); return; }
    stopSpeaking();
    if (!jaVoice) pickVoice();
    if (!jaVoice && !warnedVoice) {
      warnedVoice = true;
      toast('没有找到日语语音。Windows 可在「设置 → 时间和语言 → 语音」中添加日语，或改用 Edge 浏览器', 6000);
    }
    const list = [].concat(texts);
    list.forEach((t, i) => {
      const u = new SpeechSynthesisUtterance(kana(t));
      u.lang = 'ja-JP';
      if (jaVoice) u.voice = jaVoice;
      u.rate = settings.rate;
      const el = els && els[i];
      if (el) {
        u.onstart = () => el.classList.add('speaking');
        u.onend = u.onerror = () => el.classList.remove('speaking');
      }
      if (i === list.length - 1 && onEnd) {
        const prev = u.onend;
        u.onend = u.onerror = e => { prev && prev(e); onEnd(); };
      }
      speechSynthesis.speak(u);
    });
  }

  /* ---------------- 设置 ---------------- */
  function applySettings() {
    document.body.classList.toggle('no-furigana', !settings.furigana);
    document.body.classList.toggle('no-zh', !settings.zh);
    if (settings.theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = settings.theme;
    document.querySelectorAll('[data-action="toggle-setting"]').forEach(b => {
      b.setAttribute('aria-pressed', settings[b.dataset.key] ? 'true' : 'false');
    });
    const tb = document.querySelector('[data-action="cycle-theme"]');
    const themeName = { auto: '跟随系统', light: '浅色', dark: '深色' }[settings.theme];
    tb.innerHTML = ICON[settings.theme === 'auto' ? 'auto' : settings.theme === 'light' ? 'sun' : 'moon'];
    tb.title = '主题：' + themeName + '（点击切换）';
    tb.setAttribute('aria-label', tb.title);
  }

  /* ================= 页面：首页 ================= */
  function renderHome() {
    const total = allMeta.length;
    const done = allMeta.filter(m => progress[m.id] && progress[m.id].done).length;
    const nMiss = mistakeList().length;
    const nStar = Object.keys(starred).length;
    const last = store.get('last', null);
    const cont = (last && metaById(last)) || allMeta.find(m => hasContent(m.id) && !(progress[m.id] && progress[m.id].done)) || allMeta[0];

    const demo = {
      biz: 'ご{確認|かくにん}いただけますでしょうか。',
      polite: '{確認|かくにん}してもらえますか？',
      casual: 'ちょっと{見|み}てくれる？',
    };

    $app.innerHTML = `
      <section class="hero">
        <div>
          <p class="eyebrow" lang="ja">ITエンジニアのための日本語</p>
          <h1>在日本 IT 现场<br>说得出、写得对、聊得来</h1>
          <p class="lead">从敬语邮件到代码评审，从朝会汇报到下班后的饮み会。33 课带你掌握 IT 工作中的三种日语：对客户的商务敬语、同事之间的です・ます、朋友之间的タメ口。</p>
          <div class="hero-actions">
            <a class="btn primary" href="#/lesson/${cont.id}">${last ? '继续学习' : '开始学习'} · ${cont.id}</a>
            <a class="btn" href="#/cheatsheet">速查表</a>
          </div>
        </div>
        <div class="hero-card card">
          <h3>同一句「<strong>请帮我确认一下</strong>」，对象不同说法不同：</h3>
          ${REG_KEYS.map(k => `
            <div class="legend-row">
              ${regBadge(k)}
              <span class="jp" lang="ja">${ja(demo[k])}</span>
              ${sayBtn(demo[k])}
            </div>`).join('')}
        </div>
      </section>

      <section class="stats">
        <div class="stat card">
          <div class="stat-label">学习进度</div>
          <div class="stat-value">${done} <small>/ ${total} 课</small></div>
          <div class="bar"><span style="width:${Math.round(done / total * 100)}%"></span></div>
          <a class="stat-label stat-link" href="#/backup">备份 / 恢复学习数据 →</a>
        </div>
        <a class="stat card" href="#/mistakes" style="text-decoration:none">
          <div class="stat-label">错题本</div>
          <div class="stat-value">${nMiss} <small>道题</small></div>
          <div class="stat-label" style="margin-top:8px">${nMiss ? '去重做 →' : '答错的题会自动收进这里'}</div>
        </a>
        <a class="stat card" href="#/vocab" style="text-decoration:none">
          <div class="stat-label">单词本收藏</div>
          <div class="stat-value">${nStar} <small>个单词</small></div>
          <div class="stat-label" style="margin-top:8px">去复习 →</div>
        </a>
      </section>

      ${ITN.units.map(u => `
        <section class="unit">
          <header class="unit-head">
            <span class="unit-no">UNIT ${u.no}</span>
            <h2>${esc(u.title)}</h2>
            <p>${esc(u.sub)}</p>
          </header>
          <div class="lesson-grid">
            ${u.lessons.map(lessonCard).join('')}
          </div>
        </section>`).join('')}
    `;
  }

  function lessonCard(m) {
    const p = progress[m.id] || {};
    const ready = hasContent(m.id);
    const status = !ready ? '制作中' : p.done ? '✓ 已完成' : p.visited ? '学习中' : '';
    return `
      <a class="lesson-card card ${ready ? '' : 'soon'} ${p.done ? 'done' : ''}" href="#/lesson/${m.id}">
        <div class="lc-top"><span class="lc-id">${m.id}</span><span class="lc-status">${status}</span></div>
        <h3>${esc(m.title)}</h3>
        <p class="lc-ja" lang="ja">${esc(m.ja)}</p>
        <div class="lc-regs">${m.regs.map(r => `<span class="reg-dot ${r}" title="${REG[r].label}（${REG[r].sub}）"></span>`).join('')}</div>
      </a>`;
  }

  /* ================= 页面：课程 ================= */
  let ex = null; // 当前课的练习状态

  const SECTIONS = [
    ['goals', '本课目标'], ['scene', '场景导入'], ['dialogues', '会话'], ['registers', '语体对照'],
    ['vocab', '关键词汇'], ['grammar', '句型解说'], ['tips', '现场小贴士'], ['exercises', '练习'],
  ];

  function renderLesson(id) {
    const m = metaById(id);
    if (!m) { location.hash = '#/'; return; }
    const L = ITN.lessons[id];
    const idx = allMeta.indexOf(m);
    const prev = allMeta[idx - 1];
    const next = allMeta[idx + 1];
    const p = progress[id] = progress[id] || {};
    document.title = `${id} ${m.title} · IT日本語`;

    if (L) {
      p.visited = true;
      saveProgress();
      store.set('last', id);
    }

    const head = `
      <div class="crumb"><a href="#/">课程</a> / UNIT ${m.unit.no} ${esc(m.unit.title)}</div>
      <div class="lesson-title"><span class="lid">${m.id}</span><h1>${esc(m.title)}</h1></div>
      <p class="lesson-ja" lang="ja">${esc(m.ja)}</p>
      <div class="lesson-regs">${m.regs.map(r => regBadge(r)).join('')}</div>`;

    const goals = `
      <section class="block" id="sec-goals">
        <h2><span class="sec-no">01</span>本课目标</h2>
        <ul class="goals card">${m.goals.map(g => `<li>${esc(g)}</li>`).join('')}</ul>
      </section>`;

    const foot = `
      <div class="lesson-foot">
        ${L ? `<button class="btn ${p.done ? '' : 'accent'}" data-action="toggle-done" data-id="${id}">${p.done ? '✓ 已完成（点击取消）' : '标记本课为已完成'}</button>` : '<span></span>'}
        <div class="nav-links">
          ${prev ? `<a class="btn" href="#/lesson/${prev.id}">← ${prev.id}</a>` : ''}
          ${next ? `<a class="btn" href="#/lesson/${next.id}">${next.id} →</a>` : ''}
        </div>
      </div>`;

    if (!L) {
      $app.innerHTML = `<article class="lesson">${head}${goals}
        <p class="notice">本课内容正在制作中，目前可以先看看本课的学习目标。</p>${foot}</article>`;
      return;
    }

    const list = L.exercises || [];
    ex = { id, mode: 'lesson', list, keys: list.map((_, i) => id + ':' + i), results: new Array(list.length).fill(null), order: {} };

    $app.innerHTML = `
      <article class="lesson ${p.done ? 'lesson-done' : ''}">
        ${head}
        <nav class="sec-nav" aria-label="本课目录">
          ${SECTIONS.map(([k, t]) => `<button data-action="goto" data-target="sec-${k}">${t}</button>`).join('')}
        </nav>
        ${goals}
        <section class="block" id="sec-scene">
          <h2><span class="sec-no">02</span>场景导入</h2>
          <p class="scene">${fmt(L.scene)}</p>
        </section>
        <section class="block" id="sec-dialogues">
          <h2><span class="sec-no">03</span>会话</h2>
          ${dialoguesHTML(L.dialogues || [])}
        </section>
        <section class="block" id="sec-registers">
          <h2><span class="sec-no">04</span>语体对照</h2>
          <p class="block-sub">同一个意思，对客户、对同事、对朋友分别怎么说。</p>
          ${regTableHTML(L.registers || [])}
        </section>
        <section class="block" id="sec-vocab">
          <h2><span class="sec-no">05</span>关键词汇</h2>
          <p class="block-sub">点 ☆ 加入单词本，之后可以用闪卡复习。</p>
          <div class="vocab-grid">${(L.vocab || []).map(v => vocabCard(v, id)).join('')}</div>
        </section>
        <section class="block" id="sec-grammar">
          <h2><span class="sec-no">06</span>句型解说</h2>
          ${(L.grammar || []).map(grammarHTML).join('')}
        </section>
        <section class="block" id="sec-tips">
          <h2><span class="sec-no">07</span>现场小贴士</h2>
          ${(L.tips || []).map(t => `<div class="tip card"><h3>${esc(t.title)}</h3><p>${fmt(t.body)}</p></div>`).join('')}
        </section>
        <section class="block" id="sec-exercises">
          <h2><span class="sec-no">08</span>练习</h2>
          ${p.best ? `<p class="block-sub">历史最好成绩：${p.best.c} / ${p.best.t}</p>` : ''}
          <ol class="ex-list">${list.map((q, i) => exerciseHTML(q, i)).join('')}</ol>
          <div id="ex-result"></div>
        </section>
        ${foot}
      </article>`;
  }

  function dialoguesHTML(dlgs) {
    if (!dlgs.length) return '';
    const tabs = dlgs.length > 1 ? `
      <div class="tabs" role="tablist">
        ${dlgs.map((d, i) => `<button class="tab reg-${d.reg} ${i ? '' : 'active'}" role="tab" data-action="tab" data-i="${i}">
          <span class="reg-dot ${d.reg}"></span>${REG[d.reg].label} · ${esc(d.title)}</button>`).join('')}
      </div>` : '';
    const panels = dlgs.map((d, i) => `
      <div class="dlg card ${i ? 'hidden' : ''}" data-panel="${i}">
        <div class="dlg-head">
          <div>
            ${dlgs.length === 1 ? `<div style="margin-bottom:4px">${regBadge(d.reg)} <strong>${esc(d.title)}</strong></div>` : ''}
            <p class="dlg-scene">${esc(d.scene)}</p>
            ${d.cast ? `<div class="cast">${Object.keys(d.cast).map(n => `<span><strong lang="ja">${esc(n)}</strong>：${esc(d.cast[n])}</span>`).join('')}</div>` : ''}
          </div>
          <button class="btn small" data-action="play-all" data-i="${i}">${ICON.play}播放整段</button>
        </div>
        <ol class="lines">
          ${d.lines.map(l => `
            <li class="line ${l.s === d.me ? 'me' : ''}">
              <div class="avatar" lang="ja">${esc(plain(l.s).charAt(0))}</div>
              <div class="bubble">
                <div class="who" lang="ja">${esc(l.s)}</div>
                <p class="jp" lang="ja">${ja(l.ja)}</p>
                <p class="zh">${fmt(l.zh)}</p>
                ${l.note ? `<p class="note">💡 ${fmt(l.note)}</p>` : ''}
              </div>
              ${sayBtn(l.ja)}
            </li>`).join('')}
        </ol>
      </div>`).join('');
    return tabs + panels;
  }

  function regTableHTML(rows, withLesson) {
    if (!rows.length) return '<p class="notice">没有找到符合条件的表达。</p>';
    return `
      <div class="reg-filter" role="group" aria-label="筛选语体">
        <button class="active" data-action="reg-filter" data-show="all">全部</button>
        ${REG_KEYS.map(k => `<button data-action="reg-filter" data-show="${k}">${REG[k].label}（${REG[k].sub}）</button>`).join('')}
      </div>
      <div class="reg-table card" data-show="all">
        <div class="rt-row rt-head">
          <div>意思</div>
          ${REG_KEYS.map(k => `<div class="c-${k} rt-h">${REG[k].label}<small style="font-weight:400"> · ${REG[k].who}</small></div>`).join('')}
        </div>
        ${rows.map(r => `
          <div class="rt-row">
            <div class="rt-mean">${esc(r.zh)}${r.note ? `<small>${esc(r.note)}</small>` : ''}
              ${withLesson ? `<a class="rt-lesson" href="#/lesson/${r.lesson}">${r.lesson}</a>` : ''}</div>
            ${REG_KEYS.map(k => `
              <div class="rt-cell c-${k}">
                <span class="rt-label">${regBadge(k, false)}</span>
                <span class="jp" lang="ja">${ja(r[k])}</span>
                ${r[k] ? sayBtn(r[k]) : ''}
              </div>`).join('')}
          </div>`).join('')}
      </div>`;
  }

  function vocabCard(v, lessonId) {
    const id = lessonId + ':' + v.word;
    return `
      <div class="vcard card">
        <div class="v-word" lang="ja">${esc(v.word)}</div>
        ${v.reading ? `<div class="v-read" lang="ja">${esc(v.reading)}</div>` : ''}
        ${v.origin ? `<div class="v-origin">${esc(v.origin)}</div>` : ''}
        <div class="v-zh">${esc(v.zh)}</div>
        ${v.ex ? `<div class="v-ex"><p class="jp" lang="ja">${ja(v.ex.ja)}</p><p class="zh">${esc(v.ex.zh)}</p></div>` : ''}
        <div class="v-actions">${sayBtn(v.reading || v.word)}${starBtn(id)}</div>
      </div>`;
  }

  function grammarHTML(g) {
    return `
      <div class="gram card">
        <h3>${ja(g.pattern)}${g.zh ? `<span class="pat-zh">${esc(g.zh)}</span>` : ''}</h3>
        <p class="gram-explain">${fmt(g.explain)}</p>
        ${g.table ? `
          <div class="table-scroll"><table class="mini-table">
            <thead><tr>${g.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
            <tbody>${g.table.rows.map(r => `<tr>${r.map(c => /[぀-ヿ]/.test(c) ? `<td><span class="jp" lang="ja">${ja(c)}</span></td>` : `<td>${ja(c)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table></div>` : ''}
        ${g.examples ? `<ul class="examples">${g.examples.map(e => `
          <li>
            ${e.reg ? regBadge(e.reg, false) : ''}
            <div><p class="jp" lang="ja">${ja(e.ja)}</p><p class="zh">${esc(e.zh)}</p></div>
            ${sayBtn(e.ja)}
          </li>`).join('')}</ul>` : ''}
      </div>`;
  }

  /* ---------- 练习 ---------- */
  const EX_TYPE = { choice: '选择题', listen: '听力题', order: '排序题' };

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** from: 错题本里显示题目来源 { id, n } */
  function exerciseHTML(q, i, from) {
    let body = '';
    if (q.type === 'order') {
      let idxs = q.parts.map((_, k) => k);
      for (let t = 0; t < 10 && idxs.every((v, k) => v === k); t++) idxs = shuffle(idxs);
      ex.order[i] = { pool: idxs, picked: [] };
      body = `<div data-order="${i}">${orderInner(q, i)}</div>`;
    } else {
      body = `
        ${q.type === 'listen' ? `<button class="btn small listen-btn" data-say="${esc(q.say)}">${ICON.speaker}播放音频</button>` : ''}
        <div class="opts">
          ${q.options.map((o, k) => `<button class="opt" data-action="opt" data-q="${i}" data-o="${k}" ${/[぀-ヿ]/.test(o) ? 'lang="ja"' : ''}>${ja(o)}</button>`).join('')}
        </div>`;
    }
    return `
      <li class="ex card" data-ex="${i}">
        <div class="ex-q"><div>${esc(q.q)}<span class="ex-type">${EX_TYPE[q.type] || ''}</span></div></div>
        ${from ? `<div class="ex-from"><a href="#/lesson/${from.id}">${from.id} · ${esc(metaById(from.id).title)}</a><span>答错 ${from.n} 次</span></div>` : ''}
        ${q.prompt ? `<p class="ex-prompt" lang="ja">${ja(q.prompt)}</p>` : ''}
        <div class="ex-body">${body}<div class="fb"></div></div>
      </li>`;
  }

  function orderInner(q, i) {
    const st = ex.order[i];
    const locked = ex.results[i] !== null;
    return `
      ${q.zh ? `<p class="zh" style="margin-bottom:8px">意思：${esc(q.zh)}</p>` : ''}
      <div class="chips answer">${st.picked.map(k => `<button class="chip" data-action="unpick" data-q="${i}" data-k="${k}" ${locked ? 'disabled' : ''}>${ja(q.parts[k])}</button>`).join('')}</div>
      <div class="chips">${st.pool.filter(k => !st.picked.includes(k)).map(k => `<button class="chip" data-action="pick" data-q="${i}" data-k="${k}" ${locked ? 'disabled' : ''}>${ja(q.parts[k])}</button>`).join('')}</div>
      ${locked ? '' : `<div class="ex-actions">
        <button class="btn small primary" data-action="check-order" data-q="${i}" ${st.picked.length === q.parts.length ? '' : 'disabled'}>检查答案</button>
        <button class="btn small" data-action="reset-order" data-q="${i}">重来</button>
      </div>`}`;
  }

  function showFeedback(i, ok, q, answerHTML) {
    const fb = document.querySelector(`[data-ex="${i}"] .fb`);
    fb.innerHTML = `
      <div class="feedback ${ok ? 'ok' : 'ng'}">
        <strong>${ok ? '✓ 回答正确' : '✗ 答错了'}</strong>
        ${!ok && answerHTML ? `<div>正确答案：<span class="jp" lang="ja">${answerHTML}</span></div>` : ''}
        ${q.explain ? `<div>${fmt(q.explain)}</div>` : ''}
      </div>`;
  }

  function finishExercise(i, ok) {
    ex.results[i] = ok;
    recordAnswer(ex.keys[i], ok);
    if (ex.results.some(r => r === null)) return;
    const c = ex.results.filter(Boolean).length;
    const t = ex.results.length;
    if (ex.mode === 'review') {
      const left = mistakeList().length;
      document.getElementById('ex-result').innerHTML = `
        <div class="ex-result card">
          <span class="score">${c} / ${t}</span>
          <span>${c ? `答对的 ${c} 题已移出错题本。` : '一题都没答对，回到课文再看看吧。'}${left ? `还剩 ${left} 题。` : '错题本已经清空了 🎉'}</span>
          ${left ? '<button class="btn small primary" data-action="redo">继续练习剩下的错题</button>' : '<a class="btn small" href="#/">回到课程</a>'}
        </div>`;
      return;
    }
    const wrongN = ex.results.filter(r => r === false).length;
    const p = progress[ex.id] = progress[ex.id] || {};
    const isBest = !p.best || c > p.best.c;
    if (isBest) { p.best = { c, t }; saveProgress(); }
    const msg = c === t ? '全对！太棒了 🎉' : c >= t * 0.7 ? '不错！把错题再看一遍吧。' : '再复习一下会话和句型，然后重新练习吧。';
    document.getElementById('ex-result').innerHTML = `
      <div class="ex-result card">
        <span class="score">${c} / ${t}</span>
        <span>${msg}${isBest && p.best ? '' : ''}</span>
        <button class="btn small" data-action="redo">重新练习</button>
        ${wrongN ? `<a class="btn small" href="#/mistakes">错题已收进错题本（${wrongN}）</a>` : ''}
        ${!p.done && c >= t * 0.7 ? `<button class="btn small accent" data-action="toggle-done" data-id="${ex.id}">标记本课为已完成</button>` : ''}
      </div>`;
  }

  function currentExercises() { return ex ? ex.list : []; }

  /* ================= 页面：错题本 ================= */
  function renderMistakes() {
    document.title = '错题本 · IT日本語';
    const items = mistakeList();
    const head = `
      <div class="page-head">
        <h1>错题本</h1>
        <p>课程练习中答错的题会自动收进这里，最近答错的排在前面。重做时答对了，就会自动移出。</p>
      </div>`;
    if (!items.length) {
      ex = null;
      $app.innerHTML = `${head}
        <div class="card empty">
          <p>错题本是空的 👍</p>
          <p class="muted">去课程里做练习吧，答错的题会自动收进来。</p>
          <a class="btn primary" href="#/">去学习</a>
        </div>`;
      return;
    }
    ex = { id: 'review', mode: 'review', list: items.map(x => x.q), keys: items.map(x => x.key), results: new Array(items.length).fill(null), order: {} };
    $app.innerHTML = `${head}
      <div class="filters">
        <span class="count" style="margin:0">共 ${items.length} 道题</span>
        <button class="btn small" data-action="clear-mistakes">清空错题本</button>
      </div>
      <div class="lesson">
        <ol class="ex-list">${items.map((x, i) => exerciseHTML(x.q, i, x)).join('')}</ol>
        <div id="ex-result"></div>
      </div>`;
  }

  /* ================= 页面：单词本 ================= */
  const pageTabs = (pages, active, label) => `
    <nav class="tabs ref-tabs" aria-label="${label}">
      ${pages.map(([k, t]) => `<a class="tab ${k === active ? 'active' : ''}" href="#/${k}" ${k === active ? 'aria-current="page"' : ''}>${t}</a>`).join('')}
    </nav>`;
  const VOCAB_PAGES = [['vocab', '课程单词'], ['glossary', 'IT 分类词汇表']];
  const vocabTabs = active => pageTabs(VOCAB_PAGES, active, '单词本');

  const vocabMatch = (v, q) => !q || [v.word, v.reading, v.zh, v.origin].some(x => x && x.toLowerCase().includes(q));
  // 第四栏：出现过的课（优先）或词汇表分类
  const vocabRow = (v, showCat) => {
    const m = v.lesson && metaById(v.lesson);
    const link = m ? `<a class="l" href="#/lesson/${m.id}" title="${esc(m.title)}">${m.id}</a>`
      : showCat && v.catName ? `<a class="l" href="#/glossary/${v.cat}">${esc(v.catName)}</a>` : '<span class="l"></span>';
    return `
        <div class="vrow">
          <span class="w" lang="ja">${esc(v.word)}</span>
          <span class="r" lang="${v.reading ? 'ja' : 'en'}">${esc(v.reading || v.origin || '')}</span>
          <span class="m">${esc(v.zh)}</span>
          ${link}
          <span class="acts">${sayBtn(v.reading || v.word)}${starBtn(v.id)}</span>
        </div>`;
  };

  function renderVocab() {
    document.title = '单词本 · IT日本語';
    const lessonsWithVocab = allMeta.filter(m => ITN.lessons[m.id] && (ITN.lessons[m.id].vocab || []).length);
    $app.innerHTML = `${vocabTabs('vocab')}
      <div class="page-head">
        <h1>单词本</h1>
        <p>所有课程的关键词汇。点 ☆ 收藏，收藏的单词可以在「闪卡」里复习。按领域查词请看「IT 分类词汇表」。</p>
      </div>
      <div class="filters">
        <input type="search" id="vq" placeholder="搜索日语、读音或中文…" aria-label="搜索单词">
        <select id="vl" aria-label="按课程筛选">
          <option value="">全部课程</option>
          ${lessonsWithVocab.map(m => `<option value="${m.id}">${m.id} ${esc(m.title)}</option>`).join('')}
        </select>
        <label class="check"><input type="checkbox" id="vs"> 只看收藏</label>
        <a class="btn small" id="vcards" href="#/cards/all">用闪卡复习</a>
      </div>
      <p class="count" id="vcount"></p>
      <div class="vlist card" id="vlist"></div>`;
    const update = () => {
      const q = document.getElementById('vq').value.trim().toLowerCase();
      const l = document.getElementById('vl').value;
      const s = document.getElementById('vs').checked;
      // 只看收藏时，把在词汇表里收藏的词也列出来
      const base = s && !l ? starredVocab() : allVocab();
      const list = base.filter(v => (!l || v.lesson === l) && (!s || starred[v.id]) && vocabMatch(v, q));
      document.getElementById('vcount').textContent = `共 ${list.length} 个单词`;
      document.getElementById('vcards').href = '#/cards/' + (s ? 'starred' : l || 'all');
      document.getElementById('vlist').innerHTML = list.length ? list.map(v => vocabRow(v, true)).join('')
        : '<p class="notice" style="margin:12px">没有符合条件的单词。</p>';
    };
    ['vq', 'vl', 'vs'].forEach(k => document.getElementById(k).addEventListener('input', update));
    update();
  }

  /* ================= 页面：IT 分类词汇表 ================= */
  let glCat = 'all';
  function renderGlossary(arg) {
    document.title = 'IT 分类词汇表 · IT日本語';
    const G = ITN.glossary;
    if (arg) glCat = G.cats.some(c => c.id === arg) ? arg : 'all';
    const words = glossVocab();
    const n = id => id === 'all' ? words.length : words.filter(v => v.cat === id).length;
    $app.innerHTML = `${vocabTabs('glossary')}
      <div class="page-head">
        <h1>IT 分类词汇表</h1>
        <p>按领域整理的 IT 现场常用词，共 ${words.length} 个。点 ☆ 加入单词本，可以在「闪卡」里复习。带课程编号的词在课文里出现过，点编号可以看会话和例句。</p>
      </div>
      <div class="reg-filter gl-cats" role="group" aria-label="按分类筛选">
        ${[{ id: 'all', name: '全部' }].concat(G.cats).map(c => `<button data-action="gl-cat" data-cat="${c.id}">${esc(c.name)} <small>${n(c.id)}</small></button>`).join('')}
      </div>
      <p class="muted gl-desc" id="gdesc"></p>
      <div class="filters">
        <input type="search" id="gq" placeholder="搜索日语、读音、英语或中文…" aria-label="搜索词汇">
        <label class="check"><input type="checkbox" id="gs"> 只看收藏</label>
        <a class="btn small" id="gcards" href="#/cards/glossary">用闪卡复习</a>
      </div>
      <p class="count" id="gcount"></p>
      <div class="vlist card" id="glist"></div>`;
    ['gq', 'gs'].forEach(k => document.getElementById(k).addEventListener('input', drawGlossary));
    drawGlossary();
  }

  function drawGlossary() {
    const qEl = document.getElementById('gq');
    if (!qEl) return;
    const q = qEl.value.trim().toLowerCase();
    const s = document.getElementById('gs').checked;
    const cat = ITN.glossary.cats.find(c => c.id === glCat);
    const list = glossVocab().filter(v => (!cat || v.cat === cat.id) && (!s || starred[v.id]) && vocabMatch(v, q));
    $app.querySelectorAll('[data-action="gl-cat"]').forEach(b => {
      const on = b.dataset.cat === glCat;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const desc = document.getElementById('gdesc');
    desc.textContent = cat ? cat.desc : '';
    desc.classList.toggle('hidden', !cat);
    document.getElementById('gcount').textContent = `共 ${list.length} 个词`;
    document.getElementById('gcards').href = '#/cards/' + (s ? 'starred' : cat ? 'g-' + cat.id : 'glossary');
    document.getElementById('glist').innerHTML = list.length ? list.map(v => vocabRow(v, !cat)).join('')
      : '<p class="notice" style="margin:12px">没有符合条件的词。</p>';
  }

  /* ================= 页面：闪卡 ================= */
  let fc = null;

  function deckFor(arg) {
    const all = allVocab();
    if (arg === 'starred') return { name: '收藏的单词', list: starredVocab() };
    if (arg === 'all') return { name: '全部课程单词', list: all };
    if (arg === 'glossary') return { name: 'IT 词汇表（全部）', list: glossVocab() };
    if (/^g-/.test(arg) && ITN.glossary) {
      const c = ITN.glossary.cats.find(c => 'g-' + c.id === arg);
      if (c) return { name: 'IT 词汇表 · ' + c.name, list: glossVocab().filter(v => v.cat === c.id) };
    }
    const m = metaById(arg);
    if (m) return { name: `${m.id} ${m.title}`, list: all.filter(v => v.lesson === arg) };
    return null;
  }

  function renderCards(arg) {
    document.title = '闪卡 · IT日本語';
    const deck = arg && deckFor(arg);
    if (!deck) {
      const all = allVocab();
      const gl = glossVocab();
      const nStar = starredVocab().length;
      const main = [
        { href: 'starred', name: '★ 收藏的单词', n: nStar, desc: nStar ? '' : '在课程或单词本里点 ☆ 收藏' },
        { href: 'all', name: '全部课程单词', n: all.length },
      ].concat(allMeta.filter(m => ITN.lessons[m.id]).map(m => ({ href: m.id, name: `${m.id} ${m.title}`, n: all.filter(v => v.lesson === m.id).length })));
      const gDecks = gl.length ? [{ href: 'glossary', name: '全部词汇', n: gl.length }]
        .concat(ITN.glossary.cats.map(c => ({ href: 'g-' + c.id, name: c.name, n: gl.filter(v => v.cat === c.id).length }))) : [];
      const grid = decks => `
        <div class="deck-grid">
          ${decks.map(d => `
            <a class="deck card ${d.n ? '' : 'disabled'}" href="#/cards/${d.href}">
              <h3>${esc(d.name)}</h3><p>${d.n} 张卡${d.desc ? ' · ' + esc(d.desc) : ''}</p>
            </a>`).join('')}
        </div>`;
      $app.innerHTML = `
        <div class="page-head"><h1>闪卡复习</h1><p>看日语想意思（或反过来），按「记住了 / 不熟」给自己打分。不熟的卡会在本轮稍后再出现。</p></div>
        <h2 class="deck-head">课程单词</h2>
        ${grid(main)}
        ${gDecks.length ? `<h2 class="deck-head">IT 分类词汇表</h2>${grid(gDecks)}` : ''}`;
      fc = null;
      return;
    }
    if (!deck.list.length) { location.hash = '#/cards'; return; }
    // 熟练度低的优先
    const queue = shuffle(deck.list).sort((a, b) => (cardBox[a.id] || 0) - (cardBox[b.id] || 0));
    fc = { arg, name: deck.name, queue, total: queue.length, flipped: false, known: 0, again: 0 };
    drawCard();
  }

  function drawCard() {
    if (!fc) return;
    if (!fc.queue.length) {
      $app.innerHTML = `
        <div class="fc-wrap"><div class="card fc-done">
          <h2>本轮完成！</h2>
          <p>共 ${fc.total} 张卡，点了 ${fc.again} 次「不熟」。</p>
          <div class="btns">
            <a class="btn primary" href="#/cards/${fc.arg}" data-action="restart-cards">再来一轮</a>
            <a class="btn" href="#/cards">选择其他卡组</a>
          </div>
        </div></div>`;
      return;
    }
    const v = fc.queue[0];
    const rev = settings.cardReverse;
    const front = rev
      ? `<div class="fc-main zh-main">${esc(v.zh)}</div>`
      : `<div class="fc-main" lang="ja">${esc(v.word)}</div>`;
    const back = `
      ${rev ? `<div class="fc-main" lang="ja">${esc(v.word)}</div>` : ''}
      ${v.reading ? `<div class="fc-sub" lang="ja">${esc(v.reading)}</div>` : ''}
      ${v.origin ? `<div class="fc-sub">${esc(v.origin)}</div>` : ''}
      ${rev ? '' : `<div class="fc-main zh-main" style="font-size:24px;margin-top:6px">${esc(v.zh)}</div>`}
      ${v.ex ? `<div class="fc-ex"><p class="jp" lang="ja">${ja(v.ex.ja)}</p><p class="zh">${esc(v.ex.zh)}</p></div>` : ''}`;
    $app.innerHTML = `
      <div class="fc-wrap">
        <div class="fc-top">
          <span><a href="#/cards">闪卡</a> / ${esc(fc.name)} · 剩余 ${fc.queue.length} 张</span>
          <label class="check"><input type="checkbox" data-action="card-reverse" ${rev ? 'checked' : ''}> 反向（看中文想日语）</label>
        </div>
        <div class="flashcard card" data-action="flip" role="button" tabindex="0" aria-label="翻面">
          ${front}
          ${fc.flipped ? back : '<div class="fc-hint">点击卡片或按空格键翻面</div>'}
        </div>
        <div class="fc-btns">
          <button class="btn again" data-action="card-again">不熟 <kbd>1</kbd></button>
          <button class="btn known" data-action="card-known">记住了 <kbd>2</kbd></button>
        </div>
        <div style="text-align:center;margin-top:12px">${sayBtn(v.reading || v.word)}${starBtn(v.id)}</div>
      </div>`;
  }

  function flipCard() {
    if (!fc || !fc.queue.length) return;
    fc.flipped = !fc.flipped;
    drawCard();
    if (fc.flipped) { const v = fc.queue[0]; speak(v.reading || v.word); }
  }

  function gradeCard(known) {
    if (!fc || !fc.queue.length) return;
    const v = fc.queue.shift();
    if (known) {
      cardBox[v.id] = Math.min(5, (cardBox[v.id] || 0) + 1);
      fc.known++;
    } else {
      cardBox[v.id] = 0;
      fc.again++;
      fc.queue.splice(Math.min(3, fc.queue.length), 0, v);
    }
    store.set('cards', cardBox);
    fc.flipped = false;
    stopSpeaking();
    drawCard();
  }

  /* ================= 页面：三语体速查 ================= */
  const REF_PAGES = [['cheatsheet', '三语体对照'], ['keigo', '敬语变换表'], ['templates', '邮件・聊天模板'], ['katakana', '片假名书写规则']];
  const refTabs = active => pageTabs(REF_PAGES, active, '速查表');

  function renderCheatsheet() {
    document.title = '三语体速查 · IT日本語';
    const rows = [];
    allMeta.forEach(m => {
      const L = ITN.lessons[m.id];
      if (L && L.registers) L.registers.forEach(r => rows.push(Object.assign({ lesson: m.id }, r)));
    });
    $app.innerHTML = `${refTabs('cheatsheet')}
      <div class="page-head">
        <h1>三语体速查</h1>
        <p>汇总各课的语体对照表。同一个意思，对客户（商务敬语）、对同事（です・ます）、对朋友（タメ口）分别怎么说。</p>
      </div>
      <div class="filters"><input type="search" id="cq" placeholder="搜索中文意思或日语…" aria-label="搜索表达"></div>
      <div id="clist"></div>`;
    const update = () => {
      const q = document.getElementById('cq').value.trim().toLowerCase();
      const list = rows.filter(r => !q || [r.zh, r.note, plain(r.biz), plain(r.polite), plain(r.casual), kana(r.biz), kana(r.polite), kana(r.casual)]
        .some(x => x && x.toLowerCase().includes(q)));
      document.getElementById('clist').innerHTML = regTableHTML(list, true);
    };
    document.getElementById('cq').addEventListener('input', update);
    update();
  }

  /* ================= 页面：敬语变换表 ================= */
  // 可点击朗读的日语
  const jaSay = s => s && s !== '—' ? `<span class="jp say" lang="ja" data-say="${esc(s)}">${ja(s)}</span>` : '<span class="muted">—</span>';
  const searchText = arr => esc(arr.filter(Boolean).map(s => plain(s) + ' ' + kana(s)).join(' ').toLowerCase());
  // 速查页的一节：标题命中搜索词时整节显示
  const refSection = (title, sub, body) => `
      <section class="gram card kg-sec" data-q="${esc(plain(title).toLowerCase())}">
        <h3>${esc(title)}</h3>
        ${sub ? `<p class="gram-explain">${fmt(sub)}</p>` : ''}
        ${body}
      </section>`;
  function bindRefSearch(inputId, noneId) {
    document.getElementById(inputId).addEventListener('input', e => {
      const q = e.target.value.trim().toLowerCase();
      let any = false;
      $app.querySelectorAll('.kg-sec').forEach(sec => {
        const all = !q || sec.dataset.q.includes(q);
        let n = 0;
        sec.querySelectorAll('tbody tr').forEach(tr => {
          const hit = all || tr.dataset.q.includes(q);
          tr.classList.toggle('hidden', !hit);
          if (hit) n++;
        });
        sec.classList.toggle('hidden', !n);
        if (n) any = true;
      });
      document.getElementById(noneId).classList.toggle('hidden', any);
    });
  }

  function renderKeigo() {
    document.title = '敬语变换表 · IT日本語';
    const K = ITN.keigo;
    const verbTable = rows => `
      <div class="table-scroll"><table class="mini-table kg-table">
        <thead><tr><th>意思</th><th>普通形</th><th>です・ます</th><th class="kg-son">尊敬語<small>（对方的动作）</small></th><th class="kg-ken">謙譲語<small>（自己的动作）</small></th><th>请对方做</th></tr></thead>
        <tbody>${rows.map(r => `
          <tr data-q="${searchText([r.zh, r.plain, r.masu, r.son, r.ken, r.req])}">
            <td>${esc(r.zh)}</td><td>${jaSay(r.plain)}</td><td>${jaSay(r.masu)}</td>
            <td>${jaSay(r.son)}</td><td>${jaSay(r.ken)}</td><td>${jaSay(r.req)}</td>
          </tr>`).join('')}</tbody>
      </table></div>`;
    const section = refSection;

    $app.innerHTML = `${refTabs('keigo')}
      <div class="page-head">
        <h1>敬语变换表</h1>
        <p>${fmt('写邮件、打电话前查一下。**尊敬語**抬高对方的动作，**謙譲語**压低自己的动作。点击日语可以朗读。')}</p>
      </div>
      <div class="filters"><input type="search" id="kq" placeholder="搜索：行く、确认、いらっしゃる…" aria-label="搜索敬语"></div>
      <div id="kg">
        ${section('特殊敬语动词', '这些动词有专用的敬语形式，**必须背下来**。', verbTable(K.special))}
        ${section('IT 职场常用动词', '大多数动词按下面的“一般规则”变换。这里列出 IT 工作中最常用的。', verbTable(K.it))}
        ${section('一般规则', '', `
          <div class="table-scroll"><table class="mini-table">
            <thead><tr><th>公式</th><th>类型</th><th>例子</th></tr></thead>
            <tbody>${K.rules.map(r => `
              <tr data-q="${searchText([r.rule, r.type, r.ex])}"><td class="kg-rule" lang="ja">${esc(r.rule)}</td><td>${esc(r.type)}</td><td>${jaSay(r.ex)}</td></tr>`).join('')}</tbody>
          </table></div>`)}
        ${section('郑重的说法', '商务场合，日常词汇也要换成更郑重的说法。', `
          <div class="table-scroll"><table class="mini-table">
            <thead><tr><th>意思</th><th>日常</th><th>商务</th></tr></thead>
            <tbody>${K.words.map(r => `
              <tr data-q="${searchText([r.zh, r.plain, r.formal])}"><td>${esc(r.zh)}</td><td>${jaSay(r.plain)}</td><td>${jaSay(r.formal)}</td></tr>`).join('')}</tbody>
          </table></div>`)}
        ${section('自己一方 vs 对方', '说到自己这边要“压低”，说到对方要“抬高”。', `
          <div class="table-scroll"><table class="mini-table">
            <thead><tr><th>项目</th><th>自己一方</th><th>对方</th></tr></thead>
            <tbody>${K.sides.map(r => `
              <tr data-q="${searchText([r.item, r.mine, r.yours])}"><td>${esc(r.item)}</td><td>${jaSay(r.mine)}</td><td>${jaSay(r.yours)}</td></tr>`).join('')}</tbody>
          </table></div>`)}
        ${section('常见错误', '', `
          <div class="table-scroll"><table class="mini-table">
            <thead><tr><th>✗ 错误</th><th>✓ 正确</th><th>原因</th></tr></thead>
            <tbody>${K.mistakes.map(r => `
              <tr data-q="${searchText([r.ng, r.ok, r.why])}"><td class="kg-ng" lang="ja">${ja(r.ng)}</td><td>${jaSay(r.ok)}</td><td>${esc(r.why)}</td></tr>`).join('')}</tbody>
          </table></div>`)}
      </div>
      <p class="notice hidden" id="knone">没有找到相关的说法。</p>`;
    bindRefSearch('kq', 'knone');
  }

  /* ================= 页面：片假名书写规则 ================= */
  function renderKatakana() {
    document.title = '片假名书写规则 · IT日本語';
    const table = sec => `
      <div class="table-scroll"><table class="mini-table kk-table">
        <thead><tr>${sec.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${sec.rows.map(r => `
          <tr data-q="${searchText(r)}">${r.map((c, i) => sec.ja.includes(i) ? `<td>${jaSay(c)}</td>` : `<td>${fmt(c)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
    $app.innerHTML = `${refTabs('katakana')}
      <div class="page-head">
        <h1>片假名书写规则</h1>
        <p>${fmt('IT 词汇大多是片假名。写文档、发邮件前拿不准写法时查一下。点击日语可以朗读。')}</p>
      </div>
      <div class="notice kk-order">${fmt('**写法以什么为准？** ① 客户或项目规定的「表記ルール」 → ② 客户现有文档里的写法 → ③ 下面的主流写法。最重要的是**同一份文档里保持统一**。')}</div>
      <div class="filters"><input type="search" id="kq" placeholder="搜索：サーバー、cache、NULL、缩略…" aria-label="搜索片假名写法"></div>
      <div id="kg">${ITN.katakana.map(sec => refSection(sec.title, sec.sub, table(sec))).join('')}</div>
      <p class="notice hidden" id="knone">没有找到相关的写法。</p>`;
    bindRefSearch('kq', 'knone');
  }

  /* ================= 页面：邮件・聊天模板 ================= */
  const TPL_CAT = { mail: '邮件', chat: '聊天（Slack / Teams）' };
  let tplCat = 'all';
  // 【】里的内容是要替换的部分，高亮显示
  const markPh = html => html.replace(/【([^】]*)】/g, '<mark class="ph">【$1】</mark>');
  const tplText = t => (t.subject ? '件名：' + plain(t.subject) + '\n\n' : '') + plain(t.body);

  function renderTemplates() {
    document.title = '邮件・聊天模板 · IT日本語';
    $app.innerHTML = `${refTabs('templates')}
      <div class="page-head">
        <h1>邮件・聊天模板</h1>
        <p>工作中常用的邮件和聊天消息。点「复制」后粘贴到邮件或 Slack 里，把<mark class="ph">【】</mark>里的内容换成实际信息就能发。</p>
      </div>
      <div class="filters">
        <div class="reg-filter" style="margin:0">
          ${[['all', '全部'], ['mail', '邮件'], ['chat', '聊天']].map(([k, t]) => `<button data-action="tpl-cat" data-cat="${k}" class="${k === tplCat ? 'active' : ''}">${t}</button>`).join('')}
        </div>
        <input type="search" id="tq" placeholder="搜索：催促、道歉、日报…" aria-label="搜索模板">
      </div>
      <div id="tlist"></div>`;
    document.getElementById('tq').addEventListener('input', drawTemplates);
    drawTemplates();
  }

  function drawTemplates() {
    const q = (document.getElementById('tq') || { value: '' }).value.trim().toLowerCase();
    const list = ITN.templates.filter(t => (tplCat === 'all' || t.cat === tplCat) &&
      (!q || [t.title, t.when, t.points, plain(t.subject), plain(t.body), kana(t.body)].some(x => x && x.toLowerCase().includes(q))));
    document.getElementById('tlist').innerHTML = list.length ? list.map(t => {
      const m = metaById(t.lesson);
      return `
      <article class="tpl card" id="tpl-${t.id}">
        <div class="tpl-head">
          <div>
            <span class="tpl-cat">${TPL_CAT[t.cat]}</span>
            <h3>${esc(t.title)}</h3>
            <p class="tpl-when">${esc(t.when)}${m ? ` · <a href="#/lesson/${m.id}">${m.id} ${esc(m.title)}</a>` : ''}</p>
          </div>
          <button class="btn small primary" data-action="copy-tpl" data-id="${t.id}">复制</button>
        </div>
        ${t.subject ? `<div class="tpl-subject"><span>件名</span><span class="jp" lang="ja">${markPh(ja(t.subject))}</span></div>` : ''}
        <div class="tpl-body jp" lang="ja">${markPh(ja(t.body))}</div>
        ${t.points ? `<p class="tpl-points">💡 ${fmt(t.points)}</p>` : ''}
      </article>`;
    }).join('') : '<p class="notice">没有找到相关的模板。</p>';
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      ok ? resolve() : reject(new Error('copy failed'));
    });
  }

  /* ================= 页面：备份与恢复 ================= */
  const BACKUP_KEYS = ['settings', 'progress', 'starred', 'cards', 'mistakes', 'last'];
  const BACKUP_APP = 'IT-Nihongo';

  function dataSummary(d) {
    const p = d.progress || {};
    return [
      ['已完成的课', Object.values(p).filter(x => x && x.done).length + ' 课'],
      ['学习过的课', Object.values(p).filter(x => x && (x.visited || x.best)).length + ' 课'],
      ['单词本收藏', Object.keys(d.starred || {}).length + ' 个'],
      ['闪卡复习记录', Object.keys(d.cards || {}).length + ' 个'],
      ['错题本', Object.keys(d.mistakes || {}).length + ' 道'],
    ];
  }
  const summaryHTML = d => `<dl class="bk-sum">${dataSummary(d).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const fmtTime = t => {
    const d = new Date(t);
    const z = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
  };

  function renderBackup() {
    document.title = '备份与恢复 · IT日本語';
    const current = {};
    BACKUP_KEYS.forEach(k => { current[k] = store.get(k, null); });
    const lastAt = store.get('backupAt', null);
    $app.innerHTML = `
      <div class="lesson">
        <div class="page-head">
          <h1>备份与恢复</h1>
          <p>学习进度、单词本、闪卡记录和错题本只保存在<strong>这个浏览器</strong>里。换电脑、换浏览器或清除浏览器数据之前，先导出一份备份文件。</p>
        </div>
        <section class="card bk-card">
          <h3>当前浏览器里的学习数据</h3>
          ${summaryHTML(current)}
        </section>
        <section class="card bk-card">
          <h3>导出备份</h3>
          <p class="muted">下载一个 <code>.json</code> 文件，保存到网盘或发到自己的邮箱都可以。</p>
          <div class="bk-actions">
            <button class="btn primary" data-action="backup-export">下载备份文件</button>
            <span class="muted">${lastAt ? '上次导出：' + fmtTime(lastAt) : '还没有导出过'}</span>
          </div>
        </section>
        <section class="card bk-card">
          <h3>从备份恢复</h3>
          <p class="muted">选择之前导出的备份文件。<strong>恢复会覆盖当前浏览器里的学习数据</strong>，恢复前会先让你确认。</p>
          <div class="bk-actions">
            <label class="btn">选择备份文件…<input type="file" id="bk-file" accept=".json,application/json" hidden></label>
          </div>
          <div id="bk-preview"></div>
        </section>
      </div>`;
    document.getElementById('bk-file').addEventListener('change', e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => previewImport(String(reader.result), f.name);
      reader.onerror = () => toast('读取文件失败');
      reader.readAsText(f);
    });
  }

  let pendingImport = null;
  function previewImport(text, name) {
    const box = document.getElementById('bk-preview');
    let obj;
    try { obj = JSON.parse(text); } catch (e) { obj = null; }
    if (!obj || obj.app !== BACKUP_APP || !obj.data || typeof obj.data !== 'object') {
      pendingImport = null;
      box.innerHTML = `<p class="feedback ng">「${esc(name)}」不是本网站的备份文件，请选择用「下载备份文件」导出的文件。</p>`;
      return;
    }
    pendingImport = obj.data;
    box.innerHTML = `
      <div class="bk-preview">
        <p><strong>${esc(name)}</strong>${obj.exportedAt ? `（导出于 ${fmtTime(obj.exportedAt)}）` : ''}里的数据：</p>
        ${summaryHTML(obj.data)}
        <div class="bk-actions">
          <button class="btn primary" data-action="backup-import">用这份备份覆盖当前数据</button>
          <button class="btn" data-action="backup-cancel">取消</button>
        </div>
      </div>`;
  }

  function exportBackup() {
    const data = {};
    BACKUP_KEYS.forEach(k => { const v = store.get(k, null); if (v !== null) data[k] = v; });
    const now = new Date();
    const payload = { app: BACKUP_APP, version: 1, exportedAt: now.toISOString(), data };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `itn-backup-${fmtTime(now).slice(0, 10).replace(/-/g, '')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    store.set('backupAt', now.getTime());
    toast('备份文件已下载');
    renderBackup();
  }

  function applyImport() {
    if (!pendingImport) return;
    if (!confirm('确定用这份备份覆盖当前浏览器里的学习数据吗？此操作无法撤销。')) return;
    BACKUP_KEYS.forEach(k => {
      if (k in pendingImport) store.set(k, pendingImport[k]);
      else { try { localStorage.removeItem('itn:' + k); } catch (e) { /* ignore */ } }
    });
    pendingImport = null;
    sessionStorage.setItem('itn:restored', '1');
    location.hash = '#/';
    location.reload(); // 重新读取所有数据
  }

  /* ================= 路由 ================= */
  function route() {
    stopSpeaking();
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const page = parts[0] || 'home';
    const arg = decodeURIComponent(parts[1] || '');
    if (page !== 'cards') fc = null;
    if (page === 'lesson' && arg) renderLesson(arg);
    else if (page === 'vocab') renderVocab();
    else if (page === 'glossary') renderGlossary(arg || 'all');
    else if (page === 'katakana') renderKatakana();
    else if (page === 'cards') renderCards(arg);
    else if (page === 'cheatsheet') renderCheatsheet();
    else if (page === 'keigo') renderKeigo();
    else if (page === 'templates') renderTemplates();
    else if (page === 'mistakes') renderMistakes();
    else if (page === 'backup') renderBackup();
    else { document.title = 'IT日本語 · 在日本 IT 现场用得上的日语'; renderHome(); }
    const navOf = { lesson: 'home', keigo: 'cheatsheet', templates: 'cheatsheet', katakana: 'cheatsheet', glossary: 'vocab' };
    document.querySelectorAll('[data-nav]').forEach(a => {
      a.classList.toggle('active', a.dataset.nav === (navOf[page] || page));
    });
    updateMistakeCount();
    window.scrollTo(0, 0);
  }

  /* ================= 事件 ================= */
  document.addEventListener('click', e => {
    const sayEl = e.target.closest('[data-say]');
    if (sayEl) { e.preventDefault(); speak(sayEl.dataset.say); return; }

    const el = e.target.closest('[data-action]');
    if (!el) return;
    const act = el.dataset.action;

    switch (act) {
      case 'toggle-setting':
        settings[el.dataset.key] = !settings[el.dataset.key];
        saveSettings(); applySettings();
        break;

      case 'cycle-theme':
        settings.theme = { auto: 'light', light: 'dark', dark: 'auto' }[settings.theme] || 'auto';
        saveSettings(); applySettings();
        break;

      case 'goto': {
        const t = document.getElementById(el.dataset.target);
        if (t) t.scrollIntoView({ behavior: 'smooth' });
        break;
      }

      case 'tab': {
        const sec = el.closest('.block');
        sec.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b === el));
        sec.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== el.dataset.i));
        stopSpeaking();
        break;
      }

      case 'play-all': {
        const panel = el.closest('[data-panel]');
        if (panel.dataset.playing) {
          stopSpeaking(); delete panel.dataset.playing;
          el.innerHTML = ICON.play + '播放整段';
          break;
        }
        const lis = Array.from(panel.querySelectorAll('.line'));
        const texts = lis.map(li => li.querySelector('[data-say]').dataset.say);
        panel.dataset.playing = '1';
        el.innerHTML = ICON.stop + '停止';
        speak(texts, lis, () => { delete panel.dataset.playing; el.innerHTML = ICON.play + '播放整段'; });
        break;
      }

      case 'reg-filter': {
        const wrap = el.parentElement;
        wrap.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === el));
        wrap.nextElementSibling.dataset.show = el.dataset.show;
        break;
      }

      case 'star': {
        const id = el.dataset.id;
        if (starred[id]) delete starred[id]; else starred[id] = true;
        store.set('starred', starred);
        document.querySelectorAll(`[data-action="star"][data-id="${CSS.escape(id)}"]`).forEach(b => b.classList.toggle('starred', !!starred[id]));
        toast(starred[id] ? '已加入单词本' : '已从单词本移除', 1500);
        break;
      }

      case 'opt': {
        const i = +el.dataset.q;
        if (!ex || ex.results[i] !== null) break;
        const q = currentExercises()[i];
        const ok = +el.dataset.o === q.answer;
        const box = el.closest('.opts');
        box.querySelectorAll('.opt').forEach((b, k) => {
          b.disabled = true;
          if (k === q.answer) b.classList.add('correct');
        });
        if (!ok) el.classList.add('wrong');
        showFeedback(i, ok, q);
        if (q.type === 'listen' && !ok) speak(q.say);
        finishExercise(i, ok);
        break;
      }

      case 'pick':
      case 'unpick': {
        const i = +el.dataset.q, k = +el.dataset.k;
        const st = ex.order[i];
        if (act === 'pick') st.picked.push(k); else st.picked = st.picked.filter(x => x !== k);
        document.querySelector(`[data-order="${i}"]`).innerHTML = orderInner(currentExercises()[i], i);
        break;
      }

      case 'reset-order': {
        const i = +el.dataset.q;
        ex.order[i].picked = [];
        document.querySelector(`[data-order="${i}"]`).innerHTML = orderInner(currentExercises()[i], i);
        break;
      }

      case 'check-order': {
        const i = +el.dataset.q;
        const q = currentExercises()[i];
        const st = ex.order[i];
        const ok = st.picked.map(k => plain(q.parts[k])).join('') === q.parts.map(plain).join('');
        ex.results[i] = ok; // 先锁定再重绘
        document.querySelector(`[data-order="${i}"]`).innerHTML = orderInner(q, i);
        ex.results[i] = null;
        showFeedback(i, ok, q, ja(q.parts.join('')));
        speak(q.parts.join(''));
        finishExercise(i, ok);
        break;
      }

      case 'redo':
        if (ex.mode === 'review') { renderMistakes(); window.scrollTo(0, 0); break; }
        renderLesson(ex.id);
        document.getElementById('sec-exercises').scrollIntoView();
        break;

      case 'clear-mistakes':
        if (!confirm('确定要清空错题本吗？')) break;
        Object.keys(mistakes).forEach(k => delete mistakes[k]);
        store.set('mistakes', mistakes);
        renderMistakes(); updateMistakeCount();
        toast('错题本已清空');
        break;

      case 'backup-export': exportBackup(); break;
      case 'backup-import': applyImport(); break;
      case 'backup-cancel':
        pendingImport = null;
        document.getElementById('bk-preview').innerHTML = '';
        break;

      case 'tpl-cat':
        tplCat = el.dataset.cat;
        el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === el));
        drawTemplates();
        break;

      case 'gl-cat':
        glCat = el.dataset.cat;
        // 只改地址不触发重新渲染，保留搜索框内容
        history.replaceState(null, '', '#/glossary' + (glCat === 'all' ? '' : '/' + glCat));
        drawGlossary();
        break;

      case 'copy-tpl': {
        const t = ITN.templates.find(x => x.id === el.dataset.id);
        copyText(tplText(t))
          .then(() => {
            toast('已复制。粘贴后，把【】里的内容换成实际信息');
            el.textContent = '✓ 已复制';
            setTimeout(() => { el.textContent = '复制'; }, 1800);
          })
          .catch(() => toast('复制失败，请手动选中文字复制'));
        break;
      }

      case 'toggle-done': {
        const id = el.dataset.id;
        const p = progress[id] = progress[id] || {};
        p.done = !p.done;
        saveProgress();
        toast(p.done ? `${id} 已完成！` : `已取消 ${id} 的完成标记`);
        const y = window.scrollY;
        renderLesson(id);
        window.scrollTo(0, y);
        break;
      }

      case 'flip': flipCard(); break;
      case 'card-again': gradeCard(false); break;
      case 'card-known': gradeCard(true); break;
      case 'card-reverse':
        settings.cardReverse = el.checked; saveSettings();
        if (fc) { fc.flipped = false; drawCard(); }
        break;
      case 'restart-cards':
        if (location.hash === '#/cards/' + fc.arg) { e.preventDefault(); renderCards(fc.arg); }
        break;
    }
  });

  document.addEventListener('keydown', e => {
    if (!fc || e.target.matches('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const onCard = e.target === document.body || e.target.matches('.flashcard, main');
    if ((e.key === ' ' || e.key === 'Enter') && onCard) { e.preventDefault(); flipCard(); }
    else if (e.key === '1') gradeCard(false);
    else if (e.key === '2') gradeCard(true);
  });

  // 记录页头实际高度，供吸顶的本课目录使用（手机上页头会换行变高）
  const header = document.querySelector('.site-header');
  const syncHeader = () => document.documentElement.style.setProperty('--hh', header.offsetHeight + 'px');
  if ('ResizeObserver' in window) new ResizeObserver(syncHeader).observe(header);
  syncHeader();

  window.addEventListener('hashchange', route);
  applySettings();
  route();
  if (sessionStorage.getItem('itn:restored')) {
    sessionStorage.removeItem('itn:restored');
    toast('学习数据已从备份恢复');
  }
})();
