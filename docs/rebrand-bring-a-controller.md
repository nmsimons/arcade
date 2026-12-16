# Bring A Controller: rebrand spec

**Written December 15, 2026.** The owner bought `bringacontroller.com` and wants
to rebrand the arcade. Decision so far: the site stays hosted at
`arcade.dreamlarge.com` **and** at `bringacontroller.com`, with Bring A
Controller as the official name and `https://bringacontroller.com` as the
official (canonical) domain. Nothing redirects; both domains keep working.

This spec says what changes, what must not change, and in what order. Nothing
here is implemented yet.

## 1. Open decisions (settle before the copy pass)

1. **Exact name and styling.** "Bring A Controller", "BringAController", or
   another form, plus any short form. The menu slogan today is "Bring your
   controller!", which the new name absorbs, so the menu needs a new line (or
   none).
2. **Role of Dream Large.** Recommended: keep it as the studio ("by Dream
   Large"). Then `nick@dreamlarge.com`, the Mac bundle ID
   `com.dreamlarge.arcade`, and the existing Google domain verification for
   `dreamlarge.com` all stay as they are.
3. **Logo.** `public/arcade-logo.svg` is a cabinet-shaped "A" plus the letters
   "RCADE", so it needs a new design. The favicon, desktop and Steam icons, the
   Google consent-screen logo (`public/arcade-google-consent.png`) and a new
   social preview image follow from it. Follow the flat-fill art direction (no
   outlines).
4. **OneDrive registration name** (see section 3.3): keep "Dream Large Arcade"
   unless testing shows a rename is safe.

## 2. Current state (as of this spec)

- Public name: **Dream Large Arcade**. Production origin:
  `https://arcade.dreamlarge.com`, on Azure Static Web Apps
  (`.github/workflows/azure-static-web-apps-agreeable-glacier-048815c10.yml`).
- Sign-in: Google (Drive `drive.file`) and Microsoft personal accounts (OneDrive
  `Files.ReadWrite.AppFolder`). Setup lives in
  [account-cloud-saves.md](account-cloud-saves.md).
- Desktop: Electron, `productName` "Dream Large Arcade", downloads named
  `dream-large-arcade-{windows-x64.zip,linux-x64.tar.gz,macos-arm64.zip}`,
  released from GitHub `nmsimons/arcade`, with a Steam upload workflow.
- Visible name appears in: `index.html`, `src/arcade/ArcadeMenu.tsx`,
  `src/GameRoute.tsx` ("THE ARCADE"), `src/accounts/AccountControls.tsx` and
  `SessionGate.tsx` ("DREAM LARGE ARCADE", "Back to arcade"),
  `src/games/UntitledJumpingGame.tsx` (document title, "Back to arcade"),
  `public/privacy.html`, `public/terms.html`, `auth-redirect.html`,
  `downloads/index.html`, the README and the desktop and release scripts.

## 3. Things that look like branding but must not change

These are save formats or identities. Changing them loses or splits player data.

### 3.1 Storage keys

All `arcade.*` keys and `hard-vacuum-*` save slots
(`src/accounts/profileStorage.ts`, `session.ts`, `auth.ts`, `data.ts`,
`cloudLayout.ts`, `workspaceStorage.ts`) stay as they are.

### 3.2 Cloud save history marker

`PREFIX = 'Dream Large Arcade v2 '` in `src/accounts/portableStore.ts` marks
save-history entries in Google Drive and OneDrive. Entries without it are
skipped, so changing it makes every existing save history unreadable. Keep it
exactly. Add a comment there saying it is a format marker, not branding.

### 3.3 Cloud folders

- **Google Drive:** the root folder is found by its private property
  `dreamLargeArcade = root-v2` (`googleDriveStore.ts`), not by its name. The
  property stays. The visible name passed to `createFolder` may change to the
  new name for new players. Optional: rename an existing folder on next sync.
  Decide, and test that both paths find the same folder.
- **OneDrive:** the app folder `Apps/Dream Large Arcade` takes its name from
  the Entra app registration. Before renaming the registration, test with a
  throwaway personal account whether a rename moves, renames or splits the
  folder. If unclear, keep the registration name.

### 3.4 Desktop save location

`app.setName('Dream Large Arcade')` in `desktop/main.mjs` decides the Electron
`userData` directory, where saves live (`saves/local`). If the product name
changes, either pin `userData` to the old directory name, or migrate it once on
first launch (copy, verify, then use the new one, leaving the old one in place).
Cover this with a test in `tests/desktop-storage.test.mjs`.

### 3.5 Internal identifiers (leave alone)

The `arcade://` scheme, the `arcadeDesktop` preload bridge, the `arcade:*` IPC
channels, the `ARCADE_*` environment variables, the `arcade-*` CSS classes, the
`src/arcade/` folder, the package name `hard-vacuum` and the `arcade` product
ID in `release/products/arcade.json`. Players never see these, so renaming them
is churn with no payoff.

## 4. Work

### Phase 1: Serve both domains

1. Add `bringacontroller.com` and `www.bringacontroller.com` as custom domains on
   the existing Static Web App, next to `arcade.dreamlarge.com`. The bare domain
   needs an ALIAS/ANAME record at the registrar (or Azure DNS). `www` should
   redirect to the bare domain (registrar or DNS-level redirect, since one SWA
   serves every attached host the same way).
2. **Google OAuth client:** add `https://bringacontroller.com` as an Authorized
   JavaScript origin, keeping the old one. Add `bringacontroller.com` as an
   authorized domain, and verify it with a Search Console Domain property (DNS
   TXT record, kept in DNS). Point the consent screen's home page, privacy and
   terms URLs at the new domain. Renaming the consent-screen app and changing
   the logo may trigger brand review again. Start early and expect a wait.
3. **Microsoft Entra:** add the SPA redirect
   `https://bringacontroller.com/auth-redirect.html`, keeping the old one.
4. Check on both hosts: the site loads, both sign-ins complete, cloud sync
   works, `/privacy.html` and `/terms.html` show their headings (not the game
   selector), and the response headers (CSP etc.) match.

Since both domains serve one build, the Actions variables (client IDs) don't
change.

### Phase 2: Visible rebrand (one PR)

1. **Canonical domain:** add `<link rel="canonical" href="https://bringacontroller.com/">`
   plus Open Graph and Twitter tags (`og:url`, `og:title`, `og:description`,
   `og:image`) to `index.html`, and canonical links to the legal and downloads
   pages. Search engines then treat the new domain as the real one.
2. **Web copy:** title and description in `index.html`; the menu header, logo
   alt text and slogan in `ArcadeMenu.tsx`; the eyebrow in `GameRoute.tsx`; the
   account panel eyebrows and the consent note in `AccountControls.tsx` and
   `SessionGate.tsx`; the jumping game's document title; `auth-redirect.html`.
   Change "Back to arcade" style wording to something like "Back to games",
   reviewed with the owner.
3. **Art:** new logo SVG (`arcade-logo.svg` can keep its file name or move to a
   new one, updating every reference and the homepage fast-path list in the
   README and `scripts/deploy-scope.mjs`), favicon, consent-screen PNG,
   desktop icons, social image.
4. **Legal pages:** rewrite `privacy.html` and `terms.html` by hand. They use
   "Arcade" as the short product name throughout. Name the official domain, say
   the service is also available at `arcade.dreamlarge.com`, describe the cloud
   folder names as they will actually be, and note the update date.
5. **Desktop and releases:** `productName` and `description` in
   `desktop/package.json`; `app.setName` (with 3.4); executable and download
   names in `desktop/packaging.mjs`; `release/products/arcade.json` name and
   executable; release notes and expected names in
   `scripts/desktop-release.mjs`; `scripts/steam-config.mjs`; the release title
   and file names in `desktop-build.yml` and `desktop-download-checks.yml`.
6. **Downloads page compatibility:** `src/platform/web/desktopRelease.ts`
   matches exact asset names in GitHub releases. Until a release with the new
   names exists, the download buttons would disappear. Accept both the old and
   new names (prefer new), with a test, and drop the old ones later.
7. **Links:** point release notes, the README, docs and any in-app links at
   `https://bringacontroller.com`. Old links in historical docs
   (`docs/jumping-traversal-issues.md`) can stay, since the old domain still
   works.
8. **Docs:** update [account-cloud-saves.md](account-cloud-saves.md) setup for
   two origins, the canonical domain, both authorized domains and both
   redirects, plus the new app names. Update the README.
9. **Tests:** these currently check the old name and need updating in the same
   PR: `tests/account-folders.test.mjs`, `tests/google-drive.test.mjs`,
   `tests/desktop-release.test.mjs`, `tests/helpers/googleDrive.mjs`,
   `tests/helpers/oneDrive.mjs`, `tests/desktop/app.spec.mjs`, and
   `tests/browser/{desktopDownloads,flight,homepage,jumping,jumpingBranding.dev,legal,menuThemes,routes}.spec.mjs`.
   Add a test that the canonical link and OG tags are present. Run the full CI
   set (`npx tsc -b`, lint, unit, browser shards, desktop, `security:check`),
   not just `test:fast`.

### Phase 3: Optional save handoff from the old domain

Browser saves belong to one origin, so each domain keeps its own local saves
indefinitely. Signed-in players see the same cloud saves on both. Players who
aren't signed in and switch domains see different progress.

If worth doing:

1. On `arcade.dreamlarge.com` only (checked by `location.host`), show a small
   dismissible banner: the site is now Bring A Controller, with an offer to
   bring the saves along.
2. Accepting opens `https://bringacontroller.com/` with a handoff flag. The new
   site opens a small page on the old origin, which serializes the local
   workspace with the existing backup format and sends it back via
   `postMessage`. Check the exact origins on both sides (no `*`), and accept one
   message only.
3. One-way only (old to new), never automatic. If the new origin already has
   progress, show what would be replaced and ask first, reusing the existing
   backup restore path in `AccountControls.tsx`.
4. Fallback with no new code: the banner links to the existing "Download
   backup", and the player restores it on the new domain.

Test with Playwright on two local hosts (for example `127.0.0.1` and
`localhost` on the same port) to get two real origins.

### Phase 4: Outside the repo

- Steam store name and art (the app ID stays the same).
- Optional: rename the GitHub repo. GitHub redirects old URLs, but update
  `DESKTOP_RELEASES_URL` and `DESKTOP_RELEASES_API` in `desktopRelease.ts` to
  the new name.
- Optional: email at the new domain.
- Search Console: add the new property. There's no change of address, since the
  old domain isn't redirected. The canonical tags do the work.

## 5. Order

1. Settle section 1 (name, Dream Large's role, logo).
2. Phase 1 (domains and both sign-ins). Can start right away and runs in
   parallel with the logo, since Google review may take days.
3. Phase 2 as one PR once the name and logo are final.
4. Phase 3 if wanted, as its own PR.
5. Phase 4 whenever.

## 6. Done when

- `https://bringacontroller.com` and `https://arcade.dreamlarge.com` both serve
  the site, with working Google and Microsoft sign-in and cloud sync on each.
- Every player-visible surface (web, legal pages, downloads, desktop app,
  release notes, Steam) uses the new name, and the canonical tags name the new
  domain.
- Existing players keep their local saves, their cloud save history and their
  desktop saves after updating. Each case is covered by a test.
- The downloads page keeps working across the first release with new file
  names.
