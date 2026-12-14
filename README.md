# PoE Trade Kit (`v2.2.0`)

**Fast, local first trading tools, structured bookmark libraries, fuzzy search, and portable backups for Path of Exile 1 and Path of Exile 2.**

* **Website & Documentation:** [https://leuie.github.io/trade-kit/](https://leuie.github.io/trade-kit/)
* **Latest Release Download:** [GitHub Releases (`v2.2.0`)](https://github.com/Leuie/trade-kit/releases/latest)

---

## Who Built This & Who It Is For

PoE Trade Kit is an independent Manifest V3 Chromium browser extension maintained by **Miguel Viddy (`Leuie`)** for Path of Exile 1 and Path of Exile 2 players on desktop Chromium browsers (Brave, Chrome, Edge, Vivaldi, and Opera).

Whether you play Trade League every launch weekend, flip crafting bases, or track dozens of live upgrade searches across multiple characters and leagues, PoE Trade Kit keeps every search organized right inside the official trade site.

## What It Does

* **Unified PoE 1 & PoE 2 Support:** Works directly on `pathofexile.com/trade` and `pathofexile2.com/trade` (including regional trade domains). Saved and Recent tabs automatically scope to the active game, while full backups safely carry links for both games.
* **Right Side Dock & Toolbar Popup:** Access your library directly from the docked panel on the official trade page, or click the toolbar icon to jump straight into either game's trade site with shared live state.
* **Structured Bookmark Library:** Organize searches into **Categories** and **Folders** with drag and drop reordering, pinning, personal notes, completion checkmarks, archiving, instant filtering, and remembered open/closed state across refreshes.
* **Custom & Original Folder Artwork:** Choose from built in original fan illustrations (Chaos Orb default, class portraits, currency, equipment, and offhand icons), upload your own cover image, or select No artwork.
* **Fuzzy Autocomplete (`~`) by Default:** Type naturally into item and stat filters without manually prefixing `~`. Start a query with a leading space for a single exact match, or toggle fuzzy search under **Tools**.
* **Listing Enhancements & Market Conversions:** Cached `poe.ninja` currency estimates in supported PC leagues, a built in manual currency converter when rates are unavailable, stat highlighting, and temporary pinned listing comparisons inside the trade tab.
* **100% Local Backups & Better Trading Migration:** Export your entire library (bookmarks, folder covers, ordering, history, and preferences) to a local JSON file anytime. Import prior Trade Kit backups or migrate directly from original **Better Trading** text backups and folder import codes.

## Why PoE Trade Kit Exists

Trading in Path of Exile often means juggling dozens of complex stat queries across multiple characters, crafting projects, and two games. PoE Trade Kit was built with three principles:

1. **Zero Accounts, Zero Cloud Lock In:** Everything lives in your browser's local storage with portable JSON backups you own completely.
2. **Built for Both Games:** Native support for both Path of Exile 1 and Path of Exile 2 from day one without splitting your workflow.
3. **Lightweight Manifest V3 Architecture:** Pure HTML, CSS, and vanilla JavaScript with zero bloated frameworks and minimal permissions (`storage`, `activeTab`, `downloads`, `clipboardWrite`, and `https://poe.ninja/*` for cached market rates).

---

## Installation & Setup

### First Time Install (Recommended)

1. Download **`poe-trade-kit-v2.2.0.zip`** from the [Latest Release](https://github.com/Leuie/trade-kit/releases/latest) and extract it into a permanent folder on your computer (for example, `C:\Tools\poe-trade-kit\`).
2. Open your Chromium browser's extensions page:
   * Chrome: `chrome://extensions`
   * Brave: `brave://extensions`
   * Edge: `edge://extensions`
   * Vivaldi: `vivaldi://extensions`
   * Opera: `opera://extensions`
3. Turn on **Developer mode** (top right toggle).
4. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
5. Open or refresh `https://www.pathofexile.com/trade` or `https://www.pathofexile2.com/trade`.

### Updating an Existing Installation (Preserve Your Local Data!)

> **Important:** Always keep the exact same unpacked folder path when updating so your browser preserves your extension ID and local storage.

1. Download the new release ZIP.
2. Extract its contents **over your existing unpacked folder**, replacing the older files.
3. Go to your browser's extensions page and click the **Reload** icon on the **PoE Trade Kit** card.
4. Refresh your open PoE trade tab.

---

## Setup Tips & Pro Workflows

* **Quick Exact Search:** Fuzzy search (`~`) is on by default. If you need an exact phrase match once, simply press **Space** before typing your query.
* **Smart Search Naming:** Clicking **Save this search** automatically suggests the full name of a matching item listing when available.
* **Drag & Drop Organization:** Drag a **category name** to reorder categories, drag a **folder name** to reorder folders or drop a folder onto a category (or Uncategorized), and drag a **search handle** to reorder within its folder and pin group.
* **Safe Deletions:** Deleting a category moves its folders to Uncategorized without deleting your searches. Deleting a folder unfiles its searches rather than erasing them.
* **Migrating from Better Trading:** Open **Tools -> Local backup**, enter the **League** your Better Trading links were created in (original Better Trading exports omit league names and completion state), then paste your Better Trading backup text or folder code and click **Import Better Trading text**.
* **Back Up Before Every New League:** Click **Tools -> Download backup** to save a full JSON snapshot of your library, covers, and preferences before league launch.

---

## Attribution & License

* PoE Trade Kit is licensed under the **MIT License** (see [LICENSE](LICENSE)).
* Built in art assets and the header emblem are original fan illustrations.
* Independent extension. Listing selectors and compatibility behavior were informed by the MIT licensed [Better Trading](https://github.com/exile-center/better-trading) project (see [LICENSE-BETTER-TRADING.md](LICENSE-BETTER-TRADING.md)).
* Path of Exile is a registered trademark of Grinding Gear Games. PoE Trade Kit is an independent community tool and is not affiliated with Grinding Gear Games.
