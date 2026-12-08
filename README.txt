NESCO PWA â€” VERSION 1.1

CONTENTS
- index.html: app structure
- styles.css: responsive dark/light UI
- app.js: tasks, notes, XP/levels, focus timer, local storage, navigation
- manifest.webmanifest: install metadata (unchanged)
- sw.js: offline cache
- icons/: app icons (icon-192.png, icon-512.png)

DEPLOY / UPDATE (phone only)
1. Open your nesco repository on github.com in your phone browser.
2. Open a file (index.html, styles.css, app.js, sw.js, README.txt) > pencil icon (Edit) > select all, paste the new contents > Commit changes.
3. Cloudflare Pages redeploys automatically (about a minute).
4. Open Nesco and reload once. No need to clear storage or reinstall.

CACHE VERSION
sw.js serves fresh code whenever you are online and uses its saved copy only when offline.
If a device ever seems stuck on an old version, change VERSION='v2' in sw.js to 'v3', commit, and reload the app twice.
Changing the cache version never touches your saved tasks, notes or XP.

YOUR DATA
- Stored in this browser under the key "nesco-data-v1". The key has not changed.
- On first run of v1.1 your data is upgraded in place; an untouched copy of the old data is kept under "nesco-data-v1-premigration".
- If saved data is ever unreadable, it is not overwritten on load; a copy is kept under "nesco-data-v1-recovery".
- Clearing browser/site data can still erase everything. Use Settings > Export regularly.
- Data does not sync between devices.

XP AND LEVELS
- Completing a task gives 10 XP, once per task. Un-completing and re-completing gives nothing more.
- Deleting a task or using "Clear data" keeps your XP.
- Level 1 needs 100 XP; each later level needs 25 XP more than the one before.

FOCUS TIMER
- The timer keeps correct time using the device clock. It does not survive closing the app.
- A completion alert needs the app to be running. Allow notifications when asked to also get a system notification.
