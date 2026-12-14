importScripts('routes.js');

let pending = Promise.resolve();
const marketRequests = new Map();
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
function preferences(values) {
  return Object.fromEntries(Object.keys(TradeRoutes.featureNames)
    .filter(key => typeof values?.[key] === 'boolean').map(key => [key, values[key]]));
}
async function fetchRates(route) {
  const key = 'market:' + route.game + ':' + route.league;
  const cached = (await chrome.storage.session.get(key))[key];
  if (cached && cached.expires > Date.now()) return cached.rates;
  const endpoint = route.game === 1 ? '/poe1/api/economy/stash/current/currency/overview' :
    '/poe2/api/economy/exchange/current/overview';
  const url = new URL(endpoint, 'https://poe.ninja');
  url.search = new URLSearchParams({ league: route.league, type: 'Currency' });
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), credentials: 'omit' });
  if (!response.ok) throw new Error('Market prices are unavailable for this league.');
  const body = await response.json();
  const names = new Map([...(body.core?.items || []), ...(body.items || [])].map(item => [item.id, item.name]));
  const pairs = route.game === 1 ?
    [['chaos', 1], ['chaos-orb', 1], ...(body.lines || []).flatMap(line =>
      [[line.currencyTypeName, line.chaosEquivalent], [line.detailsId, line.chaosEquivalent]])] :
    [[body.core?.primary, 1], [names.get(body.core?.primary), 1], ...(body.lines || []).flatMap(line =>
      [[line.id, line.primaryValue], [names.get(line.id), line.primaryValue]])];
  const rates = Object.fromEntries(pairs.filter(([name, number]) => typeof name === 'string' && number > 0)
    .map(([name, number]) => [name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-'), number]));
  await chrome.storage.session.set({ [key]: { rates, expires: Date.now() + 3600000 } });
  return rates;
}
function marketRates(message, sender) {
  const route = TradeRoutes.parse(message.url);
  if (!route || !sender.tab || !sender.url || new URL(sender.url).origin !== new URL(route.url).origin ||
      ['xbox', 'sony'].includes(route.realm)) return null;
  const key = route.game + ':' + route.league;
  if (!marketRequests.has(key)) {
    marketRequests.set(key, fetchRates(route).finally(() => marketRequests.delete(key)));
  }
  return marketRequests.get(key);
}
function bookmark(value) {
  const route = TradeRoutes.parse(value?.url);
  if (!route) return null;
  return {
    url: route.url,
    league: route.league,
    name: clean(value.name, 100) || route.label,
    folder: clean(value.folder, 60),
    notes: clean(value.notes, 400),
    completed: value.completed === true,
    pinned: value.pinned === true
  };
}
async function update(message, sender) {
  if (message.kind === 'visit') {
    const route = TradeRoutes.parse(message.url);
    if (!sender.tab || !route || new URL(sender.url).origin !== new URL(route.url).origin) return;
    const { recent = [] } = await chrome.storage.local.get('recent');
    const name = clean(message.name, 100);
    if (recent[0]?.url === route.url) {
      if (name && recent[0].name !== name) {
        await chrome.storage.local.set({ recent: [{ ...recent[0], name }, ...recent.slice(1)] });
      }
      return;
    }
    await chrome.storage.local.set({
      recent: [{ url: route.url, league: route.league, name: name || route.label, time: Date.now() },
        ...recent.filter(item => item.url !== route.url)].slice(0, 100)
    });
    return;
  }
  if (sender.url !== chrome.runtime.getURL('panel.html')) return;
  if (message.kind === 'settings') {
    const { settings } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({ settings: { ...settings, ...preferences(message.settings) } });
    return;
  }
  const { saved = [], folders = [], openFolders = [], categories = [], openCategories = [] } =
    await chrome.storage.local.get(['saved', 'folders', 'openFolders', 'categories', 'openCategories']);
  const allFolders = TradeRoutes.folderList(folders, saved);
  if (message.kind === 'category-save') {
    const name = clean(message.name, 60);
    if (!name) throw new Error('Enter a category name.');
    const existing = categories.find(category => category.id === message.id);
    if (message.id && !existing) throw new Error('This category was removed.');
    if (categories.some(category => category.id !== message.id && category.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A category already has that name.');
    }
    if (!existing && categories.length >= 200) throw new Error('The library can hold up to 200 categories.');
    await chrome.storage.local.set({ categories: existing ?
      categories.map(category => category.id === existing.id ? { ...category, name } : category) :
      [...categories, { id: crypto.randomUUID(), name, archived: false }] });
    return;
  }
  if (message.kind === 'category-expansion' || message.kind === 'category-archive' ||
      message.kind === 'category-delete' || message.kind === 'category-reorder') {
    const current = categories.find(category => category.id === message.id);
    if (!current) return;
    if (message.kind === 'category-expansion') {
      const ids = new Set(openCategories);
      if (message.open === true) ids.add(current.id);
      else ids.delete(current.id);
      await chrome.storage.local.set({ openCategories: [...ids] });
    }
    if (message.kind === 'category-archive') {
      await chrome.storage.local.set({ categories: categories.map(category =>
        category === current ? { ...category, archived: !category.archived } : category) });
    }
    if (message.kind === 'category-delete') {
      await chrome.storage.local.set({
        categories: categories.filter(category => category !== current),
        openCategories: openCategories.filter(id => id !== current.id),
        folders: allFolders.map(folder => folder.categoryId === current.id ? { ...folder, categoryId: '' } : folder)
      });
    }
    if (message.kind === 'category-reorder') {
      const target = categories.find(category => category.id === message.target);
      if (!target || target === current) return;
      const ordered = categories.filter(category => category !== current);
      ordered.splice(ordered.indexOf(target) + (message.after ? 1 : 0), 0, current);
      await chrome.storage.local.set({ categories: ordered });
    }
    return;
  }
  if (message.kind === 'folder-expansion') {
    const name = message.name;
    if (name !== '' && !allFolders.some(folder => folder.name === name)) return;
    const names = new Set(openFolders);
    if (message.open === true) names.add(name);
    else names.delete(name);
    await chrome.storage.local.set({ openFolders: [...names] });
    return;
  }
  if (message.kind === 'folders-collapse') {
    await chrome.storage.local.set({ openFolders: [], openCategories: [] });
    return;
  }
  if (message.kind === 'save' || message.kind === 'import') {
    const values = message.kind === 'save' ? [message.item] : message.items;
    if (!Array.isArray(values) || values.length > 2000) throw new Error('Select a backup with at most 2,000 searches.');
    const valid = values.map(bookmark).filter(Boolean);
    const incomingFolders = message.kind === 'import' ? message.folders ?? [] : [];
    if (!Array.isArray(incomingFolders) || incomingFolders.length > 500) throw new Error('Select a backup with at most 500 folders.');
    const incomingCategories = message.kind === 'import' ? message.categories ?? [] : [];
    if (!Array.isArray(incomingCategories) || incomingCategories.length > 200) throw new Error('Select a backup with at most 200 categories.');
    const mergedCategories = new Map(categories.map(category => [category.name.toLowerCase(), category]));
    const importedIds = new Map();
    for (const category of incomingCategories) {
      const name = clean(category?.name, 60);
      if (!name || typeof category.id !== 'string' || !category.id || importedIds.has(category.id)) continue;
      const key = name.toLowerCase();
      if (!mergedCategories.has(key)) mergedCategories.set(key, {
        id: crypto.randomUUID(), name, archived: category.archived === true
      });
      importedIds.set(category.id, mergedCategories.get(key).id);
    }
    if (mergedCategories.size > 200) throw new Error('The library can hold up to 200 categories.');
    const mergedFolders = new Map(allFolders.map(folder => [folder.name, folder]));
    for (const folder of incomingFolders) {
      const name = clean(folder?.name, 60);
      if (!name) continue;
      const categoryId = importedIds.get(folder.categoryId) || '';
      const existing = mergedFolders.get(name);
      if (existing) {
        if (!existing.categoryId && categoryId) mergedFolders.set(name, { ...existing, categoryId });
      } else mergedFolders.set(name, {
        name, image: TradeRoutes.folderImage(folder.image), preset: TradeRoutes.folderPreset(folder.preset),
        archived: folder.archived === true, categoryId
      });
    }
    if (!valid.length && mergedFolders.size === allFolders.length && mergedCategories.size === categories.length && !message.backup) {
      throw new Error('No new categories, folders or valid trade search links found.');
    }
    const merged = new Map(saved.map(item => [item.url, item]));
    for (const item of valid) {
      if (message.kind === 'save' || !merged.has(item.url)) merged.set(item.url, item);
    }
    if (merged.size > 2000) throw new Error('The library can hold up to 2,000 searches.');
    const items = [...merged.values()];
    const nextFolders = TradeRoutes.folderList([...mergedFolders.values()], items);
    if (nextFolders.length > 500) throw new Error('The library can hold up to 500 folders.');
    const updates = { saved: items, folders: nextFolders };
    if (incomingCategories.length) updates.categories = [...mergedCategories.values()];
    if (message.backup) {
      const { recent = [] } = await chrome.storage.local.get('recent');
      const incoming = Array.isArray(message.backup.recent) ? message.backup.recent.slice(0, 100) : [];
      const history = new Map(recent.map(item => [item.url, item]));
      for (const item of incoming) {
        const route = TradeRoutes.parse(item?.url);
        if (route && !history.has(route.url)) history.set(route.url, {
          url: route.url, league: route.league, name: clean(item.name, 100) || route.label,
          time: Number.isFinite(item.time) ? item.time : Date.now()
        });
      }
      updates.recent = [...history.values()].sort((a, b) => b.time - a.time).slice(0, 100);
      if (message.backup.settings) updates.settings = preferences(message.backup.settings);
      if (typeof message.backup.sidebarOpen === 'boolean') updates.sidebarOpen = message.backup.sidebarOpen;
      if (Array.isArray(message.backup.openFolders)) {
        const validNames = new Set(['', ...nextFolders.map(folder => folder.name)]);
        updates.openFolders = [...new Set([...openFolders, ...message.backup.openFolders])]
          .filter(name => validNames.has(name));
      }
      if (Array.isArray(message.backup.openCategories)) {
        const mapped = message.backup.openCategories.map(id => importedIds.get(id)).filter(Boolean);
        updates.openCategories = [...new Set([...openCategories, ...mapped])];
      }
    }
    await chrome.storage.local.set(updates);
    const result = { added: merged.size - saved.length, skipped: values.length - valid.length };
    if (message.folders) result.foldersAdded = nextFolders.length - allFolders.length;
    if (message.categories) result.categoriesAdded = mergedCategories.size - categories.length;
    return result;
  }
  if (message.kind === 'folder-save') {
    const name = clean(message.name, 60);
    const original = message.original;
    if (!name) throw new Error('Enter a folder name.');
    const existing = allFolders.findIndex(folder => folder.name === original);
    if (original && existing < 0) throw new Error('This folder was removed or renamed.');
    if (allFolders.some(folder => folder.name === name && folder.name !== original)) {
      throw new Error('A folder already has that name.');
    }
    if (existing < 0 && allFolders.length >= 500) throw new Error('The library can hold up to 500 folders.');
    const folder = {
      name, image: TradeRoutes.folderImage(message.image), preset: TradeRoutes.folderPreset(message.preset),
      archived: allFolders[existing]?.archived === true,
      categoryId: message.categoryId === undefined ? allFolders[existing]?.categoryId || '' :
        categories.find(category => category.id === message.categoryId)?.id || ''
    };
    allFolders.splice(existing < 0 ? allFolders.length : existing, existing < 0 ? 0 : 1, folder);
    const renamed = original && name !== original;
    const items = renamed ? saved.map(item => item.folder === original ? { ...item, folder: name } : item) : saved;
    const updates = { folders: allFolders, saved: items };
    if (renamed && openFolders.includes(original)) {
      updates.openFolders = openFolders.map(folderName => folderName === original ? name : folderName);
    }
    await chrome.storage.local.set(updates);
  }
  if (message.kind === 'folder-delete') {
    if (!message.name) return;
    await chrome.storage.local.set({
      folders: allFolders.filter(folder => folder.name !== message.name),
      openFolders: openFolders.filter(name => name !== message.name),
      saved: saved.map(item => item.folder === message.name ? { ...item, folder: '' } : item)
    });
  }
  if (message.kind === 'folder-archive') {
    await chrome.storage.local.set({ folders: allFolders.map(folder =>
      folder.name === message.name ? { ...folder, archived: !folder.archived } : folder) });
  }
  if (message.kind === 'folder-reorder') {
    const from = allFolders.findIndex(folder => folder.name === message.name);
    const target = allFolders.find(folder => folder.name === message.target);
    if (from < 0 || (message.target && !target) || allFolders[from] === target) return;
    const destination = target ? target.categoryId || '' : message.categoryId;
    if (destination !== '' && !categories.some(category => category.id === destination)) return;
    const [folder] = allFolders.splice(from, 1);
    const moved = { ...folder, categoryId: destination };
    if (target) allFolders.splice(allFolders.indexOf(target) + (message.after ? 1 : 0), 0, moved);
    else allFolders.push(moved);
    await chrome.storage.local.set({ folders: allFolders });
  }
  if (message.kind === 'complete') {
    await chrome.storage.local.set({ saved: saved.map(item =>
      item.url === message.url ? { ...item, completed: !item.completed } : item) });
  }
  if (message.kind === 'reorder') {
    const item = saved.find(candidate => candidate.url === message.url);
    const target = saved.find(candidate => candidate.url === message.target);
    if (!item || !target || item === target || item.folder !== target.folder || item.pinned !== target.pinned) return;
    const ordered = saved.filter(candidate => candidate !== item);
    ordered.splice(ordered.indexOf(target) + (message.after ? 1 : 0), 0, item);
    await chrome.storage.local.set({ saved: ordered });
  }
  if (message.kind === 'remove') {
    await chrome.storage.local.set({ folders: allFolders, saved: saved.filter(item => item.url !== message.url) });
  }
  if (message.kind === 'clear') await chrome.storage.local.remove('recent');
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const job = message.kind === 'rates' ? Promise.resolve().then(() => marketRates(message, sender)) :
    pending.then(() => update(message, sender));
  if (message.kind !== 'rates') pending = job.catch(() => {});
  job.then(value => respond({ ok: true, value }), error => respond({ ok: false, error: error.message }));
  return true;
});
