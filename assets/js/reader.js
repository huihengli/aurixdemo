/* Aurix 金枢 · 文档阅读器交互 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var body = $('.doc-body');
  var root = document.documentElement;

  /* ---------- 提示 ---------- */
  var toastEl = $('.toast'), toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 1600);
  }
  function copyText(t) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
    var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta); return Promise.resolve();
  }

  /* ---------- 深浅色（仅文档页） ---------- */
  $('.theme-toggle').addEventListener('click', function () {
    function apply() {
      var dark = root.classList.toggle('theme-dark');
      root.classList.add('theme-switched');
      localStorage.setItem('aurix-doc-theme', dark ? 'dark' : 'light');
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }
    if (document.startViewTransition) { document.startViewTransition(apply); return; }
    // 不支持 View Transitions 的浏览器：临时给所有元素加颜色过渡
    root.classList.add('theme-anim'); apply();
    setTimeout(function () { root.classList.remove('theme-anim'); }, 480);
  });

  /* ---------- 字号 ---------- */
  $$('[data-font]').forEach(function (b) {
    b.addEventListener('click', function () {
      var cur = parseFloat(getComputedStyle(root).getPropertyValue('--doc-scale')) || 1;
      var v = Math.min(1.3, Math.max(0.85, +(cur + 0.05 * +b.dataset.font).toFixed(2)));
      root.style.setProperty('--doc-scale', v); localStorage.setItem('aurix-font', v);
    });
  });

  /* ---------- 移动端抽屉 ---------- */
  var navToggle = $('.nav-toggle'), scrim = $('.scrim');
  navToggle.addEventListener('click', function () { document.body.classList.toggle('nav-open'); });
  scrim.addEventListener('click', function () { document.body.classList.remove('nav-open'); });

  /* ---------- 目录 ---------- */
  var tocLinks = $$('.toc a[data-target]');
  var linkById = {};
  tocLinks.forEach(function (a) { linkById[a.dataset.target] = a; });
  $$('.toc-toggle').forEach(function (b) {
    b.addEventListener('click', function () { b.closest('.toc-ch').classList.toggle('open'); });
  });
  var allOpen = false;
  $('.toc-all').addEventListener('click', function () {
    allOpen = !allOpen;
    $$('.toc-ch, .toc-sec').forEach(function (li) { li.classList.toggle('open', allOpen); });
    this.textContent = allOpen ? '全部收起' : '全部展开';
  });
  $('.toc').addEventListener('click', function (e) {
    if (e.target.closest('a')) document.body.classList.remove('nav-open');
  });

  var heads = $$('.doc-body h2[id], .doc-body h3[id], .doc-body h4[id]').filter(function (h) { return linkById[h.id]; });
  var activeLink = null;
  function setActive(id) {
    var a = linkById[id];
    if (!a || a === activeLink) return;
    if (activeLink) activeLink.classList.remove('active');
    activeLink = a; a.classList.add('active');
    if (!allOpen) {
      $$('.toc-ch.open, .toc-sec.open').forEach(function (li) { if (!li.contains(a)) li.classList.remove('open'); });
    }
    var li = a.closest('.toc-ch'); if (li) li.classList.add('open');
    var sec = a.closest('.toc-sec'); if (sec) sec.classList.add('open');
    var sb = $('.sidebar'), r = a.getBoundingClientRect(), sr = sb.getBoundingClientRect();
    if (r.top < sr.top + 80 || r.bottom > sr.bottom - 40) sb.scrollTop += r.top - sr.top - sr.height / 3;
  }

  /* ---------- 滚动：进度、当前章节、回到顶部 ---------- */
  var bar = $('.progress-bar'), toTop = $('.to-top'), ticking = false;
  function onScroll() {
    ticking = false;
    var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
    bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
    toTop.classList.toggle('show', h.scrollTop > 800);
    var line = Math.min(220, window.innerHeight * 0.28), cur = null;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].getBoundingClientRect().top - line <= 0) cur = heads[i]; else break;
    }
    if (cur) setActive(cur.id);
    else if (heads[0]) { if (activeLink) activeLink.classList.remove('active'); activeLink = null; }
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  toTop.addEventListener('click', function () { window.scrollTo({ top: 0 }); });

  /* ---------- 锚点跳转高亮 ---------- */
  function flashTarget(el) {
    if (!el) return;
    var t = el.classList.contains('anchor') ? (el.closest('li,tr,p,.riskcard,figure') || el.parentElement) : el;
    expandFor(t);
    t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
  }
  function targetOf(hash) {
    if (!hash || hash.length < 2) return null;
    try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch (e) { return null; }
  }
  window.addEventListener('hashchange', function () { flashTarget(targetOf(location.hash)); });
  if (location.hash) setTimeout(function () {
    var t = targetOf(location.hash);
    if (t) { expandFor(t); t.scrollIntoView(); flashTarget(t); }
  }, 60);

  $$('.hlink').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var url = location.href.split('#')[0] + a.getAttribute('href');
      history.replaceState(null, '', a.getAttribute('href'));
      copyText(url).then(function () { toast('已复制本节链接'); });
    });
  });

  /* ---------- 代码复制 ---------- */
  $$('.copy-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var code = b.closest('.code').querySelector('pre').innerText.replace(/\n$/, '');
      copyText(code).then(function () { b.textContent = '已复制'; setTimeout(function () { b.textContent = '复制'; }, 1400); });
    });
  });

  /* ---------- 风险卡折叠 ---------- */
  $$('.rc-head').forEach(function (h) {
    h.addEventListener('click', function (e) { if (!e.target.closest('a')) h.parentElement.classList.toggle('folded'); });
  });

  /* ---------- 表格：长表折叠、筛选、排序 ---------- */
  var COLLAPSE_AT = 16, SHOW = 10;
  $$('.table-wrap').forEach(function (wrap) {
    var table = wrap.querySelector('table'), tb = table.tBodies[0];
    if (!tb) return;
    var rows = Array.prototype.slice.call(tb.rows);
    if (rows.length >= 12) {
      var tools = document.createElement('div');
      tools.className = 'table-tools';
      tools.innerHTML = '<input type="search" placeholder="筛选本表…" aria-label="筛选本表"><span class="tt-count">' + rows.length + ' 行</span>';
      wrap.insertBefore(tools, table);
      var inp = tools.querySelector('input'), cnt = tools.querySelector('.tt-count');
      inp.addEventListener('input', function () {
        var q = inp.value.trim().toLowerCase(), n = 0;
        if (q) expandTable(wrap);
        rows.forEach(function (r) {
          var ok = !q || r.textContent.toLowerCase().indexOf(q) >= 0;
          r.style.display = ok ? '' : 'none'; if (ok) n++;
        });
        cnt.textContent = q ? ('匹配 ' + n + ' / ' + rows.length + ' 行') : (rows.length + ' 行');
      });
    }
    if (rows.length > COLLAPSE_AT) {
      rows.slice(SHOW).forEach(function (r) { r.classList.add('collapsed-row'); });
      var more = document.createElement('div');
      more.className = 'table-more';
      more.innerHTML = '<button type="button">展开其余 ' + (rows.length - SHOW) + ' 行</button>';
      wrap.appendChild(more);
      more.querySelector('button').addEventListener('click', function () { expandTable(wrap); });
    }
    // 排序：仅对单行表头、无合并单元格的表
    var thead = table.tHead;
    if (thead && thead.rows.length === 1 && !table.querySelector('[colspan]') && rows.length > 3) {
      Array.prototype.forEach.call(thead.rows[0].cells, function (th, ci) {
        th.classList.add('sortable'); th.title = '点击排序';
        th.addEventListener('click', function () {
          var dir = th.classList.contains('asc') ? -1 : 1;
          Array.prototype.forEach.call(thead.rows[0].cells, function (o) { o.classList.remove('asc', 'desc'); });
          th.classList.add(dir === 1 ? 'asc' : 'desc');
          expandTable(wrap);
          var keyed = rows.map(function (r, i) {
            var t = (r.cells[ci] ? r.cells[ci].textContent : '').trim();
            var m = t.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
            return { r: r, i: i, t: t, n: m && /^[\s\-—–\d.,%/()（）a-z元秒s]*$/i.test(t.split(/[（(]/)[0]) ? parseFloat(m[0]) : null };
          });
          var numeric = keyed.filter(function (k) { return k.n !== null; }).length >= keyed.length * 0.6;
          keyed.sort(function (a, b) {
            if (numeric) {
              if (a.n === null) return 1; if (b.n === null) return -1;
              return (a.n - b.n) * dir || a.i - b.i;
            }
            return a.t.localeCompare(b.t, 'zh-CN') * dir || a.i - b.i;
          });
          keyed.forEach(function (k) { tb.appendChild(k.r); });
        });
      });
    }
  });
  function expandTable(wrap) {
    $$('.collapsed-row', wrap).forEach(function (r) { r.classList.remove('collapsed-row'); });
    var m = wrap.querySelector('.table-more'); if (m) m.remove();
  }
  function expandFor(el) {
    if (!el) return;
    var w = el.closest && el.closest('.table-wrap'); if (w) expandTable(w);
    var rc = el.closest && el.closest('.riskcard'); if (rc) rc.classList.remove('folded');
  }

  /* ---------- 图片放大 ---------- */
  var lb = $('.lightbox'), lbImg = $('.lb-stage img', lb), stage = $('.lb-stage', lb), lbCap = $('.lb-cap', lb);
  var z = { s: 1, x: 0, y: 0, fit: 1 };
  function apply() { lbImg.style.transform = 'translate(' + z.x + 'px,' + z.y + 'px) scale(' + z.s + ')'; }
  function fit() {
    var W = stage.clientWidth, H = stage.clientHeight, w = lbImg.naturalWidth || 1000, h = lbImg.naturalHeight || 800;
    lbImg.style.width = w + 'px'; lbImg.style.height = h + 'px';
    z.fit = z.s = Math.min((W - 60) / w, (H - 40) / h, 3);
    z.x = (W - w * z.s) / 2; z.y = (H - h * z.s) / 2; apply();
  }
  function zoomAt(f, cx, cy) {
    var ns = Math.min(12, Math.max(z.fit * 0.5, z.s * f));
    z.x = cx - (cx - z.x) * ns / z.s; z.y = cy - (cy - z.y) * ns / z.s; z.s = ns; apply();
  }
  function openLb(img, cap) {
    lbImg.src = img.src; lbCap.innerHTML = cap || '';
    lb.hidden = false; document.body.style.overflow = 'hidden';
    if (lbImg.complete) fit(); else lbImg.onload = fit;
  }
  function closeLb() { lb.hidden = true; document.body.style.overflow = ''; }
  $$('.fig-zoom').forEach(function (b) {
    b.addEventListener('click', function () {
      var fc = b.parentElement.querySelector('figcaption');
      openLb(b.querySelector('img'), fc ? fc.innerHTML : '');
    });
  });
  stage.addEventListener('wheel', function (e) {
    e.preventDefault(); var r = stage.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  var drag = null;
  stage.addEventListener('pointerdown', function (e) { drag = { x: e.clientX - z.x, y: e.clientY - z.y }; stage.classList.add('dragging'); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', function (e) { if (drag) { z.x = e.clientX - drag.x; z.y = e.clientY - drag.y; apply(); } });
  stage.addEventListener('pointerup', function () { drag = null; stage.classList.remove('dragging'); });
  stage.addEventListener('dblclick', function (e) { var r = stage.getBoundingClientRect(); zoomAt(2, e.clientX - r.left, e.clientY - r.top); });
  $$('.lb-ctl button', lb).forEach(function (b) {
    b.addEventListener('click', function () {
      var W = stage.clientWidth / 2, H = stage.clientHeight / 2;
      if (b.dataset.z === 'in') zoomAt(1.3, W, H);
      else if (b.dataset.z === 'out') zoomAt(1 / 1.3, W, H);
      else if (b.dataset.z === 'reset') fit();
      else closeLb();
    });
  });
  window.addEventListener('resize', function () { if (!lb.hidden) fit(); });

  /* ---------- 悬停预览：交叉引用与脚注 ---------- */
  var pop = $('.popover'), popT, popFor = null;
  function textOf(el, n) { var t = (el.textContent || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function previewHTML(a) {
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) !== '#') return null;
    var t = targetOf(href); if (!t) return null;
    if (t.matches('li[id^="fn-"]')) return '<div class="pv-kind">注释</div>' + t.innerHTML;
    if (t.matches('h2,h3,h4')) {
      var next = t.nextElementSibling, snip = '';
      while (next && !snip) { if (!next.matches('h2,h3,h4,.chapter-break')) snip = textOf(next, 160); next = next.nextElementSibling; }
      return '<div class="pv-kind">章节</div><div class="pv-title">' + esc(textOf(t, 80).replace(/#$/, '')) + '</div>' + esc(snip);
    }
    if (t.matches('figure')) {
      var img = t.querySelector('img'), cap = t.querySelector('figcaption');
      return '<div class="pv-kind">插图</div><div class="pv-title">' + (cap ? cap.innerHTML : '') + '</div>' + (img ? '<img src="' + img.src + '" alt="">' : '');
    }
    if (t.matches('.riskcard')) {
      return '<div class="pv-kind">已知风险</div><div class="pv-title">' + esc(textOf(t.querySelector('.rc-head'), 80)) + '</div>' + esc(textOf(t.querySelector('.rc-body'), 220));
    }
    if (t.matches('.alg-title')) return '<div class="pv-kind">算法</div><div class="pv-title">' + esc(textOf(t, 120)) + '</div>';
    var host = t.closest('li,tr,p,.riskcard') || t.parentElement;
    return '<div class="pv-kind">引用</div>' + esc(textOf(host, 240));
  }
  function showPop(a) {
    var h = previewHTML(a); if (!h) return;
    pop.innerHTML = h; pop.hidden = false; popFor = a;
    var r = a.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.min(window.innerWidth - pw - 12, Math.max(12, r.left + r.width / 2 - pw / 2));
    var top = r.bottom + 8; if (top + ph > window.innerHeight - 10) top = r.top - ph - 8;
    pop.style.left = left + 'px'; pop.style.top = Math.max(8, top) + 'px';
  }
  function hidePop() { pop.hidden = true; popFor = null; }
  if (matchMedia('(hover: hover)').matches) {
    body.addEventListener('mouseover', function (e) {
      var a = e.target.closest('a.xref, sup.fnmark a');
      if (!a || a === popFor) return;
      clearTimeout(popT); popT = setTimeout(function () { showPop(a); }, 220);
    });
    body.addEventListener('mouseout', function (e) {
      var a = e.target.closest('a.xref, sup.fnmark a'); if (!a) return;
      clearTimeout(popT); popT = setTimeout(function () { if (!pop.matches(':hover')) hidePop(); }, 180);
    });
    pop.addEventListener('mouseleave', function () { popT = setTimeout(hidePop, 150); });
    pop.addEventListener('mouseenter', function () { clearTimeout(popT); });
  }
  window.addEventListener('scroll', function () { if (!pop.hidden) hidePop(); }, { passive: true });

  /* ---------- 全文搜索 ---------- */
  var input = $('.search-input'), results = $('.search-results');
  var index = null;
  function buildIndex() {
    index = [];
    var curHead = '', curId = '';
    var sel = ['h2[id]', 'h3[id]', 'h4[id]', 'h5', '> p', '> .code', '> .flow-v', '.callout-body > p', '.callout-body > .code',
      'li', 'tr', '.rc-head', '.rr', 'figcaption'].map(function (s) { return '.doc-body ' + s; }).join(',');
    $$(sel).forEach(function (el) {
      if (el.matches('h2,h3,h4') && el.id) { curHead = textOf(el, 60).replace(/#$/, ''); curId = el.id; }
      var text = el.matches('li') && el.querySelector('ul,ol') ? (el.firstChild ? el.firstChild.textContent : '') : el.textContent;
      if (el.matches('h2,h3,h4')) text = text.replace(/#$/, '');
      index.push({ el: el, text: text, head: curHead, hid: curId });
    });
  }
  function clearMarks() {
    $$('mark.hit', body).forEach(function (m) { var p = m.parentNode; p.replaceChild(document.createTextNode(m.textContent), m); p.normalize(); });
  }
  function markIn(el, q) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), nodes = [], n, ql = q.toLowerCase(), first = null;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var t = node.nodeValue, low = t.toLowerCase(), i = low.indexOf(ql);
      if (i < 0) return;
      var frag = document.createDocumentFragment(), last = 0;
      while (i >= 0) {
        frag.appendChild(document.createTextNode(t.slice(last, i)));
        var m = document.createElement('mark'); m.className = 'hit'; m.textContent = t.slice(i, i + q.length);
        frag.appendChild(m); if (!first) first = m;
        last = i + q.length; i = low.indexOf(ql, last);
      }
      frag.appendChild(document.createTextNode(t.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
    return first;
  }
  var lastQ = '', hits = [], kb = -1;
  function search(q) {
    q = q.trim();
    if (q === lastQ) return; lastQ = q;
    if (q.length < 1) { results.hidden = true; results.innerHTML = ''; clearMarks(); return; }
    if (!index) buildIndex();
    var ql = q.toLowerCase();
    hits = index.filter(function (it) { return it.text.toLowerCase().indexOf(ql) >= 0; });
    var total = 0;
    hits.forEach(function (h) { var t = h.text.toLowerCase(), i = -1; while ((i = t.indexOf(ql, i + 1)) >= 0) total++; });
    var html = '<div class="sr-count">' + (hits.length ? ('共 ' + total + ' 处，' + hits.length + ' 个段落') : '没有找到“' + esc(q) + '”') + '</div>';
    hits.slice(0, 80).forEach(function (h, k) {
      var t = h.text.replace(/\s+/g, ' '), i = t.toLowerCase().indexOf(ql), s = Math.max(0, i - 26);
      var snip = (s > 0 ? '…' : '') + esc(t.slice(s, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length, i + q.length + 50)) + '…';
      html += '<a href="#' + h.hid + '" data-k="' + k + '"><span class="sr-sec">' + esc(h.head || '正文') + '</span>' + snip + '</a>';
    });
    if (hits.length > 80) html += '<div class="sr-count">仅显示前 80 个段落，请输入更具体的关键词</div>';
    results.innerHTML = html; results.hidden = false; kb = -1;
  }
  function goHit(k) {
    var h = hits[k]; if (!h) return;
    clearMarks(); expandFor(h.el);
    var m = markIn(h.el, lastQ);
    (m || h.el).scrollIntoView({ block: 'center' });
    if (m) m.classList.add('cur');
    document.body.classList.remove('nav-open');
  }
  var st;
  input.addEventListener('input', function () { clearTimeout(st); st = setTimeout(function () { search(input.value); }, 120); });
  input.addEventListener('keydown', function (e) {
    var links = $$('a', results);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!links.length) return;
      kb = (kb + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
      links.forEach(function (l, i) { l.classList.toggle('kb', i === kb); });
      links[kb].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      search(input.value); goHit(kb >= 0 ? kb : 0);
    } else if (e.key === 'Escape') {
      input.value = ''; search(''); input.blur();
    }
  });
  results.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-k]'); if (!a) return;
    e.preventDefault(); goHit(+a.dataset.k);
  });
  function focusSearch() {
    if (window.innerWidth <= 900) document.body.classList.add('nav-open');
    input.focus(); input.select();
  }
  $('.search-open').addEventListener('click', focusSearch);
  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (e.key === 'Escape') { if (!lb.hidden) closeLb(); hidePop(); document.body.classList.remove('nav-open'); }
    if (tag === 'input' || tag === 'textarea') return;
    if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); focusSearch(); }
  });
})();
