globalThis.TradeEnhancements = (() => {
  const resultSelector = '.resultset .row[data-id], .results .row[data-id]';
  const resultTitles = resultSelector.split(', ').map(selector => selector + ' .itemHeader').join(', ');
  const statSelector = '.search-advanced-pane .filter-group-body .filter:not(.disabled) .filter-title';
  const modSelector = '.explicitMod,.pseudoMod,.implicitMod,.fracturedMod,.craftedMod,.enchantMod,.runeMod';
  const statInput = '.search-advanced-pane .filter-group-body .multiselect__input, .search-advanced-pane input[placeholder="Add Stat Filter"]';
  const currencyKey = text => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const pins = new Map();
  const expanded = new Set();
  let settings = {};
  let route;
  let prices;
  let priceMarket;
  let refreshTimer;
  let tray;
  let top;
  let statsText;
  let expressions = [];

  function searchName() {
    const input = document.querySelector(TradeRoutes.searchInput);
    const selected = document.querySelector('.search-panel .search-left .multiselect__single, .search-panel .search-left .select2-selection__rendered');
    const name = (input?.value || selected?.textContent || '').replace(/^~/, '').trim();
    const titles = Array.from(document.querySelectorAll(resultTitles), header =>
      (header.innerText || header.textContent).trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (name) {
      const words = name.toLowerCase().split(/\s+/);
      return titles.find(title => words.every(word => title.toLowerCase().includes(word))) || name;
    }
    if (titles.length && titles.every(title => title === titles[0])) return titles[0];
    const category = document.querySelector('.search-advanced-items .filter-property input')?.value;
    return category && category !== 'Any' ? category : '';
  }

  function fuzzy(event) {
    const input = event.target;
    if (settings.fuzzy === false || !event.isTrusted || event.isComposing ||
        !(input instanceof HTMLInputElement) || !input.matches(TradeRoutes.searchInput + ', ' + statInput)) return;
    if (!event.inputType?.startsWith('insert') || !input.value || /^[~\s]/.test(input.value)) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.value = '~' + input.value;
    if (start !== null && end !== null) input.setSelectionRange(start + 1, end + 1);
  }
  document.addEventListener('input', fuzzy, true);

  function decorate(container, className, text, first = false) {
    if (!container) return;
    let element = container.querySelector(':scope > .' + className);
    if (!text) return element?.remove();
    if (!element) {
      element = document.createElement('span');
      element.className = className;
      if (first) container.prepend(element);
      else container.append(element);
    }
    if (element.textContent !== text) element.textContent = text;
  }

  function statExpressions() {
    const text = Array.from(document.querySelectorAll(statSelector), stat => stat.textContent.trim()).join('\n');
    if (text === statsText) return expressions;
    statsText = text;
    expressions = text.split('\n').filter(Boolean).map(value => {
      const pattern = value.replace(/^pseudo\s+/i, '').split('#')
        .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[+-]?\\d+(?:[.,]\\d+)?');
      return new RegExp(pattern, 'i');
    });
    return expressions;
  }

  function refreshPrices() {
    const market = route && settings.prices !== false && !['xbox', 'sony'].includes(route.realm)
      ? route.game + ':' + route.league : null;
    if (priceMarket === market) return;
    priceMarket = market;
    prices = undefined;
    if (!market) return;
    chrome.runtime.sendMessage({ kind: 'rates', url: route.url }).then(result => {
      if (market !== priceMarket || !result?.ok) return;
      prices = result.value;
      schedule();
    }).catch(() => {});
  }

  function priceHint(row) {
    if (!route || !prices) return '';
    const field = row.querySelector('[data-field="price"]');
    const amount = Number.parseFloat(field?.querySelector(':scope > br + span, .price-amount')?.textContent);
    const currency = field?.querySelector('.currency-text span, .currency-text')?.textContent;
    if (!Number.isFinite(amount) || !currency) return '';
    const code = currencyKey(currency);
    const key = ['chaos', 'divine', 'exalted'].includes(code) ? code + '-orb' : code;
    const ratio = prices[key];
    if (!ratio) return '';
    const base = route.game === 1 ? 'chaos-orb' : 'exalted-orb';
    const target = key === base ? 'divine-orb' : base;
    if (!prices[target]) return '';
    const label = { 'divine-orb': 'Divine', 'chaos-orb': 'Chaos', 'exalted-orb': 'Exalted' }[target];
    const format = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 });
    const equivalent = format.format(amount * ratio / prices[target]);
    const whole = Math.floor(amount);
    const remainder = key !== base && whole > 0 && amount > whole
      ? ' · ' + whole + ' ' + currency.trim() + ' + ' + format.format((amount - whole) * ratio / prices[target]) + ' ' + label : '';
    return ' ≈ ' + equivalent + ' ' + label + remainder;
  }

  function updateTray() {
    const results = document.querySelector('.resultset, .results');
    if (!results || !pins.size || settings.pins === false) {
      tray?.remove();
      return;
    }
    if (!tray) {
      tray = document.createElement('details');
      tray.className = 'poe-kit-pins';
      tray.open = true;
    }
    if (tray.nextElementSibling !== results) results.before(tray);
    const summary = document.createElement('summary');
    summary.textContent = 'Pinned listings (' + pins.size + ')';
    const clear = makeButton('Clear pins', () => { pins.clear(); updateTray(); schedule(); });
    tray.replaceChildren(summary, clear);
    for (const [id, snapshot] of pins) {
      const section = document.createElement('div');
      const text = document.createElement('span');
      text.textContent = snapshot;
      section.append(text, makeButton('Unpin', () => { pins.delete(id); updateTray(); schedule(); }));
      tray.append(section);
    }
  }

  function makeButton(label, click) {
    const button = document.createElement('button');
    button.className = 'btn btn-default';
    button.type = 'button';
    button.textContent = label;
    button.onclick = click;
    return button;
  }

  function pinButton(row, actions) {
    let button = actions?.querySelector('.poe-kit-pin');
    if (!actions || settings.pins === false) return button?.remove();
    const id = route?.game + ':' + row.dataset.id;
    const label = pins.has(id) ? 'Unpin' : 'Pin listing';
    if (!button) {
      button = makeButton(label, () => {
        if (pins.has(id)) pins.delete(id);
        else {
          const snapshot = [row.querySelector('.itemHeader')?.textContent, row.querySelector('.price')?.textContent,
            ...Array.from(row.querySelectorAll(modSelector), mod => mod.textContent)]
            .map(line => line?.trim()).filter(Boolean).join('\n');
          if (snapshot) pins.set(id, snapshot);
        }
        updateTray();
        schedule();
      });
      button.classList.add('poe-kit-pin');
      actions.append(button);
    }
    if (button.textContent !== label) button.textContent = label;
  }

  function similarKey(row) {
    const seller = row.querySelector('.profile-link [href], a.pm-btn')?.getAttribute('href');
    const item = row.querySelector('.itemHeader')?.textContent?.trim().replace(/^superior\s+/i, '');
    const price = row.querySelector('[data-field="price"]')?.textContent?.trim();
    return seller && item && price ? JSON.stringify([seller, item, price]) : '';
  }

  function updateGroups(rows) {
    const keys = rows.map(row => settings.groups === false ? '' : similarKey(row));
    let start = 0;
    while (start < rows.length) {
      const key = keys[start];
      let end = start + 1;
      while (key && end < rows.length && keys[end] === key && rows[end].previousElementSibling === rows[end - 1]) end++;
      const id = route?.url + ':' + rows[start].dataset.id + ':' + key;
      const open = expanded.has(id);
      for (let index = start; index < end; index++) {
        const row = rows[index];
        row.classList.toggle('poe-kit-group-hidden', index !== start && !open);
        let button = row.querySelector('.poe-kit-group');
        if (index !== start || end - start < 2) {
          button?.remove();
          continue;
        }
        if (!button) {
          button = makeButton('', () => {
            const grouping = button.dataset.group;
            if (expanded.has(grouping)) expanded.delete(grouping);
            else expanded.add(grouping);
            schedule();
          });
          button.classList.add('poe-kit-group');
          row.querySelector('.details .btns')?.append(button);
        }
        button.dataset.group = id;
        const label = (open ? 'Hide ' : 'Show ') + (end - start - 1) + ' similar';
        if (button.textContent !== label) button.textContent = label;
        button.setAttribute('aria-expanded', String(open));
      }
      start = end;
    }
  }

  function socketHint(row) {
    const icon = row.querySelector('.icon img');
    if (route?.game !== 1 || settings.sockets === false || !icon?.src.includes('/BodyArmours/')) return '';
    const level = Number(row.querySelector('.itemLevel')?.textContent.match(/\d+/)?.[0]);
    const sockets = row.querySelectorAll('.sockets .socket').length;
    if (!level || !sockets) return '';
    const maximum = level >= 50 ? 6 : level >= 35 ? 5 : level >= 25 ? 4 : level >= 2 ? 3 : 2;
    return sockets < maximum ? 'Up to ' + maximum + ' sockets at this item level' : '';
  }

  function enhance() {
    if (!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?trade2?(?:\/|$)/i.test(location.pathname)) return;
    document.documentElement.toggleAttribute('data-poe-kit-listing-style', settings.listingStyle !== false);
    const needles = settings.highlight === false ? [] : statExpressions();
    const rows = [...document.querySelectorAll(resultSelector)];
    for (const row of rows) {
      for (const mod of row.querySelectorAll(modSelector)) {
        mod.classList.toggle('poe-kit-highlight', needles.some(needle => needle.test(mod.textContent)));
      }
      decorate(row.querySelector('.price'), 'poe-kit-equivalent', priceHint(row));
      decorate(row.querySelector('.itemRendered'), 'poe-kit-sockets', socketHint(row), true);
      pinButton(row, row.querySelector('.details .btns'));
    }
    updateGroups(rows);
    if (!tray?.isConnected && pins.size && settings.pins !== false) updateTray();
    if (settings.pins === false) tray?.remove();
    if (settings.top === false) top?.remove();
    else if (rows.length && !top?.isConnected) {
      top = makeButton('Back to top ↑', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
      top.classList.add('poe-kit-top');
      document.body.append(top);
    }
  }

  function schedule() {
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => { refreshTimer = undefined; enhance(); }, 120);
  }
  new MutationObserver(schedule).observe(document.body, { subtree: true, childList: true, characterData: true });
  chrome.storage.local.get('settings').then(data => {
    settings = data.settings || {};
    refreshPrices();
    schedule();
  });
  chrome.storage.onChanged.addListener(changes => {
    if (!changes.settings) return;
    settings = changes.settings.newValue || {};
    refreshPrices();
    schedule();
  });
  function update(next) {
    if (route?.url !== next?.url) expanded.clear();
    route = next;
    refreshPrices();
    schedule();
  }
  return { update, searchName, titles: () => settings.titles !== false };
})();
