(() => {
  if (!/^(www\.)?x\.com$/.test(location.hostname)) return;

  // X 会按窗口宽度和账号把部分入口收到 More 中。
  const items = [
    ['Home', ['/home'], 'M3 10l9-7 9 7v11h-6v-7H9v7H3z'],
    ['Search', ['/explore', '/search'], 'M17 17l5 5M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0'],
    ['Notifications', ['/notifications'], 'M4 18h16l-2-4V9a6 6 0 0 0-12 0v5zM10 21h4'],
    ['Chat', ['/i/chat', '/messages'], 'M3 4h18v14H9l-6 4z'],
    ['Bookmarks', ['/i/bookmarks', '/bookmarks'], 'M5 3h14v18l-7-5-7 5z'],
    ['Lists', ['/i/lists'], 'M4 3h16v18H4zM8 8h8M8 12h8M8 16h5'],
  ];

  function update() {
    const nav = document.querySelector('nav:has(a[href="/home"]):has(a[href="/notifications"])');
    if (!nav) return;
    nav.dataset.pakeNav = '';
    const links = [...nav.querySelectorAll('a[href]:not([data-pake-link])')];
    const profile = nav.querySelector('a[aria-label="Profile"], a[aria-label="个人资料"], a[data-testid="AppTabBar_Profile_Link"]');
    items.forEach(([name, paths, icon], index) => {
      const native = links.find(a => paths.includes(a.pathname) ||
        (name === 'Lists' && /^\/[^/]+\/lists$/.test(a.pathname)));
      let item = nav.querySelector(`[data-pake-link="${name}"]`);
      if (native) {
        item?.remove();
        item = native;
        while (item.parentElement !== nav) item = item.parentElement;
      } else if (!item) {
        item = document.createElement('a');
        item.dataset.pakeLink = name;
        item.title = name;
        item.setAttribute('aria-label', name);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        svg.setAttribute('viewBox', '0 0 24 24');
        path.setAttribute('d', icon);
        svg.append(path);
        const label = document.createElement('span');
        label.textContent = name;
        item.append(svg, label);
        nav.append(item);
      }
      if (!native) {
        item.href = name === 'Lists' && profile ? profile.pathname + '/lists' : paths[0];
      }
      item.dataset.pakeItem = name;
      item.style.order = index;
    });
  }

  // 新版 X 把广告来源放在外链里。只检查来源标签，避免匹配正文。
  const rowSelector = 'main li[data-index]';
  function checkAd(row) {
    const ad = [...row.querySelectorAll('a[target="_blank"] > div')].some(label =>
      /^(Ad from\s+|广告来自|廣告來自)/i.test(label.textContent.trim()));
    row.toggleAttribute('data-pake-ad', ad);
  }

  // 在 X 的快捷键处理前移动焦点，避免一次按键跳两帖。
  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (!['j', 'k'].includes(key) || event.metaKey || event.ctrlKey || event.altKey ||
        event.isComposing || event.target.isContentEditable ||
        event.target.closest?.('input, textarea, select, [role="textbox"], [role="combobox"]') ||
        [...document.querySelectorAll('[role="dialog"], [role="menu"]')].some(el => el.getClientRects().length)) return;

    const posts = [...document.querySelectorAll(
      'main [role="article"][data-navigation-stop], main article[data-testid="tweet"]'
    )].filter(post => post.getClientRects().length && !post.closest('[data-pake-ad]'));
    if (!posts.length) return;

    const header = document.querySelector('main header');
    const top = Math.max(0, header?.getBoundingClientRect().bottom || 0) + 8;
    let index = posts.findIndex(post => post.contains(document.activeElement) &&
      post.getBoundingClientRect().bottom > top && post.getBoundingClientRect().top < innerHeight);
    if (index < 0) {
      index = posts.findIndex(post => post.getBoundingClientRect().bottom > top);
      if (index < 0) return;
    }

    const next = posts[index + (key === 'j' ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!next.hasAttribute('tabindex')) next.tabIndex = -1;
    next.focus({ preventScroll: true });
    window.scrollBy({ top: next.getBoundingClientRect().top - top, behavior: 'instant' });
  }, true);

  const observer = new MutationObserver(records => {
    const rows = new Set();
    for (const record of records) {
      const target = record.type === 'characterData' ? record.target.parentElement : record.target;
      const row = target?.closest?.(rowSelector);
      if (row) {
        rows.add(row);
        continue;
      }
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(rowSelector)) rows.add(node);
        else node.querySelectorAll(rowSelector).forEach(item => rows.add(item));
      }
    }
    rows.forEach(checkAd);
    if (records.some(r => r.target.closest?.('nav') ||
      [...r.addedNodes].some(n => n.nodeType === 1 &&
        (n.matches('nav') || n.querySelector('nav'))))) update();
  });
  observer.observe(document, { childList: true, characterData: true, subtree: true });
  document.querySelectorAll(rowSelector).forEach(checkAd);
  update();
})();
