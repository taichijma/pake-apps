(() => {
  if (!/(^|\.)bilibili\.com$/.test(location.hostname)) return;

  function cleanSearch(input) {
    if (input.placeholder !== '搜索') input.placeholder = '搜索';
    input.removeAttribute('title');
  }

  const feed = document.querySelector('.bili-feed4');
  if (feed) {
    let timeout;
    let openingCard;
    function reset() {
      clearTimeout(timeout);
      openingCard?.removeAttribute('data-pake-loading');
      openingCard = null;
      feed.removeAttribute('data-pake-opening');
    }
    feed.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.target.closest('.bili-watch-later--wrap, button, [role="button"]')) return;
      const link = event.target.closest('.bili-feed4-layout a[href]');
      if (!link || link.hostname !== 'www.bilibili.com' || !link.pathname.startsWith('/video/')) return;
      reset();
      openingCard = link.closest('.bili-video-card');
      openingCard?.setAttribute('data-pake-loading', '');
      feed.setAttribute('data-pake-opening', '');
      timeout = setTimeout(reset, 4000);
    }, true);
    window.addEventListener('pagehide', reset);
  }

  // 评论、楼中楼和输入框各自使用独立的 Shadow DOM。
  const comments = 'bili-comments, bili-comments-header-renderer, bili-comment-thread-renderer, bili-comment-renderer, bili-comment-replies-renderer, bili-comment-reply-renderer, bili-comment-box';
  const seen = new WeakSet();
  function watchComments(host) {
    const root = host.shadowRoot;
    if (!root || seen.has(root)) return;
    seen.add(root);
    const style = document.createElement('style');
    style.textContent = `
      #user-avatar { display: none !important }
      :host(bili-comment-renderer) #body,
      :host(bili-comment-reply-renderer) #body,
      :host(bili-comment-replies-renderer) #expander { padding-left: 0 !important }
      :host(bili-comment-thread-renderer) #div { margin-left: 0 !important }
    `;
    root.append(style);
    const scan = () => root.querySelectorAll(comments).forEach(watchComments);
    new MutationObserver(scan).observe(root, { childList: true, subtree: true });
    scan();
  }

  const initialized = new WeakSet();
  const tipped = new WeakSet();
  let tip, tipTimer;
  // 原站把操作提示挂在我们已隐藏的「更多」按钮上，会被定位到屏幕外，这里改为显示在目标上方。
  function showTip(text, target) {
    if (!text) return;
    tip ||= document.body.appendChild(document.createElement('div'));
    tip.className = 'pake-tip';
    const rect = target.getBoundingClientRect();
    tip.textContent = text;
    tip.style.left = rect.left + rect.width / 2 + 'px';
    tip.style.top = rect.top + 'px';
    tip.setAttribute('data-show', '');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => tip.removeAttribute('data-show'), 1200);
  }
  // B 站给播放器和主栏分别设置宽度，宽屏时两者相差一个侧栏。
  const layout = new ResizeObserver(([entry]) => {
    const column = entry.target.closest('.left-container');
    if (column && entry.contentRect.width) {
      column.style.width = entry.contentRect.width + 'px';
    }
  });
  let currentSwitch;
  const state = new MutationObserver(syncSwitch);
  function syncSwitch() {
    const button = document.getElementById('pake-danmaku');
    if (!button || !currentSwitch) return;
    const on = currentSwitch.checked;
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? '关闭弹幕' : '开启弹幕';
  }

  function setupPlayer() {
    const player = document.querySelector('#bilibili-player .bpx-player-container');
    if (!player) return;
    const wide = player.querySelector('.bpx-player-ctrl-wide');
    if (wide && player.dataset.screen && !initialized.has(player)) {
      initialized.add(player);
      layout.disconnect();
      layout.observe(player.closest('#bilibili-player'));
      if (player.dataset.screen === 'normal') wide.click();
    }

    const input = player.querySelector('.bpx-player-dm-switch input');
    const toolbar = document.querySelector('.video-toolbar-left-main');
    if (!toolbar || !input) return;
    if (currentSwitch !== input) {
      currentSwitch = input;
      state.disconnect();
      state.observe(input, { attributes: true, attributeFilter: ['aria-checked', 'checked'] });
    }
    if (!toolbar.querySelector('#pake-danmaku')) {
      const button = document.createElement('button');
      button.id = 'pake-danmaku';
      button.type = 'button';
      button.setAttribute('aria-label', '弹幕');
      for (const icon of ['on', 'off']) {
        const svg = player.querySelector('.bui-danmaku-switch-' + icon + ' svg');
        if (!svg) return;
        button.append(svg.cloneNode(true));
      }
      button.onclick = () => {
        currentSwitch.click();
        syncSwitch();
      };
      toolbar.append(button);
    }
    syncSwitch();
  }

  // 只处理新挂载的组件，忽略播放时不断滚动的弹幕。
  const targets = '.nav-search-input, bili-comments, .bpx-player-ctrl-wide, .bpx-player-dm-switch input, .video-toolbar-left-main, .right-entry__main, .video-info-container, .up-panel-container, .video-watchlater';
  function setup() {
    document.querySelectorAll('.nav-search-input').forEach(cleanSearch);
    document.querySelectorAll('bili-comments').forEach(watchComments);
    setupPlayer();
    // 移动原生组件，保留关注和稍后再看的事件与登录状态。
    const title = document.querySelector('.video-container-v1 .video-info-container');
    const up = document.querySelector('.video-container-v1 .right-container .up-panel-container');
    if (title && up && document.querySelector('#biliMainHeader[data-v-app] .right-entry__main')) title.append(up);
    const later = document.querySelector('.video-tool-more-dropdown .video-watchlater');
    const actions = document.querySelector('.video-toolbar-right');
    if (actions && later) actions.append(later);
    if (later && !tipped.has(later)) {
      tipped.add(later);
      later.__vue__?.$on('watchlaterCallback', text => showTip(text, later));
    }
  }
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target.matches('.nav-search-input')) cleanSearch(record.target);
        else if (record.target.matches('.bpx-player-container')) setupPlayer();
      } else if ([...record.addedNodes].some(node =>
        node.nodeType === 1 && (node.matches(targets) || node.querySelector(targets)))) {
        setup();
        break;
      }
    }
  }).observe(document, { childList: true, subtree: true, attributeFilter: ['placeholder', 'title', 'data-screen'] });
  setup();
})();
