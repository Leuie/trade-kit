globalThis.TradeRoutes = (() => {
  const home = 'https://www.pathofexile.com/trade2';
  const home1 = 'https://www.pathofexile.com/trade';
  const hosts = new Set(['pathofexile.com', 'www.pathofexile.com', 'pathofexile2.com', 'www.pathofexile2.com']);
  function gameFor(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.port || url.username || url.password || !hosts.has(url.hostname)) return null;
      const match = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(trade2?)(?:\/|$)/i);
      return match ? (match[1].toLowerCase() === 'trade2' ? 2 : 1) : null;
    } catch {
      return null;
    }
  }
  function parse(value) {
    if (typeof value !== 'string' || value.length > 32768) return null;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.port || url.username || url.password || !hosts.has(url.hostname)) return null;
      const match = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(trade2?)\/(search|exchange)\/(?:(poe2|xbox|sony)\/)?([^/]+)\/([a-z0-9_%+=-]+)(?:\/(live))?\/?$/i);
      if (!match || /^(poe2|xbox|sony)$/i.test(match[4])) return null;
      const league = decodeURIComponent(match[4]);
      const path = url.pathname.replace(/\/live\/?$/i, '').replace(/\/$/, '');
      return { url: url.origin + path, league, id: match[5], live: Boolean(match[6]),
        game: match[1].toLowerCase() === 'trade2' ? 2 : 1, type: match[2].toLowerCase(), realm: match[3]?.toLowerCase(),
        label: match[5].length > 18 ? league + ' search' : 'Search ' + match[5] };
    } catch {
      return null;
    }
  }
  function folderImage(value) {
    return typeof value === 'string' && value.length <= 150000 &&
      /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : '';
  }
  const artSheets = [
    { file: 'folder-art.png', columns: 4, rows: 4, tiles: [
      ['marauder', 'Marauder'], ['ranger', 'Ranger'], ['witch', 'Witch'], ['duelist', 'Duelist'],
      ['templar', 'Templar'], ['shadow', 'Shadow'], ['scion', 'Scion'], ['warrior', 'Warrior'],
      ['mercenary', 'Mercenary'], ['monk', 'Monk'], ['sorceress', 'Sorceress'], ['huntress', 'Huntress'],
      ['chaos', 'Chaos Orb'], ['divine', 'Divine Orb'], ['exalted', 'Exalted Orb'], ['mirror', 'Mirror of Kalandra']
    ] },
    { file: 'equipment-art.png', columns: 3, rows: 3, tiles: [
      ['helmet', 'Helmet'], ['body-armour', 'Body Armour'], ['jewelry', 'Jewelry'],
      ['weapons', 'Weapons'], ['shields', 'Shields'], ['boots', 'Boots'],
      ['belts', 'Belts'], ['flasks', 'Flasks'], ['jewels', 'Jewels (socketables)']
    ] },
    { file: 'offhand-art.png', columns: 2, rows: 1, tiles: [
      ['focus', 'Focus'], ['talisman', 'Talisman']
    ] }
  ];
  const folderArt = new Map(artSheets.flatMap(({ file, columns, rows, tiles }) =>
    tiles.map(([id, label], index) => [id, { label, file, columns, rows, index }])));
  function folderPreset(value) {
    return value === '' || folderArt.has(value) ? value : 'chaos';
  }
  function folderList(folders, saved) {
    const byName = new Map(folders.map(folder => [folder.name, folder]));
    for (const { folder } of saved) {
      if (folder && !byName.has(folder)) byName.set(folder, { name: folder, image: '' });
    }
    return [...byName.values()];
  }
  const featureNames = {
    fuzzy: 'Fuzzy search by default', highlight: 'Highlight searched modifiers',
    prices: 'Equivalent prices from poe.ninja', pins: 'Pin listings for comparison',
    groups: 'Group similar listings', sockets: 'Show maximum sockets in PoE 1',
    titles: 'Name trade tabs and mark live searches', top: 'Back-to-top button',
    listingStyle: 'Keep listing utility buttons visible'
  };
  const searchInput = '.search-panel .search-bar .search-left input';
  return { home, home1, parse, gameFor, folderImage, folderList, folderArt, folderPreset, featureNames, searchInput };
})();
