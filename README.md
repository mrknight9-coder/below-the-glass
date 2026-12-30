# Below the Glass · Delvers

A character builder, party tracker and GM toolkit for a *Heart: The City Beneath* campaign. It runs as a static site, so it works on GitHub Pages with no server.

- **Characters:** six slots. Pick a calling and class, then abilities (including a major's minor upgrades). The page checks the rules as you go and shows hover/tap tooltips for every ability. Players write two beats; ticking a beat as hit opens a picker for the advance it earns. Each character has a printable sheet.
- **Tracker:** the GM's table view. Dice pool roller, delve resistance with lamps, boons and banes, events, and stress/fallout per character (Mark rolls the stress die and checks fallout for you).
- **GM view:** party roll-up (beats in play, skill and domain coverage, gaps, calling answers), plus rollers, Deranged Scrawlings tables you fill in yourself, a rules quick-reference and a landmark/adversary index.

## Two ways to run it

| | Local mode | Shared mode (Firebase) |
|---|---|---|
| Setup | None | ~15 minutes, free tier |
| Who can use it | One browser (yours) | You and your players, live |
| Sign-in | None | Google account |
| Backups | Export/Import buttons | Stored in Firestore |

The site starts in **local mode**. Add Firebase when you want players to fill in their own characters.

## 1. Put it on GitHub Pages

1. Create a repository, for example `below-the-glass`.
2. Upload every file in this folder (including the empty `.nojekyll`).
3. In the repo go to **Settings → Pages**. Choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then **Save**.
4. After a minute the site is live at `https://<your-username>.github.io/below-the-glass/`.

> **Public vs private:** GitHub Pages sites are public, even from a private repo (a private repo needs a paid plan to use Pages). The page contains only paraphrased rule summaries and page numbers, but if you'd rather not publish it, keep the repo private and use another free static host that supports passwords, or run it locally (just open `index.html`).

## 2. Try it locally first (optional)

Open `index.html` in a browser. Local mode saves to that browser. Use **Export backup** before clearing browser data.

## 3. Turn on shared mode with Firebase

1. Go to <https://console.firebase.google.com>, click **Add project**, and follow the prompts. Analytics isn't needed.
2. **Build → Authentication → Get started → Sign-in method:** enable **Google**.
3. **Authentication → Settings → Authorized domains:** add `<your-username>.github.io`.
4. **Build → Firestore Database → Create database:** production mode, any region.
5. **Project settings (gear) → General → Your apps → Web (`</>`):** register an app. Copy the `firebaseConfig` values into `config.js` under `firebase:`.
6. Commit `config.js` and open the site. Click **Sign in with Google**. The bar at the top shows **Your id**; copy it.
7. Paste that id into `gmUids` in `config.js`, and in place of `GM_UID_HERE` in `firestore.rules`.
8. **Firestore → Rules:** paste the whole of `firestore.rules` and click **Publish**.
9. Commit `config.js` again. You're now the GM: you can edit every slot, run the tracker and see the GM-only tables.

The Firebase web config isn't a secret. The security rules are what protect the data.

**Keeping strangers out:** by default anyone who signs in with Google can claim a free slot. To limit it to your group, edit `isMember()` in `firestore.rules` to list your players' email addresses, and publish the rules again.

## How access works in shared mode

- **Players** see all six slots, claim one, and can edit only their own. They can see the tracker but not change it.
- **The GM** (ids in `gmUids` and in the rules) edits everything, runs the tracker, and reads and writes the Deranged Scrawlings fill-ins.
- Firestore's free tier is far more than a gaming group needs.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `style.css` | Styling |
| `app.js` | The app |
| `data.js` | Class, ability and calling data (paraphrased summaries with page references) |
| `adapter.js` | Saving and sign-in: Firebase, or local mode |
| `config.js` | Your settings |
| `firestore.rules` | Security rules to paste into Firebase |

## Content note

Ability, calling and rules text is summarised in our own words, with page numbers pointing to the books (p. = *Heart* core Delve Edition, W = *Ways & Means*). Deranged Scrawlings tables are not included; the GM pastes entries from their own copy, and they are stored only where the GM can read them. *Heart: The City Beneath* is by Grant Howitt and Christopher Taylor, published by Rowan, Rook and Decard. This is an unofficial fan tool.

## One source, two copies

This folder is the single source for both copies of the page.

- **GitHub Pages** serves this folder as-is.
- **claude.ai** needs one self-contained page. Run `python3 build.py` to write `dist/claude.html` (style, data and app inlined; `adapter.js` and `config.js` are left out because claude.ai supplies storage itself).

Edit only `style.css`, `data.js` and `app.js`, then rebuild. `dist/` doesn't need to go in the GitHub repo.

## Sessions and the Wakehouse

The GM picks the current session from the dropdown in the tracker's top bar; players see the same number, and every change is logged. **End session** saves an editable recap, moves to the next session and adds +1 Scrutiny. Scrutiny is held at 9 until session 4 (`CLOSE_SESS` in `app.js`), so Closing Night can't land earlier.
