// ==UserScript==
// @name         Xiaoheihe BBS Side Comments
// @name:zh-CN   小黑盒帖子右侧评论区
// @namespace    https://www.xiaoheihe.cn/
// @version      1.0.5
// @description  Put Xiaoheihe BBS comments in the native right sidebar so the article and comments can be read together.
// @description:zh-CN 将小黑盒帖子评论区放入原生右侧栏，正文与评论可同时阅读。
// @author       Codex
// @license      MIT
// @homepageURL  https://github.com/Water-W/xiaoheihe-side-comments
// @supportURL   https://github.com/Water-W/xiaoheihe-side-comments/issues
// @downloadURL  https://raw.githubusercontent.com/Water-W/xiaoheihe-side-comments/main/xiaoheihe-side-comments.user.js
// @updateURL    https://raw.githubusercontent.com/Water-W/xiaoheihe-side-comments/main/xiaoheihe-side-comments.user.js
// @match        *://www.xiaoheihe.cn/app/bbs/link*
// @match        *://xiaoheihe.cn/app/bbs/link*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const ACTIVE_CLASS = 'xh-side-comments-active';
  const HOST_CLASS = 'xh-side-comments-host';
  const PANEL_ID = 'xh-side-comments-panel';
  const VIEWPORT_CLASS = 'xh-side-comments__viewport';
  const STYLE_ID = 'xh-side-comments-style';

  // This is the breakpoint at which Xiaoheihe displays its native right sidebar.
  const MIN_ACTIVE_WIDTH = 1081;
  const LOG_PREFIX = '[xh-side-comments]';

  const selectors = {
    page: '#page-bbs-link',
    content: '#page-bbs-link > .content',
    main: '#page-bbs-link > .content > .list',
    sidebar: '#page-bbs-link > .content > .cpt-right-side.right',
    pageRoot: '.hb-bbs-link',
    scrollList: '.hb-cpt__scroll-list.hb-bbs-link__container',
    comment: '.link-comment',
    reply: '.link-reply.link-comment__reply',
  };

  const state = {
    routeKey: getRouteKey(),
    commentNode: null,
    commentMarker: null,
    replyNode: null,
    replyMarker: null,
    scheduled: false,
  };

  function addStyle() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
html.${ACTIVE_CLASS} {
  --xh-comments-width: clamp(356px, 30vw, 520px);
  --xh-content-gap: 16px;
  --xh-article-width: 660px;
  --xh-page-width: calc(var(--xh-article-width) + var(--xh-content-gap) + var(--xh-comments-width));
  --xh-panel-bg: #fff;
  --xh-panel-border: rgba(17, 24, 39, .09);
  --xh-panel-muted: #8a919f;
}

@media (min-width: ${MIN_ACTIVE_WIDTH}px) {
  /* Keep the site's 660px article and use the remaining space for comments. */
  html.${ACTIVE_CLASS} ${selectors.page} {
    width: min(var(--xh-page-width), calc(100vw - 24px)) !important;
    max-width: none !important;
  }

  html.${ACTIVE_CLASS} ${selectors.content} {
    display: flex !important;
    gap: var(--xh-content-gap) !important;
    width: 100% !important;
    max-width: none !important;
  }

  html.${ACTIVE_CLASS} ${selectors.main} {
    flex: 0 0 var(--xh-article-width) !important;
    width: var(--xh-article-width) !important;
    min-width: 0 !important;
  }

  html.${ACTIVE_CLASS} ${selectors.sidebar} {
    display: block !important;
    flex: 0 0 var(--xh-comments-width) !important;
    width: var(--xh-comments-width) !important;
    min-width: 0 !important;
    overflow: hidden !important;
  }

  /* Related communities/articles are injected asynchronously with varying classes. */
  html.${ACTIVE_CLASS} .${HOST_CLASS} > * {
    display: none !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} {
    position: fixed !important;
    top: 80px !important;
    right: max(12px, calc((100% - var(--xh-page-width)) / 2)) !important;
    bottom: 16px !important;
    z-index: 900 !important;
    display: flex !important;
    flex-direction: column !important;
    width: var(--xh-comments-width) !important;
    height: auto !important;
    min-height: 0 !important;
    overflow: visible !important;
    box-sizing: border-box !important;
    color: #1f2329 !important;
    background: var(--xh-panel-bg) !important;
    border: 1px solid var(--xh-panel-border) !important;
    border-radius: 10px !important;
    box-shadow: 0 8px 28px rgba(17, 24, 39, .08) !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .xh-side-comments__toolbar {
    display: flex !important;
    flex: 0 0 44px !important;
    align-items: center !important;
    gap: 8px !important;
    min-width: 0 !important;
    padding: 0 12px 0 16px !important;
    box-sizing: border-box !important;
    border-bottom: 1px solid var(--xh-panel-border) !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .xh-side-comments__title {
    overflow: hidden !important;
    font-size: 15px !important;
    font-weight: 600 !important;
    line-height: 1 !important;
    white-space: nowrap !important;
    text-overflow: ellipsis !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .xh-side-comments__hint {
    min-width: 0 !important;
    overflow: hidden !important;
    color: var(--xh-panel-muted) !important;
    font-size: 12px !important;
    line-height: 1 !important;
    white-space: nowrap !important;
    text-overflow: ellipsis !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .xh-side-comments__top {
    display: grid !important;
    flex: 0 0 28px !important;
    place-items: center !important;
    width: 28px !important;
    height: 28px !important;
    margin-left: auto !important;
    padding: 0 !important;
    color: #5f6673 !important;
    font: 600 16px/1 system-ui, sans-serif !important;
    cursor: pointer !important;
    background: #f4f5f7 !important;
    border: 0 !important;
    border-radius: 7px !important;
    transition: background-color .15s ease, color .15s ease !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .xh-side-comments__top:hover {
    color: #1f2329 !important;
    background: #e9ebef !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .${VIEWPORT_CLASS} {
    position: relative !important;
    isolation: isolate !important;
    flex: 1 1 auto !important;
    min-height: 0 !important;
    overflow-x: hidden !important;
    overflow-y: auto !important;
    overscroll-behavior: contain !important;
    scrollbar-gutter: stable !important;
    scrollbar-width: thin !important;
    scrollbar-color: rgba(95, 102, 115, .45) transparent !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .${VIEWPORT_CLASS}::-webkit-scrollbar {
    width: 8px !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .${VIEWPORT_CLASS}::-webkit-scrollbar-thumb {
    background: rgba(95, 102, 115, .32) !important;
    background-clip: padding-box !important;
    border: 2px solid transparent !important;
    border-radius: 999px !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .${VIEWPORT_CLASS} > .link-comment {
    width: 100% !important;
    min-width: 0 !important;
    max-width: none !important;
    margin: 0 !important;
    box-sizing: border-box !important;
    overflow: visible !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .comment__comment-header {
    position: sticky !important;
    top: 0 !important;
    z-index: 100 !important;
    isolation: isolate !important;
    overflow: hidden !important;
    background: var(--xh-panel-bg) !important;
    box-shadow: 0 1px 0 var(--xh-panel-border) !important;
  }

  /* Replies contain position: relative / z-index: 10 nodes. Keep their whole
     list in a lower stacking context so they cannot paint over the sticky tab. */
  html.${ACTIVE_CLASS} #${PANEL_ID} .link-comment__list {
    position: relative !important;
    z-index: 1 !important;
    padding-left: 16px !important;
    box-sizing: border-box !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} > .link-reply.link-comment__reply {
    position: static !important;
    z-index: 4 !important;
    flex: 0 0 auto !important;
    width: 100% !important;
    min-width: 0 !important;
    max-width: none !important;
    max-height: 45% !important;
    margin: 0 !important;
    padding: 8px !important;
    overflow: auto !important;
    box-sizing: border-box !important;
    background: var(--xh-panel-bg) !important;
    border: 0 !important;
    border-top: 1px solid var(--xh-panel-border) !important;
    border-radius: 0 0 10px 10px !important;
    box-shadow: 0 -5px 18px rgba(17, 24, 39, .04) !important;
  }

  html.${ACTIVE_CLASS} #${PANEL_ID} .link-reply__main-box,
  html.${ACTIVE_CLASS} #${PANEL_ID} .link-reply__input-wrapper {
    width: 100% !important;
    min-width: 0 !important;
    max-width: none !important;
    box-sizing: border-box !important;
  }
}

@media (max-width: ${MIN_ACTIVE_WIDTH - 1}px) {
  #${PANEL_ID} {
    display: none !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  #${PANEL_ID} * {
    scroll-behavior: auto !important;
    transition: none !important;
  }
}
`;

    (document.head || document.documentElement).appendChild(style);
  }

  function getRouteKey() {
    return `${location.pathname}${location.search}`;
  }

  function onBbsLinkPage() {
    return location.pathname.startsWith('/app/bbs/link');
  }

  function isWideEnough() {
    return window.innerWidth >= MIN_ACTIVE_WIDTH;
  }

  function makeMarker(node, label) {
    if (!node || !node.parentNode) return null;
    const marker = document.createComment(label);
    node.parentNode.insertBefore(marker, node);
    return marker;
  }

  function createPanel() {
    let panel = document.getElementById(PANEL_ID);

    if (!panel) {
      panel = document.createElement('aside');
      panel.id = PANEL_ID;
      panel.setAttribute('aria-label', '评论区');

      const toolbar = document.createElement('div');
      toolbar.className = 'xh-side-comments__toolbar';

      const title = document.createElement('strong');
      title.className = 'xh-side-comments__title';
      title.textContent = '评论区';

      const hint = document.createElement('span');
      hint.className = 'xh-side-comments__hint';
      hint.textContent = '独立滚动';

      const topButton = document.createElement('button');
      topButton.className = 'xh-side-comments__top';
      topButton.type = 'button';
      topButton.title = '回到评论区顶部';
      topButton.setAttribute('aria-label', '回到评论区顶部');
      topButton.textContent = '↑';

      const viewport = document.createElement('div');
      viewport.className = VIEWPORT_CLASS;

      topButton.addEventListener('click', () => {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        viewport.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      });

      toolbar.append(title, hint, topButton);
      panel.append(toolbar, viewport);
    }

    // Keep the fixed panel under <body>. A transformed/scrolling site ancestor
    // would otherwise make position: fixed behave like position: absolute.
    if (panel.parentNode !== document.body) document.body.appendChild(panel);
    return panel;
  }

  function discardMoved(kind) {
    const nodeKey = `${kind}Node`;
    const markerKey = `${kind}Marker`;
    const node = state[nodeKey];
    const marker = state[markerKey];

    if (node && document.getElementById(PANEL_ID)?.contains(node)) node.remove();
    if (marker?.parentNode) marker.remove();

    state[nodeKey] = null;
    state[markerKey] = null;
  }

  function adoptNode(kind, candidate, destination) {
    const nodeKey = `${kind}Node`;
    const markerKey = `${kind}Marker`;

    if (candidate && state[nodeKey] !== candidate) {
      discardMoved(kind);
      state[markerKey] = makeMarker(candidate, `xh-side-comments-${kind}`);
      state[nodeKey] = candidate;
    }

    const node = state[nodeKey];
    if (node && node.parentNode !== destination) destination.appendChild(node);
    return node;
  }

  function restoreNode(kind, fallbackParent, allowFallback) {
    const nodeKey = `${kind}Node`;
    const markerKey = `${kind}Marker`;
    const node = state[nodeKey];
    const marker = state[markerKey];

    if (node) {
      if (marker?.parentNode) {
        marker.parentNode.insertBefore(node, marker.nextSibling);
      } else if (allowFallback && fallbackParent) {
        fallbackParent.appendChild(node);
      } else if (document.getElementById(PANEL_ID)?.contains(node)) {
        node.remove();
      }
    }

    if (marker?.parentNode) marker.remove();
    state[nodeKey] = null;
    state[markerKey] = null;
  }

  function restoreOriginalLayout({ allowFallback = true } = {}) {
    const pageRoot = document.querySelector(selectors.pageRoot);
    const scrollList = document.querySelector(selectors.scrollList);

    // Restore the composer first in case it was originally nested near the comments.
    restoreNode('reply', pageRoot, allowFallback);
    restoreNode('comment', scrollList, allowFallback);

    const panel = document.getElementById(PANEL_ID);
    if (panel?.parentNode) panel.remove();

    document.querySelectorAll(`.${HOST_CLASS}`).forEach((host) => {
      host.classList.remove(HOST_CLASS);
    });
    document.documentElement.classList.remove(ACTIVE_CLASS);
  }

  function activateSideComments() {
    const sidebar = document.querySelector(selectors.sidebar);
    const pageRoot = document.querySelector(selectors.pageRoot);
    if (!sidebar || !pageRoot || getComputedStyle(sidebar).display === 'none') return false;

    const commentCandidate = pageRoot.querySelector(selectors.comment);
    if (!commentCandidate && !state.commentNode) return false;

    const panel = createPanel();
    const viewport = panel.querySelector(`.${VIEWPORT_CLASS}`);
    const replyCandidate = pageRoot.querySelector(selectors.reply);

    adoptNode('comment', commentCandidate, viewport);
    adoptNode('reply', replyCandidate, panel);

    document.querySelectorAll(`.${HOST_CLASS}`).forEach((host) => {
      if (host !== sidebar) host.classList.remove(HOST_CLASS);
    });
    sidebar.classList.add(HOST_CLASS);
    document.documentElement.classList.add(ACTIVE_CLASS);
    return true;
  }

  function syncLayout() {
    state.scheduled = false;
    if (!document.body) return scheduleSync();

    addStyle();

    const nextRouteKey = getRouteKey();
    if (state.routeKey !== nextRouteKey) {
      restoreOriginalLayout({ allowFallback: false });
      state.routeKey = nextRouteKey;
    }

    if (!onBbsLinkPage() || !isWideEnough()) {
      restoreOriginalLayout();
      return;
    }

    if (!activateSideComments()) {
      document.documentElement.classList.remove(ACTIVE_CLASS);
    }
  }

  function scheduleSync() {
    if (state.scheduled) return;
    state.scheduled = true;
    window.requestAnimationFrame(syncLayout);
  }

  function patchHistoryMethod(method) {
    const original = history[method];
    if (!original || original.__xhSideCommentsPatched) return;

    function patchedHistoryMethod() {
      const result = original.apply(this, arguments);
      scheduleSync();
      return result;
    }

    patchedHistoryMethod.__xhSideCommentsPatched = true;
    history[method] = patchedHistoryMethod;
  }

  function debugInfo() {
    const panel = document.getElementById(PANEL_ID);
    const sidebar = document.querySelector(selectors.sidebar);
    return {
      url: location.href,
      viewportWidth: window.innerWidth,
      minActiveWidth: MIN_ACTIVE_WIDTH,
      active: document.documentElement.classList.contains(ACTIVE_CLASS),
      pageFound: Boolean(document.querySelector(selectors.page)),
      sidebarFound: Boolean(sidebar),
      sidebarVisible: Boolean(sidebar && getComputedStyle(sidebar).display !== 'none'),
      commentMoved: Boolean(state.commentNode && panel?.contains(state.commentNode)),
      replyMoved: Boolean(state.replyNode && panel?.contains(state.replyNode)),
    };
  }

  function start() {
    console.info(`${LOG_PREFIX} userscript started`);
    window.__xhSideCommentsDebug = debugInfo;
    scheduleSync();

    const observer = new MutationObserver((records) => {
      const panel = document.getElementById(PANEL_ID);
      if (panel && records.every((record) => panel.contains(record.target))) return;
      scheduleSync();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('popstate', scheduleSync, { passive: true });
    window.addEventListener('hashchange', scheduleSync, { passive: true });
    patchHistoryMethod('pushState');
    patchHistoryMethod('replaceState');

    // Covers slow API responses without keeping a permanent polling loop alive.
    let retries = 0;
    const retryTimer = window.setInterval(() => {
      retries += 1;
      scheduleSync();
      if (retries >= 20 || state.commentNode) window.clearInterval(retryTimer);
    }, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();

