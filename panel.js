const byId = id => document.getElementById(id);
const tabs = ['saved', 'recent', 'tools'];
let view = 'saved';
let data = { saved: [], recent: [], folders: [], categories: [], settings: {}, openFolders: [], openCategories: [] };
let active;
let activeGame;
let folderDraft;
let categoryDraftId;
let dragItem;
let dragFolder;
let dragCategory;
const status = text => { byId('status').textContent = text; };
const openTab = url => chrome.tabs.create({ url });
const embedded = window.parent !== window;
document.body.classList.toggle('embedded', embedded);

function setActive(url, suggestion) {
  const game = TradeRoutes.gameFor(url);
  active = TradeRoutes.parse(url);
  if (active) active.suggestion = typeof suggestion === 'string' ? suggestion.slice(0, 100) : '';
  byId('capture').textContent = active ? 'Save this search' : 'Paste a search link';
  byId('copySearch').disabled = !active;
  if (game !== activeGame) {
    activeGame = game;
    if (view !== 'tools') render();
  }
}
async function copySearch(url, control) {
  const route = TradeRoutes.parse(url);
  if (!route) return;
  control.disabled = true;
  try {
    await navigator.clipboard.writeText(route.url);
    status('Search link copied.');
    const label = control === byId('copySearch') ? 'Copy link' : 'Copy';
    control.textContent = 'Copied';
    setTimeout(() => { control.textContent = label; }, 1200);
  } catch {
    const field = byId('copyUrl');
    field.value = route.url;
    byId('copyDialog').showModal();
    field.select();
    if (document.execCommand('copy')) {
      byId('copyDialog').close();
      status('Search link copied.');
    }
  } finally {
    control.disabled = control === byId('copySearch') && !active;
  }
}
if (embedded) {
  window.addEventListener('message', event => {
    if (event.source !== window.parent || event.data?.kind !== 'poe2-kit-route') return;
    const url = event.data.url;
    const trusted = TradeRoutes.gameFor(url) && new URL(url).origin === event.origin;
    setActive(trusted ? url : null, trusted ? event.data.name : '');
  });
}
function confirmAction(text) {
  const dialog = byId('confirmDialog');
  byId('confirmText').textContent = text;
  return new Promise(resolve => {
    const listeners = new AbortController();
    function finish(event, accepted) {
      event.preventDefault();
      listeners.abort();
      dialog.close();
      resolve(accepted);
    }
    const options = { signal: listeners.signal };
    dialog.querySelector('form').addEventListener('submit', event => {
      finish(event, event.submitter?.value === 'confirm');
    }, options);
    dialog.addEventListener('cancel', event => finish(event, false), options);
    dialog.showModal();
  });
}

async function command(kind, fields = {}) {
  const response = await chrome.runtime.sendMessage({ kind, ...fields });
  if (!response?.ok) throw new Error(response?.error || 'The extension could not save this change.');
  return response.value;
}
function edit(item) {
  for (const key of ['url', 'name', 'notes']) byId(key).value = item?.[key] || '';
  renderFolderOptions(item?.folder || '');
  byId('pinned').checked = Boolean(item?.pinned);
  byId('url').readOnly = Boolean(item?.locked);
  byId('editor').hidden = false;
  byId(item?.url ? 'name' : 'url').focus();
  status('');
}
function renderFolderOptions(selected = byId('folder').value) {
  const select = byId('folder');
  const folders = TradeRoutes.folderList(data.folders, data.saved);
  const option = folder => new Option(folder.name + (folder.archived ? ' (archived)' : ''), folder.name);
  select.replaceChildren(new Option('Unfiled', ''));
  for (const category of data.categories) {
    const members = folders.filter(folder => folder.categoryId === category.id);
    if (!members.length) continue;
    const group = document.createElement('optgroup');
    group.label = category.name + (category.archived ? ' (archived)' : '');
    group.append(...members.map(option));
    select.append(group);
  }
  const ids = new Set(data.categories.map(category => category.id));
  select.append(...folders.filter(folder => !ids.has(folder.categoryId)).map(option));
  select.value = folders.some(folder => folder.name === selected) ? selected : '';
}
function formItem() {
  return {
    url: byId('url').value,
    name: byId('name').value,
    folder: byId('folder').value,
    notes: byId('notes').value,
    pinned: byId('pinned').checked,
    completed: data.saved.find(item => item.url === TradeRoutes.parse(byId('url').value)?.url)?.completed === true
  };
}
function button(label, callback) {
  const element = document.createElement('button');
  element.textContent = label;
  element.addEventListener('click', callback);
  return element;
}
function artwork(id) {
  const tile = TradeRoutes.folderArt.get(id);
  if (!tile) return null;
  const { file, columns, rows, index } = tile;
  const icon = document.createElement('span');
  icon.className = 'folderArt';
  const x = (index % columns) * 100 / Math.max(1, columns - 1);
  const y = Math.floor(index / columns) * 100 / Math.max(1, rows - 1);
  icon.style.backgroundImage = 'url("art/' + file + '")';
  icon.style.backgroundSize = (columns * 100) + '% ' + (rows * 100) + '%';
  icon.style.backgroundPosition = x + '% ' + y + '%';
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}
function coverFor(folder) {
  const uploaded = TradeRoutes.folderImage(folder.image);
  return uploaded ? Object.assign(document.createElement('img'), { src: uploaded, alt: '' }) :
    artwork(TradeRoutes.folderPreset(folder.preset));
}
function previewCover() {
  const preview = byId('folderPreview');
  const cover = coverFor(folderDraft);
  preview.replaceChildren(...(cover ? [cover] : []));
  preview.hidden = !cover;
  byId('removeCover').hidden = !folderDraft.image;
  for (const button of byId('folderPresets').children) {
    button.setAttribute('aria-pressed', String(!folderDraft.image && button.dataset.preset === folderDraft.preset));
  }
}
function editFolder(folder, selectForSearch = false) {
  folderDraft = {
    original: folder?.name || '', image: folder?.image || '',
    preset: TradeRoutes.folderPreset(folder?.preset), selectForSearch
  };
  byId('folderTitle').textContent = folder ? 'Edit folder' : 'New folder';
  byId('folderName').value = folder?.name || '';
  renderCategoryOptions(folder?.categoryId || '');
  byId('folderFile').value = '';
  byId('folderError').textContent = '';
  previewCover();
  byId('folderDialog').showModal();
}
function renderCategoryOptions(selected = byId('folderCategory').value) {
  const select = byId('folderCategory');
  select.replaceChildren(new Option('Uncategorized', ''), ...data.categories.map(category =>
    new Option(category.name + (category.archived ? ' (archived)' : ''), category.id)));
  select.value = data.categories.some(category => category.id === selected) ? selected : '';
}
function editCategory(category) {
  categoryDraftId = category?.id;
  byId('categoryTitle').textContent = category ? 'Rename category' : 'New category';
  byId('categoryName').value = category?.name || '';
  byId('categoryError').textContent = '';
  byId('categoryDialog').showModal();
}
async function deleteCategory(category) {
  if (!await confirmAction('Delete “' + category.name + '”? Its folders will move to Uncategorized.')) return;
  try {
    await command('category-delete', { id: category.id });
    status('Category deleted.');
  } catch (error) { status(error.message); }
}
async function deleteFolder(folder) {
  if (!await confirmAction('Delete “' + folder.name + '”? Its searches will move to Unfiled.')) return;
  try {
    await command('folder-delete', { name: folder.name });
    status('Folder deleted.');
  } catch (error) { status(error.message); }
}
async function move(item, target, after) {
  try { await command('reorder', { url: item.url, target: target.url, after }); }
  catch (error) { status(error.message); }
}
function addSorting(row, item, siblings, index) {
  const handle = document.createElement('button');
  handle.className = 'dragHandle';
  handle.textContent = '⠿';
  handle.title = 'Drag to reorder, or use Alt + Up / Down';
  handle.setAttribute('aria-label', 'Reorder ' + item.name);
  handle.draggable = true;
  handle.addEventListener('dragstart', event => {
    dragItem = item;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', item.name);
  });
  handle.addEventListener('dragend', () => { dragItem = undefined; });
  handle.addEventListener('keydown', async event => {
    if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const after = event.key === 'ArrowDown';
    const target = siblings[index + (after ? 1 : -1)];
    if (!target || target.pinned !== item.pinned) return;
    await move(item, target, after);
    Array.from(document.querySelectorAll('.row')).find(candidate => candidate.dataset.url === item.url)
      ?.querySelector('.dragHandle').focus();
  });
  const acceptsDrop = () => dragItem && dragItem !== item &&
    dragItem.folder === item.folder && dragItem.pinned === item.pinned;
  const afterMiddle = event => event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
  const clearMark = () => { delete row.dataset.drop; };
  row.dataset.url = item.url;
  row.addEventListener('dragover', event => {
    if (!acceptsDrop()) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    row.dataset.drop = afterMiddle(event) ? 'after' : 'before';
  });
  row.addEventListener('dragleave', event => {
    if (!row.contains(event.relatedTarget)) clearMark();
  });
  row.addEventListener('drop', event => {
    clearMark();
    if (!acceptsDrop()) return;
    event.preventDefault();
    const moved = dragItem;
    dragItem = undefined;
    void move(moved, item, afterMiddle(event));
  });
  row.prepend(handle);
}
function setGroupOpen(title, open) {
  title.closest('.folderGroup, .categoryGroup').lastElementChild.hidden = !open;
  title.setAttribute('aria-expanded', String(open));
}
function syncOpenGroups() {
  if (view !== 'saved' || byId('filter').value.trim()) return;
  const names = new Set(data.openFolders);
  for (const title of byId('list').querySelectorAll('.folderToggle')) {
    setGroupOpen(title, names.has(title.dataset.folderName));
  }
  const ids = new Set(data.openCategories);
  for (const title of byId('list').querySelectorAll('.categoryToggle')) {
    setGroupOpen(title, ids.has(title.dataset.categoryId));
  }
}
function dropTarget(element, marker, drop) {
  element.ondragover = event => {
    const position = marker(event);
    if (!position) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    element.dataset.drop = position;
  };
  element.ondragleave = event => {
    if (!element.contains(event.relatedTarget)) delete element.dataset.drop;
  };
  element.ondrop = async event => {
    delete element.dataset.drop;
    const position = marker(event);
    if (!position) return;
    event.preventDefault();
    event.stopPropagation();
    try { await drop(position); }
    catch (error) { status(error.message); }
  };
}
function dropPosition(event, element) {
  return event.clientY > element.getBoundingClientRect().top + element.offsetHeight / 2 ? 'after' : 'before';
}
function moveFolderToCategory(categoryId) {
  const name = dragFolder;
  dragFolder = undefined;
  return command('folder-reorder', { name, categoryId });
}
function appendCategory(list, category, folders, addFolder, filtered) {
  const section = document.createElement('section');
  section.className = 'categoryGroup';
  const header = document.createElement('div');
  header.className = 'categoryHeader';
  const contents = document.createElement('div');
  contents.className = 'categoryContents';
  const title = button(category.name, async () => {
    const open = contents.hidden;
    setGroupOpen(title, open);
    if (filtered) return;
    try { await command('category-expansion', { id: category.id, open }); }
    catch (error) { syncOpenGroups(); status(error.message); }
  });
  title.className = 'categoryToggle';
  title.dataset.categoryId = category.id;
  contents.hidden = !filtered && !data.openCategories.includes(category.id);
  title.setAttribute('aria-expanded', String(!contents.hidden));
  if (!filtered) {
    title.draggable = true;
    title.title = 'Drag to reorder this category';
    title.ondragstart = event => {
      dragCategory = category.id;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', category.name);
    };
    title.ondragend = () => { dragCategory = undefined; };
    dropTarget(header, event => dragFolder ? 'inside' :
      dragCategory && dragCategory !== category.id && dropPosition(event, header), position => {
      if (position === 'inside') return moveFolderToCategory(category.id);
      const id = dragCategory;
      dragCategory = undefined;
      return command('category-reorder', { id, target: category.id, after: position === 'after' });
    });
  }
  const menu = document.createElement('details');
  menu.className = 'folderOptions';
  const summary = document.createElement('summary');
  summary.textContent = 'More';
  menu.append(summary, button(category.archived ? 'Restore category' : 'Archive category', async () => {
    try { await command('category-archive', { id: category.id }); }
    catch (error) { status(error.message); }
  }), button('Export category', () => exportCategory(category)),
  button('Delete category', () => deleteCategory(category)));
  header.append(title, button('Edit', () => editCategory(category)), menu);
  for (const folder of folders) addFolder(contents, folder);
  if (!folders.length) contents.textContent = 'No folders in this category.';
  section.append(header, contents);
  list.append(section);
}
function appendFolder(list, folder, items, query) {
  const section = document.createElement('section');
  section.className = 'folderGroup';
  const header = document.createElement('div');
  header.className = 'folderHeader';
  const title = button(folder.name || 'Unfiled', async () => {
    const open = rows.hidden;
    setGroupOpen(title, open);
    if (query) return;
    try { await command('folder-expansion', { name: folder.name, open }); }
    catch (error) {
      syncOpenGroups();
      status(error.message);
    }
  });
  title.className = 'folderToggle';
  title.dataset.folderName = folder.name;
  const cover = folder.name && coverFor(folder);
  if (cover) title.prepend(cover);
  header.append(title);
  if (folder.name) {
    title.draggable = !query;
    title.title = 'Drag to reorder or move this folder';
    title.ondragstart = event => {
      if (!title.draggable) return;
      dragFolder = folder.name;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', folder.name);
    };
    title.ondragend = () => { dragFolder = undefined; };
    dropTarget(header, event => dragFolder && dragFolder !== folder.name && dropPosition(event, header), position => {
      const name = dragFolder;
      dragFolder = undefined;
      return command('folder-reorder', { name, target: folder.name, after: position === 'after' });
    });
    header.append(button('Edit', () => editFolder(folder)), button('Delete', () => deleteFolder(folder)));
    const menu = document.createElement('details');
    menu.className = 'folderOptions';
    const summary = document.createElement('summary');
    summary.textContent = 'More';
    menu.append(summary, button(folder.archived ? 'Restore folder' : 'Archive folder', async () => {
      try { await command('folder-archive', { name: folder.name }); }
      catch (error) { status(error.message); }
    }), button('Export folder', () => downloadBackup({
      version: 3, saved: data.saved.filter(item => item.folder === folder.name), folders: [folder]
    }, 'poe-trade-folder.json')));
    header.append(menu);
  }
  const rows = document.createElement('div');
  rows.hidden = !query && !data.openFolders.includes(folder.name);
  title.setAttribute('aria-expanded', String(!rows.hidden));
  items.forEach((item, index) => {
    const row = renderRow(item);
    if (!row) return;
    if (!query) addSorting(row, item, items, index);
    rows.append(row);
  });
  if (!items.length) rows.textContent = 'No saved searches in this folder.';
  section.append(header, rows);
  list.append(section);
}
function render() {
  const query = byId('filter').value.trim().toLowerCase();
  const gameItems = (data[view] || []).filter(item => activeGame ?
    TradeRoutes.parse(item.url)?.game === activeGame : !embedded);
  const results = gameItems.filter(item =>
    [item.name, item.league, item.folder, item.notes].some(value => value?.toLowerCase().includes(query)));
  const list = byId('list');
  list.replaceChildren();
  const folders = TradeRoutes.folderList(data.folders, data.saved);
  byId('folderActions').hidden = view !== 'saved';
  if (view === 'saved') {
    const showArchived = byId('showArchived').checked;
    const visibleFolders = folders.filter(folder => showArchived || !folder.archived);
    const ids = new Set(data.categories.map(category => category.id));
    const group = (name, source = results) => source.filter(item => item.folder === name)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
    const matches = folder => !query || folder.name.toLowerCase().includes(query) ||
      results.some(item => item.folder === folder.name);
    for (const category of data.categories.filter(category => showArchived || !category.archived)) {
      const nameMatches = Boolean(query && category.name.toLowerCase().includes(query));
      const members = visibleFolders.filter(folder => folder.categoryId === category.id && (nameMatches || matches(folder)));
      if (!query || nameMatches || members.length) {
        appendCategory(list, category, members, (parent, folder) =>
          appendFolder(parent, folder, group(folder.name, nameMatches ? gameItems : results), query), query);
      }
    }
    if (!query && data.categories.length) {
      const label = document.createElement('p');
      label.className = 'uncategorizedLabel';
      label.textContent = 'Uncategorized';
      dropTarget(label, () => dragFolder && 'inside', () => moveFolderToCategory(''));
      list.append(label);
    }
    for (const folder of visibleFolders.filter(folder => !ids.has(folder.categoryId) && matches(folder))) {
      appendFolder(list, folder, group(folder.name), query);
    }
    const unfiled = group('');
    if (unfiled.length) appendFolder(list, { name: '', image: '' }, unfiled, query);
  } else {
    for (const item of results) {
      const row = renderRow(item);
      if (row) list.append(row);
    }
  }
  if (!list.childElementCount) {
    list.textContent = query ? 'No matching searches.' :
      view === 'recent' ? 'Run a trade search to see it here.' : 'Save a search or create a folder to get started.';
  }
}
function renderRow(item) {
    const route = TradeRoutes.parse(item.url);
    if (!route) return;
    const row = document.createElement('div');
    row.className = 'row';
    const info = document.createElement('div');
    const link = document.createElement('a');
    link.href = route.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = item.pinned ? '★ ' + item.name : item.name;
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openTab(route.url).catch(error => status(error.message));
    });
    const details = document.createElement('small');
    const time = item.time ? new Date(item.time).toLocaleString() : '';
    details.textContent = [item.folder, 'PoE ' + route.game, route.league, time].filter(Boolean).join(' · ');
    row.classList.toggle('completed', item.completed === true);
    info.append(link, details);
    if (item.notes) info.append(Object.assign(document.createElement('small'), { textContent: item.notes }));
    const actions = document.createElement('div');
    actions.className = 'actions';
    const copy = button('Copy', () => copySearch(route.url, copy));
    copy.setAttribute('aria-label', 'Copy link for ' + item.name);
    actions.append(copy);
    const existing = data.saved.find(saved => saved.url === route.url);
    actions.append(button(existing ? 'Edit' : 'Save', () => edit({ ...(existing || item), locked: true })));
    if (view === 'saved') {
      const done = button(item.completed ? '↶' : '✓', async () => {
        try { await command('complete', { url: route.url }); }
        catch (error) { status(error.message); }
      });
      done.title = item.completed ? 'Mark as incomplete' : 'Mark as complete';
      done.setAttribute('aria-label', done.title);
      actions.append(done);
    }
    if (view === 'saved') actions.append(button('Remove', async () => {
      if (!await confirmAction('Remove “' + item.name + '” from saved searches?')) return;
      try { await command('remove', { url: route.url }); status('Search removed.'); }
      catch (error) { status(error.message); }
    }));
    row.append(info, actions);
    return row;
}
function select(tab) {
  view = tab;
  for (const name of tabs) byId(name + 'Tab').setAttribute('aria-pressed', String(name === view));
  byId('library').hidden = view === 'tools';
  byId('tools').hidden = view !== 'tools';
  if (view !== 'tools') render();
}
function calculate() {
  const amount = byId('amount').valueAsNumber;
  const rate = byId('rate').valueAsNumber;
  const total = amount * rate;
  byId('converted').textContent = Number.isFinite(total) && amount >= 0 && rate > 0
    ? new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 }).format(total) + ' target orbs'
    : 'Enter a positive exchange rate.';
}
byId('trade').onclick = () => openTab(TradeRoutes.home).catch(error => status(error.message));
byId('trade1').onclick = () => openTab(TradeRoutes.home1).catch(error => status(error.message));
byId('copySearch').onclick = event => copySearch(active?.url, event.currentTarget);
byId('capture').onclick = () => {
  const item = data.saved.find(item => item.url === active?.url);
  const suggested = active?.suggestion || data.recent.find(entry => entry.url === active?.url)?.name || active?.label;
  edit(item ? { ...item, locked: true } : active && { url: active.url, name: suggested, locked: true });
  if (active && !item) byId('name').select();
};
byId('cancel').onclick = () => { byId('editor').hidden = true; };
byId('newFolder').onclick = () => editFolder();
byId('newSearchFolder').onclick = () => editFolder(undefined, true);
byId('newCategory').onclick = () => editCategory();
byId('cancelCategory').onclick = () => byId('categoryDialog').close();
byId('categoryForm').onsubmit = async event => {
  event.preventDefault();
  const submit = event.currentTarget.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    await command('category-save', { id: categoryDraftId, name: byId('categoryName').value });
    byId('categoryDialog').close();
    status('Category saved.');
  } catch (error) { byId('categoryError').textContent = error.message; }
  finally { submit.disabled = false; }
};
for (const [id, { label }] of [...TradeRoutes.folderArt, ['', { label: 'No artwork' }]]) {
  const control = button(label, () => {
    folderDraft.preset = id;
    folderDraft.image = '';
    byId('folderFile').value = '';
    previewCover();
  });
  control.type = 'button';
  control.dataset.preset = id;
  control.title = label;
  control.setAttribute('aria-label', label);
  const icon = artwork(id);
  if (icon) control.replaceChildren(icon);
  byId('folderPresets').append(control);
}
byId('cancelFolder').onclick = () => byId('folderDialog').close();
byId('removeCover').onclick = () => {
  folderDraft.image = '';
  byId('folderFile').value = '';
  previewCover();
};
byId('folderFile').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  const draft = folderDraft;
  const submit = byId('folderForm').querySelector('[type=submit]');
  const presets = [...byId('folderPresets').children];
  for (const control of presets) control.disabled = true;
  submit.disabled = event.target.disabled = byId('removeCover').disabled = true;
  byId('folderError').textContent = '';
  let bitmap;
  try {
    if (file.size > 12_000_000) throw new Error('Choose an image under 12 MB.');
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = TradeRoutes.folderImage(canvas.toDataURL('image/webp', 0.82));
    if (!image) throw new Error('Choose a smaller image.');
    if (folderDraft === draft) {
      draft.image = image;
      previewCover();
    }
  } catch (error) { byId('folderError').textContent = error.message; }
  finally {
    bitmap?.close();
    submit.disabled = event.target.disabled = byId('removeCover').disabled = false;
    for (const control of presets) control.disabled = false;
  }
};
byId('folderForm').onsubmit = async event => {
  event.preventDefault();
  const submit = event.currentTarget.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    const { selectForSearch, ...folder } = folderDraft;
    const name = byId('folderName').value.trim();
    await command('folder-save', { ...folder, name, categoryId: byId('folderCategory').value });
    if (selectForSearch) {
      Object.assign(data, await chrome.storage.local.get('folders'));
      renderFolderOptions(name);
    }
    byId('folderDialog').close();
    status('Folder saved.');
  } catch (error) { byId('folderError').textContent = error.message; }
  finally { submit.disabled = false; }
};
byId('editor').onsubmit = async event => {
  event.preventDefault();
  const item = formItem();
  if (!TradeRoutes.parse(item.url)) return status('Use a completed PoE trade search URL.');
  const submit = byId('editor').querySelector('[type=submit]');
  submit.disabled = true;
  try {
    await command('save', { item });
    byId('editor').hidden = true;
    byId('filter').value = '';
    select('saved');
    status('Search saved.');
  } catch (error) { status(error.message); }
  finally { submit.disabled = false; }
};
for (const tab of tabs) byId(tab + 'Tab').onclick = () => select(tab);
byId('filter').oninput = render;
byId('showArchived').onchange = render;
byId('collapseFolders').onclick = async () => {
  const visible = [...byId('list').querySelectorAll(':is(.folderToggle, .categoryToggle)[aria-expanded="true"]')];
  for (const title of visible) setGroupOpen(title, false);
  if (byId('filter').value.trim()) return;
  try { await command('folders-collapse'); }
  catch (error) {
    syncOpenGroups();
    status(error.message);
  }
};
byId('rate').oninput = byId('amount').oninput = calculate;
async function downloadBackup(payload, filename) {
  const file = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const href = URL.createObjectURL(file);
  try {
    await chrome.downloads.download({ url: href, filename, conflictAction: 'uniquify' });
    status('Backup sent to your browser’s downloads.');
  } catch (error) {
    status('Could not download the backup. ' + error.message);
  } finally {
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
}
function exportCategory(category) {
  const folders = TradeRoutes.folderList(data.folders, data.saved).filter(folder => folder.categoryId === category.id);
  const names = new Set(folders.map(folder => folder.name));
  return downloadBackup({
    version: 4, categories: [category], folders, saved: data.saved.filter(item => names.has(item.folder))
  }, 'poe-trade-category.json');
}
byId('backup').onclick = () => downloadBackup({
  version: 4, saved: data.saved, folders: TradeRoutes.folderList(data.folders, data.saved), categories: data.categories,
  recent: data.recent, settings: data.settings, sidebarOpen: data.sidebarOpen,
  openFolders: data.openFolders, openCategories: data.openCategories
}, 'poe-trade-kit-' + new Date().toISOString().slice(0, 10) + '.json');
async function importBackup(payload) {
  if (![1, 2, 3, 4].includes(payload?.version) || !Array.isArray(payload.saved) ||
      (payload.version >= 2 && !Array.isArray(payload.folders)) ||
      (payload.version === 4 && !Array.isArray(payload.categories))) throw new Error('Select a Trade Kit backup.');
  const backup = payload.version >= 3 ? {
    recent: payload.recent, settings: payload.settings, sidebarOpen: payload.sidebarOpen,
    openFolders: payload.openFolders, openCategories: payload.openCategories
  } : undefined;
  const result = await command('import', { items: payload.saved, folders: payload.folders, categories: payload.categories, backup });
  status('Imported ' + result.added + ' searches, ' + (result.foldersAdded || 0) + ' folders, and ' +
    (result.categoriesAdded || 0) + ' categories. Invalid links skipped: ' + result.skipped + '.');
}
function legacyBackup(text) {
  const league = byId('legacyLeague').value.trim() || active?.league;
  if (!league) throw new Error('Enter the league used by the original Better Trading searches.');
  let archived = false;
  const folders = [];
  const saved = [];
  for (const line of text.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean)) {
    if (/^-{10,}$/.test(line)) { archived = true; continue; }
    const version = Number(line.match(/^[23]:/)?.[0][0] || 1);
    const raw = atob(version === 1 ? line : line.slice(2));
    const folder = JSON.parse(version === 1 ? raw : new TextDecoder().decode(Uint8Array.from(raw, char => char.charCodeAt(0))));
    if (typeof folder.tit !== 'string' || !Array.isArray(folder.trs)) throw new Error('Invalid Better Trading folder.');
    const name = folder.tit.trim().slice(0, 60);
    folders.push({ name, archived });
    for (const trade of folder.trs) {
      const parts = trade.loc.split(':');
      const game = version === 3 ? parts.shift() : '1';
      const [type, id] = parts;
      if (!['1', '2'].includes(game) || !['search', 'exchange'].includes(type) || !/^[a-z0-9_%+=-]+$/i.test(id || '')) continue;
      const base = game === '2' ? TradeRoutes.home : TradeRoutes.home1;
      const url = base + '/' + type + (game === '2' ? '/poe2/' : '/') + encodeURIComponent(league) + '/' + id;
      saved.push({ name: trade.tit, folder: name, url });
    }
  }
  if (!folders.length) throw new Error('No Better Trading folders found.');
  return { version: 3, saved, folders };
}
byId('legacyImport').onclick = async () => {
  try { await importBackup(legacyBackup(byId('legacyText').value)); }
  catch (error) { status(error.message); }
};
byId('restore').onclick = () => byId('file').click();
byId('file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 16_000_000) throw new Error('Select a JSON backup under 16 MB.');
    const contents = (await file.text()).trim();
    await importBackup(contents.startsWith('{') ? JSON.parse(contents) : legacyBackup(contents));
  } catch (error) { status(error.message); }
};
byId('clear').onclick = async () => {
  if (!await confirmAction('Clear all recent searches?')) return;
  try { await command('clear'); status('Recent searches cleared.'); }
  catch (error) { status(error.message); }
};
chrome.storage.onChanged.addListener(changes => {
  for (const key of ['saved', 'recent', 'folders', 'categories', 'openFolders', 'openCategories']) {
    if (changes[key]) data[key] = changes[key].newValue || [];
  }
  if (changes.saved || changes.folders || changes.categories) renderFolderOptions();
  if (changes.categories) renderCategoryOptions();
  if (changes.sidebarOpen) data.sidebarOpen = changes.sidebarOpen.newValue;
  if (changes.openFolders || changes.openCategories) syncOpenGroups();
  if (changes.settings) {
    data.settings = changes.settings.newValue || {};
    renderSettings();
  }
  if (view !== 'tools' && (changes.saved || changes.folders || changes.recent || changes.categories)) render();
});
if (embedded) setActive(null);
function renderSettings() {
  const controls = Object.entries(TradeRoutes.featureNames).map(([key, title]) => {
    const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: data.settings[key] !== false });
    input.onchange = async () => {
      try { await command('settings', { settings: { [key]: input.checked } }); }
      catch (error) { status(error.message); renderSettings(); }
    };
    const label = document.createElement('label');
    label.className = 'check';
    label.append(input, title);
    return label;
  });
  byId('featureSettings').replaceChildren(...controls);
}
Promise.all([chrome.storage.local.get(['saved', 'recent', 'folders', 'categories', 'settings', 'sidebarOpen', 'openFolders', 'openCategories']),
  embedded ? [] : chrome.tabs.query({ active: true, currentWindow: true })])
  .then(([stored, current]) => {
    data = { ...data, ...stored };
    renderFolderOptions();
    if (!embedded) setActive(current[0]?.url);
    render();
    renderSettings();
    calculate();
  }).catch(error => status(error.message));
