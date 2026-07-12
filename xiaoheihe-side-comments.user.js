// ==UserScript==
// @name         Xiaoheihe BBS Side Comments
// @name:zh-CN   小黑盒帖子右侧评论区
// @namespace    https://www.xiaoheihe.cn/
// @version      1.1.2
// @description  Add a side comment panel to BBS posts and a configurable wide masonry layout to the BBS home feed.
// @description:zh-CN 为帖子页增加右侧评论区，并为社区主页增加可配置的宽屏瀑布流布局。
// @author       Codex
// @license      MIT
// @homepageURL  https://github.com/Water-W/xiaoheihe-side-comments
// @supportURL   https://github.com/Water-W/xiaoheihe-side-comments/issues
// @downloadURL  https://raw.githubusercontent.com/Water-W/xiaoheihe-side-comments/main/xiaoheihe-side-comments.user.js
// @updateURL    https://raw.githubusercontent.com/Water-W/xiaoheihe-side-comments/main/xiaoheihe-side-comments.user.js
// @match        *://www.xiaoheihe.cn/app/bbs/link*
// @match        *://xiaoheihe.cn/app/bbs/link*
// @match        *://www.xiaoheihe.cn/app/bbs/home*
// @match        *://xiaoheihe.cn/app/bbs/home*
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
  const HOME_ACTIVE_CLASS = 'xh-home-layout-active';
  const HOME_HIDDEN_CLASS = 'xh-home-sidebar-hidden';
  const HOME_MASONRY_CLASS = 'xh-home-masonry-active';
  const HOME_TOOLBAR_ID = 'xh-home-layout-toolbar';
  const HOME_STORAGE_KEY = 'xh-side-comments:home-layout';
  const HOME_ITEM_CLASS = 'xh-home-masonry-item';
  const HOME_TAIL_CLASS = 'xh-home-masonry-tail';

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
    home: {
      settings: loadHomeSettings(),
      shell: null,
      page: null,
      content: null,
      main: null,
      sidebar: null,
      feed: null,
      items: [],
      columns: 1,
      layoutScheduled: false,
      resizeObserver: null,
      bottomObserver: null,
      loadPending: false,
      loadAttempts: 0,
      lastItemCount: 0,
      lastLoadKick: 0,
    },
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

  html.${HOME_MASONRY_CLASS} .xh-home-layout-feed > .${HOME_ITEM_CLASS} {
    transition: none !important;
  }
}

/* BBS home layout. Runtime classes are attached only after the feed structure
   has been positively identified, so site changes fail back to native layout. */
html.${HOME_HIDDEN_CLASS} .xh-home-layout-page,
html.${HOME_HIDDEN_CLASS} .xh-home-layout-content {
  max-width: none !important;
}

html.${HOME_HIDDEN_CLASS} .xh-home-layout-page {
  width: min(1600px, calc(100vw - 32px)) !important;
  margin-right: auto !important;
  margin-left: auto !important;
  box-sizing: border-box !important;
}

html.${HOME_HIDDEN_CLASS} .xh-home-layout-shell {
  width: 100% !important;
  max-width: none !important;
  min-width: 0 !important;
}

html.${HOME_HIDDEN_CLASS} .xh-home-layout-content {
  width: 100% !important;
}

html.${HOME_HIDDEN_CLASS} .xh-home-layout-sidebar {
  display: none !important;
}

html.${HOME_HIDDEN_CLASS} .xh-home-layout-main {
  flex: 1 1 auto !important;
  width: 100% !important;
  max-width: none !important;
  min-width: 0 !important;
}

html.${HOME_HIDDEN_CLASS} .xh-home-layout-main > .hb-cpt__scroll-list,
html.${HOME_HIDDEN_CLASS} .xh-home-layout-feed {
  width: 100% !important;
  max-width: none !important;
  min-width: 0 !important;
}

html.${HOME_MASONRY_CLASS} .xh-home-layout-main,
html.${HOME_MASONRY_CLASS} .xh-home-layout-main > .hb-cpt__scroll-list,
html.${HOME_MASONRY_CLASS} .xh-home-layout-feed {
  background: transparent !important;
}

#${HOME_TOOLBAR_ID} {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  min-height: 42px !important;
  margin: 0 0 12px !important;
  padding: 7px 10px !important;
  box-sizing: border-box !important;
  color: #5f6673 !important;
  font: 13px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
  background: #fff !important;
  border: 1px solid rgba(17, 24, 39, .08) !important;
  border-radius: 8px !important;
}

#${HOME_TOOLBAR_ID} .xh-home-layout__label {
  margin-right: 2px !important;
  color: #1f2329 !important;
  font-weight: 600 !important;
}

#${HOME_TOOLBAR_ID} .xh-home-layout__spacer {
  flex: 1 1 auto !important;
}

#${HOME_TOOLBAR_ID} button {
  min-width: 34px !important;
  height: 28px !important;
  padding: 0 9px !important;
  color: #5f6673 !important;
  font: inherit !important;
  cursor: pointer !important;
  background: #f4f5f7 !important;
  border: 1px solid transparent !important;
  border-radius: 6px !important;
}

#${HOME_TOOLBAR_ID} button:hover {
  color: #1f2329 !important;
  background: #e9ebef !important;
}

#${HOME_TOOLBAR_ID} button[aria-pressed="true"] {
  color: #fff !important;
  background: #292d32 !important;
}

#${HOME_TOOLBAR_ID} button:disabled {
  color: #8a919f !important;
  cursor: not-allowed !important;
  opacity: .75 !important;
}

html.${HOME_MASONRY_CLASS} .xh-home-layout-feed {
  position: relative !important;
  width: 100% !important;
  min-width: 0 !important;
}

html.${HOME_MASONRY_CLASS} .xh-home-layout-feed > .${HOME_ITEM_CLASS} {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: var(--xh-home-item-width) !important;
  max-width: none !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
  background: #fff !important;
  border: 1px solid rgba(31, 35, 41, .09) !important;
  border-radius: 10px !important;
  box-shadow: 0 3px 12px rgba(31, 35, 41, .065) !important;
  transform: translate3d(var(--xh-home-x), var(--xh-home-y), 0) !important;
  transition: border-color .16s ease, box-shadow .16s ease, transform .16s ease !important;
}

html.${HOME_MASONRY_CLASS} .xh-home-layout-feed > .${HOME_ITEM_CLASS}:hover {
  border-color: rgba(31, 35, 41, .15) !important;
  box-shadow: 0 7px 22px rgba(31, 35, 41, .11) !important;
}

html.${HOME_MASONRY_CLASS} .xh-home-layout-feed > .${HOME_ITEM_CLASS}.hb-bbs-home__feed-splitline {
  border-bottom: 1px solid rgba(31, 35, 41, .09) !important;
}

html.${HOME_MASONRY_CLASS} .xh-home-layout-feed > .${HOME_TAIL_CLASS} {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: 100% !important;
  transform: translate3d(0, var(--xh-home-tail-y), 0) !important;
}

@media (max-width: 919px) {
  #${HOME_TOOLBAR_ID} .xh-home-layout__responsive-note {
    display: inline !important;
  }
}
`;

    (document.head || document.documentElement).appendChild(style);
  }

  function getRouteKey() {
    return `${location.pathname}${location.search}`;
  }

  function loadHomeSettings() {
    const defaults = { sidebarHidden: false, columns: 1 };
    try {
      const saved = JSON.parse(localStorage.getItem(HOME_STORAGE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return defaults;
      return {
        sidebarHidden: saved.sidebarHidden === true,
        columns: [1, 2, 3].includes(Number(saved.columns)) ? Number(saved.columns) : 1,
      };
    } catch (error) {
      console.warn(`${LOG_PREFIX} could not read home layout settings`, error);
      return defaults;
    }
  }

  function saveHomeSettings() {
    try {
      localStorage.setItem(HOME_STORAGE_KEY, JSON.stringify(state.home.settings));
    } catch (error) {
      console.warn(`${LOG_PREFIX} could not save home layout settings`, error);
    }
  }

  function onBbsHomePage() {
    return location.pathname.startsWith('/app/bbs/home');
  }

  function postLinkCount(node) {
    return node?.querySelectorAll?.('a[href*="/app/bbs/link"]').length || 0;
  }

  function directPostChildren(node) {
    if (!node) return [];
    return Array.from(node.children).filter((child) => {
      if (child.id === HOME_TOOLBAR_ID) return false;
      return Boolean(child.querySelector?.('a[href*="/app/bbs/link"]'));
    });
  }

  function findHomeFeed(main) {
    const knownSelectors = [
      '.bbs-home__content-list',
      '.hb-cpt__scroll-list',
      '.hb-bbs-home__list',
      '.bbs-home-web__list',
      '.home-list',
      '[class*="feed-list"]',
    ];

    for (const selector of knownSelectors) {
      for (const candidate of main.querySelectorAll(selector)) {
        if (directPostChildren(candidate).length >= 2) return candidate;
      }
    }

    let best = null;
    let bestScore = 0;
    for (const candidate of main.querySelectorAll('div, section, main')) {
      const directItems = directPostChildren(candidate);
      if (directItems.length < 2) continue;
      const directLinks = directItems.reduce((sum, item) => sum + postLinkCount(item), 0);
      const score = directItems.length * 100 - Math.max(0, directLinks - directItems.length) * 4;
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    return best;
  }

  function findHomeStructure() {
    // On the current site `.hb-bbs-home` is the scroll-list itself, not a page
    // root. Locate the native sidebar first and derive the two-column shell
    // from its parent so that feed-local class names cannot narrow the search.
    const sidebar = document.querySelector('.cpt-right-side.right, .cpt-right-side, [class*="right-side"]');
    if (!sidebar?.parentElement) return null;

    const content = sidebar.parentElement;
    const mainCandidates = Array.from(content.children).filter((node) => node !== sidebar);
    const main = mainCandidates.sort((a, b) => postLinkCount(b) - postLinkCount(a))[0];
    if (!main || postLinkCount(main) < 2) return null;

    const feed = findHomeFeed(main);
    if (!feed || directPostChildren(feed).length < 2) return null;

    const page = document.querySelector('#page-bbs-home, #page-bbs-community') || content.parentElement || document.body;
    const shell = page.parentElement || document.body;
    return { shell, page, content, main, sidebar, feed };
  }

  function getEffectiveHomeColumns() {
    const requested = state.home.settings.columns;
    if (requested <= 1) return 1;
    if (window.innerWidth < 920) return 1;
    if (requested === 3 && window.innerWidth < 1440) return 2;
    return requested;
  }

  function makeHomeButton(text, label, pressed, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(pressed));
    button.addEventListener('click', onClick);
    return button;
  }

  function createHomeToolbar(feed) {
    let toolbar = document.getElementById(HOME_TOOLBAR_ID);
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.id = HOME_TOOLBAR_ID;
      toolbar.setAttribute('role', 'toolbar');
      toolbar.setAttribute('aria-label', '主页布局设置');
    }

    const fingerprint = `${state.home.settings.columns}:${state.home.settings.sidebarHidden}:${state.home.columns}`;
    if (toolbar.dataset.fingerprint === fingerprint) {
      if (toolbar.parentNode !== feed.parentNode || toolbar.nextSibling !== feed) {
        feed.parentNode.insertBefore(toolbar, feed);
      }
      return toolbar;
    }
    toolbar.dataset.fingerprint = fingerprint;
    toolbar.replaceChildren();
    const label = document.createElement('span');
    label.className = 'xh-home-layout__label';
    label.textContent = '信息流布局';
    toolbar.append(label);

    [1, 2, 3].forEach((columns) => {
      toolbar.append(makeHomeButton(
        `${columns} 列`,
        `切换为${columns}列信息流`,
        state.home.settings.columns === columns,
        () => {
          state.home.settings.columns = columns;
          saveHomeSettings();
          syncHomeLayout();
        },
      ));
    });

    const spacer = document.createElement('span');
    spacer.className = 'xh-home-layout__spacer';
    toolbar.append(spacer);

    const sidebarEffectivelyHidden = state.home.settings.columns > 1 || state.home.settings.sidebarHidden;
    const sidebarButton = makeHomeButton(
      state.home.settings.columns > 1 ? '多列已隐藏右栏' : (sidebarEffectivelyHidden ? '显示右栏' : '隐藏右栏'),
      state.home.settings.columns > 1 ? '切换回单列后可设置右栏' : '显示或隐藏右侧热门社区栏目',
      sidebarEffectivelyHidden,
      () => {
        state.home.settings.sidebarHidden = !state.home.settings.sidebarHidden;
        saveHomeSettings();
        syncHomeLayout();
      },
    );
    sidebarButton.disabled = state.home.settings.columns > 1;
    toolbar.append(sidebarButton);

    if (state.home.columns !== state.home.settings.columns) {
      const note = document.createElement('span');
      note.className = 'xh-home-layout__responsive-note';
      note.textContent = `当前 ${state.home.columns} 列`;
      toolbar.append(note);
    }

    if (toolbar.parentNode !== feed.parentNode || toolbar.nextSibling !== feed) {
      feed.parentNode.insertBefore(toolbar, feed);
    }
    return toolbar;
  }

  function clearMasonryItems() {
    state.home.items.forEach((item) => {
      item.classList.remove(HOME_ITEM_CLASS);
      item.removeAttribute('data-xh-home-index');
      item.style.removeProperty('--xh-home-item-width');
      item.style.removeProperty('--xh-home-x');
      item.style.removeProperty('--xh-home-y');
    });
    state.home.feed?.querySelectorAll(`.${HOME_TAIL_CLASS}`).forEach((node) => {
      node.classList.remove(HOME_TAIL_CLASS);
      node.style.removeProperty('--xh-home-tail-y');
    });
    state.home.feed?.style.removeProperty('height');
    state.home.items = [];
  }

  function scheduleMasonryLayout() {
    if (state.home.layoutScheduled) return;
    state.home.layoutScheduled = true;
    requestAnimationFrame(layoutHomeMasonry);
  }

  function layoutHomeMasonry() {
    state.home.layoutScheduled = false;
    const { feed, columns } = state.home;
    if (!feed || columns < 2 || !document.documentElement.classList.contains(HOME_MASONRY_CLASS)) return;

    const items = directPostChildren(feed);
    if (items.length < 2) return;
    const gap = 16;
    const width = feed.clientWidth;
    if (!width) return;
    const itemWidth = (width - gap * (columns - 1)) / columns;
    const heights = Array(columns).fill(0);

    const previousItems = state.home.items;
    previousItems.filter((item) => !items.includes(item)).forEach((item) => {
      state.home.resizeObserver?.unobserve(item);
      item.classList.remove(HOME_ITEM_CLASS);
    });
    state.home.items = items;

    items.forEach((item, index) => {
      const column = index % columns;
      item.classList.add(HOME_ITEM_CLASS);
      item.dataset.xhHomeIndex = String(index);
      item.style.setProperty('--xh-home-item-width', `${itemWidth}px`);
      item.style.setProperty('--xh-home-x', `${column * (itemWidth + gap)}px`);
      item.style.setProperty('--xh-home-y', `${heights[column]}px`);
      const itemHeight = Math.ceil(item.getBoundingClientRect().height);
      heights[column] += itemHeight + gap;
      if (!previousItems.includes(item)) state.home.resizeObserver?.observe(item);
    });

    let tailY = Math.max(...heights, 0);
    Array.from(feed.children).filter((node) => !items.includes(node)).forEach((node) => {
      if (node.id === HOME_TOOLBAR_ID || ['SCRIPT', 'STYLE'].includes(node.tagName)) return;
      node.classList.add(HOME_TAIL_CLASS);
      node.style.setProperty('--xh-home-tail-y', `${tailY}px`);
      tailY += Math.ceil(node.getBoundingClientRect().height) + gap;
    });
    feed.style.setProperty('height', `${Math.max(0, tailY - gap)}px`, 'important');

    if (items.length > state.home.lastItemCount) {
      state.home.loadPending = false;
      state.home.loadAttempts = 0;
      state.home.lastItemCount = items.length;
    }
    observeHomeBottom();
  }

  function kickNativeHomeLoader() {
    if (!onBbsHomePage() || state.home.columns < 2 || !state.home.feed) return;
    const now = Date.now();
    if (state.home.loadPending || now - state.home.lastLoadKick < 1200 || state.home.loadAttempts >= 4) return;
    const remaining = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
    if (remaining > Math.max(800, window.innerHeight)) return;

    state.home.loadPending = true;
    state.home.loadAttempts += 1;
    state.home.lastLoadKick = now;
    window.dispatchEvent(new Event('scroll'));
    document.dispatchEvent(new Event('scroll', { bubbles: true }));
    setTimeout(() => {
      state.home.loadPending = false;
      if (state.home.items.length > state.home.lastItemCount) state.home.loadAttempts = 0;
    }, 1600);
  }

  function observeHomeBottom() {
    state.home.bottomObserver?.disconnect();
    const feed = state.home.feed;
    if (!feed || state.home.columns < 2) return;
    const tail = feed.lastElementChild || feed;
    state.home.bottomObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) kickNativeHomeLoader();
    }, { root: null, rootMargin: '900px 0px', threshold: 0 });
    state.home.bottomObserver.observe(tail);
  }

  function cleanupHomeLayout() {
    state.home.resizeObserver?.disconnect();
    state.home.bottomObserver?.disconnect();
    state.home.resizeObserver = null;
    state.home.bottomObserver = null;
    clearMasonryItems();
    document.getElementById(HOME_TOOLBAR_ID)?.remove();
    [state.home.shell, state.home.page, state.home.content, state.home.main, state.home.sidebar, state.home.feed].forEach((node) => {
      node?.classList.remove('xh-home-layout-shell', 'xh-home-layout-page', 'xh-home-layout-content', 'xh-home-layout-main', 'xh-home-layout-sidebar', 'xh-home-layout-feed');
    });
    document.documentElement.classList.remove(HOME_ACTIVE_CLASS, HOME_HIDDEN_CLASS, HOME_MASONRY_CLASS);
    Object.assign(state.home, {
      shell: null, page: null, content: null, main: null, sidebar: null, feed: null, items: [], columns: 1,
      layoutScheduled: false, loadPending: false, loadAttempts: 0, lastItemCount: 0,
      lastLoadKick: 0,
    });
  }

  function syncHomeLayout() {
    if (!onBbsHomePage()) {
      if (state.home.feed) cleanupHomeLayout();
      return false;
    }

    const structure = findHomeStructure();
    if (!structure) {
      if (state.home.feed) cleanupHomeLayout();
      return false;
    }

    const structureChanged = state.home.feed !== structure.feed;
    if (structureChanged && state.home.feed) cleanupHomeLayout();
    Object.assign(state.home, structure);
    state.home.columns = getEffectiveHomeColumns();
    if (structureChanged) state.home.lastItemCount = directPostChildren(structure.feed).length;

    structure.shell.classList.add('xh-home-layout-shell');
    structure.page.classList.add('xh-home-layout-page');
    structure.content.classList.add('xh-home-layout-content');
    structure.main.classList.add('xh-home-layout-main');
    structure.sidebar.classList.add('xh-home-layout-sidebar');
    structure.feed.classList.add('xh-home-layout-feed');
    document.documentElement.classList.add(HOME_ACTIVE_CLASS);

    const hideSidebar = state.home.settings.sidebarHidden || state.home.settings.columns > 1;
    document.documentElement.classList.toggle(HOME_HIDDEN_CLASS, hideSidebar);
    document.documentElement.classList.toggle(HOME_MASONRY_CLASS, state.home.columns > 1);
    createHomeToolbar(structure.feed);

    if (state.home.columns > 1) {
      if (!state.home.resizeObserver) state.home.resizeObserver = new ResizeObserver(scheduleMasonryLayout);
      scheduleMasonryLayout();
    } else {
      state.home.resizeObserver?.disconnect();
      state.home.bottomObserver?.disconnect();
      clearMasonryItems();
    }
    return true;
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
      cleanupHomeLayout();
      state.routeKey = nextRouteKey;
    }

    if (onBbsHomePage()) {
      restoreOriginalLayout();
      syncHomeLayout();
      return;
    }

    cleanupHomeLayout();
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
    const home = state.home;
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
      home: {
        routeMatched: onBbsHomePage(),
        structureFound: Boolean(home.feed),
        targetColumns: home.settings.columns,
        effectiveColumns: home.columns,
        sidebarHiddenPreference: home.settings.sidebarHidden,
        sidebarHiddenEffective: home.settings.sidebarHidden || home.settings.columns > 1,
        itemCount: home.items.length || directPostChildren(home.feed).length,
        loadPending: home.loadPending,
        loadAttempts: home.loadAttempts,
      },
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
    window.addEventListener('scroll', kickNativeHomeLoader, { passive: true });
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

