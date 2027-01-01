(function (window) {
  'use strict';
  // Scene artwork is optional: failures must never hold up a question or save.
  // Probe only the selected, actually displayed scene, not the whole catalogue.
  const ROOTS = '#herbalistBackdrop,#observatoryBackdrop,.story-scene,.story-dune,.story-ice,.story-armor,.story-rose,.story-bagua,.story-elves,.story-seed,.story-enchantment,.story-sky-summons';
  const RETRY_KEY = '__hanzi_art_retry';
  const URLS = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi;
  function create({ document: doc, onRetry, onRecovered, getSources } = {}) {
    const view = doc?.defaultView || window;
    if (!doc?.body || !view.getComputedStyle || !view.Image) return { show() {}, retry() {} };
    const notice = doc.createElement('div');
    notice.className = 'herb-art-status'; notice.hidden = true;
    notice.setAttribute('role', 'status');
    notice.innerHTML = '<span></span><button type="button">重新加载画面</button>';
    doc.body.appendChild(notice);
    const label = notice.querySelector('span'), button = notice.querySelector('button');
    let stage = '', epoch = 0, attempt = 0, active = [], timer, retryTimer, disposed = false;
    let targets = [], pending = 0, failed = 0, rootCount = 0, slow = false;
    const ready = new Set(), deadlines = new Set();
    function canonical(value) {
      if (typeof value !== 'string' || !value.trim() || value.trim().startsWith('#')) return null;
      try {
        const url = new view.URL(value, doc.baseURI);
        if (!['http:', 'https:'].includes(url.protocol) || url.origin !== new view.URL(doc.baseURI).origin) return null;
        if (url.hash && url.pathname === new view.URL(doc.baseURI).pathname) return null;
        url.searchParams.delete(RETRY_KEY); return url.href;
      } catch (_) { return null; }
    }
    function extract(value) {
      return Array.from(String(value || '').matchAll(URLS), match => match[1] ?? match[2] ?? match[3]).filter(Boolean);
    }
    function collect() {
      const found = new Set();
      function add(value) { const url = canonical(value); if (url) found.add(url); }
      function walk(node, root = false) {
        const style = view.getComputedStyle(node);
        // Failed <img> nodes are intentionally hidden by their module. Keep
        // their URLs so the same node can recover when its retry succeeds.
        if (!root && style.display === 'none') {
          if (node.matches('img')) add(node.getAttribute('src'));
          if (node.matches('image')) add(node.getAttribute('href') || node.getAttribute('xlink:href'));
          return;
        }
        if (node.matches('img')) add(node.getAttribute('src'));
        if (node.matches('image')) add(node.getAttribute('href') || node.getAttribute('xlink:href'));
        for (const pseudo of [null, '::before', '::after']) {
          const paint = pseudo ? view.getComputedStyle(node, pseudo) : style;
          extract(paint.backgroundImage).forEach(add);
          extract(paint.maskImage || paint.webkitMaskImage).forEach(add);
        }
        Array.from(node.children).forEach(child => walk(child));
      }
      const roots = Array.from(doc.querySelectorAll(ROOTS)).filter(root => !root.hidden && view.getComputedStyle(root).display !== 'none');
      rootCount = roots.length; roots.forEach(root => walk(root, true));
      try { Array.from(getSources?.(stage) || []).forEach(add); } catch (_) {}
      return Array.from(found);
    }
    function replaceValue(value, source, replacement) {
      return value.replace(URLS, (match, a, b, c) => canonical(a ?? b ?? c) === source ? 'url("' + replacement + '")' : match);
    }
    function replaceStyle(style, source, replacement) {
      Array.from(style).forEach(name => {
        const value = style.getPropertyValue(name), next = replaceValue(value, source, replacement);
        if (value !== next) style.setProperty(name, next, style.getPropertyPriority(name));
      });
    }
    function replaceReferences(source, replacement) {
      // Rewrite only this exact image URL. Keep background position, masks,
      // responsive rules and dynamic custom properties in their original rules.
      function rules(list) { Array.from(list || []).forEach(rule => {
        if (rule.style) replaceStyle(rule.style, source, replacement);
        if (rule.cssRules) rules(rule.cssRules);
      }); }
      Array.from(doc.styleSheets).forEach(sheet => { try { rules(sheet.cssRules); } catch (_) {} });
      Array.from(doc.querySelectorAll('[style]')).forEach(node => replaceStyle(node.style, source, replacement));
      Array.from(doc.querySelectorAll('img,image')).forEach(node => {
        const name = node.matches('img') ? 'src' : node.hasAttribute('href') ? 'href' : 'xlink:href';
        const current = node.getAttribute(name);
        if (canonical(current) === source && (current !== replacement || (node.matches('img') && node.complete && !node.naturalWidth))) node.setAttribute(name, replacement);
      });
      try { onRecovered?.(source, replacement); } catch (_) {}
    }
    function clear() {
      epoch++; view.clearTimeout(timer); view.clearTimeout(retryTimer);
      deadlines.forEach(id => view.clearTimeout(id)); deadlines.clear();
      active.forEach(image => { image.onload = image.onerror = null; image.removeAttribute('src'); });
      active = [];
    }
    function state() {
      notice.dataset.state = failed ? 'error' : pending ? slow ? 'slow' : 'loading' : 'ready';
      notice.dataset.stage = stage;
      if (!pending && !failed) { notice.hidden = true; return; }
      label.textContent = failed ? '画面暂未加载，可以继续写字。' : slow ? '画面加载较慢，可以继续写字或重试。' : '正在加载画面，可以先写字。';
      button.hidden = !(failed || slow); button.disabled = false;
      if (failed || slow) notice.hidden = false;
    }
    function run() {
      clear(); const token = epoch;
      failed = 0; slow = false; targets = collect();
      if (!rootCount) failed = 1;
      const queue = targets.filter(source => !ready.has(source)); pending = queue.length;
      state();
      if (!pending && failed && attempt < 2) retryTimer = view.setTimeout(retry, 1200 * (attempt + 1));
      timer = view.setTimeout(() => {
        if (token !== epoch || !pending) return;
        slow = true; state();
      }, 8000);
      let running = 0;
      function pump() {
        if (disposed || token !== epoch) return;
        while (running < 3 && queue.length) {
          const source = queue.shift(), image = new view.Image(); active.push(image); running++;
          let settled = false;
          const deadline = view.setTimeout(() => done(false), 18000); deadlines.add(deadline);
          function done(ok) {
            if (settled) return; settled = true; view.clearTimeout(deadline); deadlines.delete(deadline);
            image.onload = image.onerror = null;
            if (disposed || token !== epoch) return;
            running--; pending--; if (!ok) failed++;
            else {
              ready.add(source);
              replaceReferences(source, image.src);
            }
            state(); pump();
            if (!pending && failed && attempt < 2) retryTimer = view.setTimeout(retry, 1200 * (attempt + 1));
          }
          image.onload = () => {
            if (!image.naturalWidth) return done(false);
            if (typeof image.decode === 'function') {
              try { Promise.resolve(image.decode()).then(() => done(true), () => done(false)); }
              catch (_) { done(false); }
            } else done(true);
          };
          image.onerror = () => done(false);
          const url = new view.URL(source);
          if (attempt) url.searchParams.set(RETRY_KEY, Date.now() + '-' + attempt);
          image.src = url.href;
        }
      }
      pump();
    }
    function retry() {
      if (disposed || !stage) return;
      attempt++; notice.hidden = false;
      try { onRetry?.(); } catch (_) {}
      run();
    }
    function show(nextStage, force = false) {
      if (disposed) return;
      if (!force && nextStage === stage) {
        // Endings can reveal another painted layer without changing stage.
        // Add those images without repeatedly cancelling an unchanged request.
        if (collect().some(source => !targets.includes(source))) run();
        return;
      }
      stage = nextStage; attempt = 0; ready.clear(); notice.hidden = true; run();
    }
    function resume() { if (!doc.hidden && (failed || pending)) retry(); }
    button.addEventListener('click', retry);
    view.addEventListener('online', resume);
    doc.addEventListener('visibilitychange', resume);
    return { show, retry, dispose() {
      disposed = true; clear(); notice.remove();
      view.removeEventListener('online', resume); doc.removeEventListener('visibilitychange', resume);
    } };
  }
  window.HanziSceneArtLoader = Object.freeze({ create });
})(window);
