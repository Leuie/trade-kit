globalThis.TradeSidebar = (() => {
  const attribute = 'data-poe2-trade-kit-open';
  const frameUrl = chrome.runtime.getURL('panel.html');
  const frameOrigin = new URL(frameUrl).origin;
  let dock;
  let frame;
  let toggle;
  let open;
  let latest;

  function publish() {
    frame?.contentWindow?.postMessage({ kind: 'poe2-kit-route', ...latest }, frameOrigin);
  }

  function setOpen(value) {
    open = value;
    if (!dock) return;
    frame.hidden = !open;
    toggle.textContent = open ? 'Hide Trade Kit' : 'Open Trade Kit';
    toggle.setAttribute('aria-expanded', String(open));
    document.documentElement.toggleAttribute(attribute, open);
  }

  function mount() {
    dock = document.createElement('div');
    dock.id = 'poe2-trade-kit-dock';
    const shadow = dock.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      :host { position: fixed; z-index: 2147483647; top: 0; right: 0; display: grid;
        justify-items: end; width: min(380px, 100vw); color-scheme: dark; pointer-events: none; }
      button, iframe { pointer-events: auto; }
      button { font: 600 13px system-ui; background: #252820; color: #f2d39a;
        border: 1px solid #5d6051; width: 100%; min-height: 35px; cursor: pointer; }
      button[aria-expanded="false"] { width: auto; margin: 8px; padding: 7px 12px; border-radius: 6px; }
      button:focus-visible { outline: 2px solid #f2ce82; outline-offset: -3px; }
      iframe { width: 100%; height: calc(100dvh - 35px); border: 0;
        border-left: 1px solid #414537; box-sizing: border-box; background: #171816; }
      [hidden] { display: none; }
    `;
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', 'poe2-trade-kit-panel');
    toggle.addEventListener('click', () => {
      setOpen(!open);
      chrome.storage.local.set({ sidebarOpen: open }).catch(() => {});
    });
    frame = document.createElement('iframe');
    frame.id = 'poe2-trade-kit-panel';
    frame.title = 'PoE Trade Kit sidebar';
    frame.allow = 'clipboard-write';
    frame.src = frameUrl;
    frame.addEventListener('load', publish);
    shadow.append(style, toggle, frame);
    document.documentElement.append(dock);
    setOpen(open ?? matchMedia('(min-width: 1100px)').matches);
  }

  function update(url, name) {
    latest = { url, name };
    const path = new URL(url).pathname;
    if (!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?trade2?(?:\/|$)/i.test(path)) {
      if (dock) {
        dock.remove();
        dock = frame = toggle = undefined;
        document.documentElement.removeAttribute(attribute);
      }
      return;
    }
    if (!dock) mount();
    publish();
  }

  chrome.storage.onChanged.addListener(changes => {
    if (changes.sidebarOpen) setOpen(changes.sidebarOpen.newValue);
  });
  chrome.storage.local.get('sidebarOpen').then(({ sidebarOpen }) => {
    if (typeof sidebarOpen === 'boolean') setOpen(sidebarOpen);
  });
  return { update };
})();
