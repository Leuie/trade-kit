(() => {
  let lastUrl;
  let route;
  let searchName = '';
  let visitedUrl;
  let saved = [];
  let appliedTitle = '';
  let baseTitle = document.title;

  function updateTitle() {
    if (document.title !== appliedTitle) baseTitle = document.title;
    const match = saved.find(item => item.url === route?.url);
    const live = route?.live || (route && Boolean(document.querySelector('.live-search.active, .live-search.running, .live-search [aria-pressed="true"]')));
    const name = match?.name || searchName;
    const title = TradeEnhancements.titles() && (name || live)
      ? [live ? 'LIVE' : '', name || baseTitle || 'PoE Trade', name ? route.league : ''].filter(Boolean).join(' · ')
      : baseTitle;
    if (document.title !== title) document.title = title;
    appliedTitle = title;
  }

  function refresh() {
    const changed = location.href !== lastUrl;
    if (changed) {
      lastUrl = location.href;
      route = TradeRoutes.parse(lastUrl);
      TradeEnhancements.update(route);
    }
    const nextName = route?.type === 'search' ? TradeEnhancements.searchName() : '';
    if (changed || nextName !== searchName) {
      searchName = nextName;
      TradeSidebar.update(lastUrl, searchName);
      if (route && (route.url !== visitedUrl || searchName)) {
        chrome.runtime.sendMessage({ kind: 'visit', url: lastUrl, name: searchName }).catch(() => {});
      }
      visitedUrl = route?.url;
    }
    if (route || appliedTitle !== baseTitle) updateTitle();
  }
  chrome.storage.local.get('saved').then(data => {
    saved = data.saved || [];
    refresh();
  });
  chrome.storage.onChanged.addListener(changes => {
    if (changes.saved) saved = changes.saved.newValue || [];
    refresh();
  });
  window.addEventListener('popstate', refresh);
  window.navigation?.addEventListener('currententrychange', refresh);
  setInterval(refresh, 750);
})();
