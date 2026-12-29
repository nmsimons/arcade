# Bring a Controller accounts and player-owned cloud storage

The browser syncs directly with the player’s Google Drive or OneDrive.
A same-origin Azure Functions service renews storage access on demand.
Live consent and permission boundaries require dedicated provider test accounts.

## Player behavior

Players can play without signing in. Guest progress stays on the device. Signing
in selects a separate profile; connecting Google Drive or OneDrive optionally
syncs game progress across devices. Disconnecting or signing out keeps existing
saves. Open the account from the arcade or L.A.B. menu with the account button
or F8. Escape and controller Back go up one screen. **Manage saves** offers
backup downloads, imports and version history. Guest import and local recovery
are available when this browser has the corresponding data. The confirmed
current version is marked in **Cloud history**.

L.A.B. ships one built-in collection. Level authoring belongs to the localhost
development studio and writes to the checkout. The game and account panel have
no local level-folder picker, account library, custom-level imports, Google
level picker, or per-file cloud status. Developer drafts never join player cloud
saves. Existing legacy level data in account backups remains compatible and is
preserved by the storage layer; removing the UI does not delete saved files.

Cloud sync continues across navigation. Frequent gameplay saves are grouped into
one automatic upload per 30 seconds and still save locally immediately. **Sync
now** and safe menus can sync sooner. Incoming saves apply at a safe menu or
through **Load cloud saves**, which restarts the game. Expiry, offline mode,
denied consent and provider failures leave local progress available. Temporary
outages retry automatically. Connecting starts a 90-day session for this browser
and origin. Each successful sync starts a fresh 90 days, including automatic
checks that confirm the saves already match. **Reconnect**
is for lost or expired sessions and revoked permissions. Existing browser-only
grants keep working until expiry. **Account settings → Keep me connected**
offers an opt-in upgrade. Wait for the account indicator to confirm sync
before closing a tab.

If you close the Microsoft sign-in window, choose **Retry sign-in** to open
another one or **Cancel sign-in** to keep playing. MSAL's
[popup bridge](https://github.com/AzureAD/microsoft-authentication-library-for-js/blob/dev/lib/msal-browser/docs/login-user.md#handling-popup-interaction_in_progress-errors)
can keep waiting after a window is closed. Only an explicit player action
starts a replacement attempt. An older response cannot select the player.

Hard Vacuum expedition/recovery, L.A.B. best times, L.A.B. completion, L.A.B.'s
trial log (`L.A.B. Experiments/trials.json`), the robot's place in L.A.B.'s facility and the state of the untimed places it left
(`L.A.B. Experiments/facility-areas.json`) are allowlisted save slots. L.A.B. opens
into the facility, so with cloud saves on it waits up to eight seconds
for the account's first cloud check before placing the robot. Restart on
L.A.B.'s start screen erases its best times, completions, trials and place; the erased
save syncs like any other change, and earlier versions stay in the history.
Only L.A.B. Experiments and Hard Vacuum use cloud saves. Arbitrary
browser storage and credentials are never uploaded. Historical level-library
storage and version metadata remain supported solely for backup compatibility.

## Provider permissions and authentication

The first sign-in selects a local save profile. Google Identity Services
requests `openid profile email` and verifies the identity through userinfo.
Microsoft uses MSAL Browser with PKCE, the `consumers` authority and a dedicated
SPA redirect bridge. Restore matches the selected personal account exactly,
even if a different account comes first in the cache.

Connecting is a separate player action. The site explains the grant and its
duration before opening the popup. Both providers use the authorization code
flow with PKCE, a random state and an OpenID nonce. Google requests offline
access with `drive.file` and the sign-in scopes. Microsoft requests
`openid profile offline_access` and delegated `Files.ReadWrite.AppFolder`.
The API verifies signed ID tokens against the provider’s published keys,
issuer, audience, nonce and the expected account. It matches Google’s subject
and MSAL’s personal home account ID. A Microsoft refresh stays bound to the
same signed subject. No application permissions are used.

The API keeps the renewal grant in Azure. The browser receives short-lived
access only when sync needs it. It never sends game files through the API.
Within a tab, simultaneous operations share a request. If a drive rejects
access early with HTTP 401, the browser requests one renewal of that token
generation and retries once. Across instances, a
conditional Table update leases rotation to one worker. A lost worker’s lease
expires after 20 seconds. An invalid grant drops the record and asks for
consent. Temporary failures keep the prior grant and retry. A disconnected
session cannot be recreated by a late refresh.

Without `VITE_CLOUD_SESSIONS=true`, local development uses the existing
browser-only flows. Google access is bound to the selected client and subject
in session storage and rechecked against userinfo before use after a reload.
MSAL handles silent renewal until interaction is required. These older grants
are never silently transferred to the service.

OneDrive's `/me/drive/special/approot` creates the provider-enforced app folder,
under `Apps`, initially named by Microsoft. Users can add files to that folder,
which gives the app access to them. Microsoft's current delegated permission
reference still labels AppFolder **preview**, despite documenting MSA support.
Verify real consent and Graph operations with a dedicated personal test account.

Google's `drive.file` scope permits visible app-created or user-selected files;
it is a per-file grant. Bring a Controller creates
`My Drive/Bring a Controller` and records a private app property on that folder
to find it again, including after a rename. Files copied into it outside Arcade
are not automatically accessible. The current game does not import custom
levels from Drive or expose a file picker. No full-Drive scopes are requested.

Sources: [Google file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v2/files),
[Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth),
[Google web server authorization](https://developers.google.com/identity/protocols/oauth2/web-server),
[Google token expiration](https://developers.google.com/identity/protocols/oauth2),
[Microsoft authorization code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow),
[Microsoft refresh tokens](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens),
[MSAL Browser](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/about-msal-browser),
[redirect bridge](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/redirect-bridge),
[OneDrive app folders](https://learn.microsoft.com/en-us/graph/onedrive-sharepoint-appfolder),
[permission reference](https://learn.microsoft.com/en-us/graph/permissions-reference#filesreadwriteappfolder).

## Setup

1. The canonical HTTPS production origin is `https://bringacontroller.com`.
   The live host redirects `https://arcade.dreamlarge.com` to that origin
   with HTTP 301, including API paths. Keep the legacy callbacks registered
   for compatibility. Always start and finish a connection on the same
   origin. A redirect cannot transfer local saves or session cookies between
   domains. Use **Bring a Controller** as the OAuth app name, matching the visible homepage
   name and document title. Use separate development clients and do not allow
   arbitrary preview domains on production clients.
2. In Google Cloud, enable the Drive API, configure the external OAuth consent
   screen, and create a **Web application** OAuth client. Register the exact
   Authorized JavaScript origins, including scheme and port for development.
   Add `/api/cloud/google/callback` as an absolute authorized redirect URI on
   each production origin. Configure only identity and `drive.file` scopes.
   A Google external project in Testing can issue grants lasting just seven
   days for this scope. Check the audience publishing status separately from
   brand verification. Use the canonical origin
   plus `/privacy.html` for the privacy-policy URL and `/terms.html` for the
   terms-of-service URL after reviewing both pages for your deployment. Both
   pages are public static HTML, linked from the arcade without signing in.
   Add `bringacontroller.com` as an authorized domain and keep `dreamlarge.com`
   for the existing domain. Verify ownership of each
   domain in Google Search Console using an account that is an Owner or Editor
   of the OAuth project. A Search Console Domain property verified with its DNS
   TXT record covers the arcade subdomain. Keep the verification record in DNS;
   connecting a custom domain in Azure alone does not verify it with Google.
   If Google's rejection asks you to wait 24 hours after verification, allow
   that time before retrying. See [Google's branding and domain requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification).
   Add test users while the consent screen is in testing, and complete Google's
   applicable branding/verification requirements before general release.
3. In Microsoft Entra, register an app supporting **personal Microsoft accounts**.
   Add a **Single-page application** redirect URI exactly matching
   `https://YOUR-ORIGIN/auth-redirect.html` (including any configured Vite base
   path). Add a **Web** redirect at `/api/cloud/microsoft/callback` on each
   production origin. Keep the SPA and Web URLs distinct. Declare only the
   delegated `Files.ReadWrite.AppFolder` Graph permission. Keep implicit grants
   disabled and the confidential credential in Azure only. Preserve the app ID
   and [test the effect on existing OneDrive folders](rebrand-bring-a-controller.md#33-cloud-folders)
   before changing the registration’s display name.
4. Copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID` and
   `VITE_MICROSOFT_CLIENT_ID`. For local development, register the exact local
   origin, such as `http://localhost:5173`, and Microsoft's matching
   `/auth-redirect.html` SPA callback. These are public client IDs, never secrets.
5. For the existing Azure deployment, set repository Actions **variables** with
   the configured client ID names and `VITE_CLOUD_SESSIONS=true`. The build
   injects these only on main pushes. PR previews have sign-in disabled and
   receive no Functions deployment. Changing a variable requires a rebuild.
6. Deploy the generated `auth-redirect.html`, `cloud-connection.html`,
   `cloud-connection.js`, `privacy.html`, `terms.html`, their stylesheet and
   logo, and hosting config alongside the rest of `dist/web`. Do not redirect the auth bridge through React.
   Do not add a Cross-Origin-Opener-Policy header to the bridge: MSAL documents
   that it breaks its response channel. Verify the final host's response headers.
   Open both legal URLs on the production origin and check that they show the
   policy headings, not the game selector. A successful HTTP status alone is not
   enough to verify a policy page on a host with a navigation fallback. Missing
   HTML files are excluded from that fallback so incomplete deployments fail
   visibly instead of presenting the game as a policy.

## Operating the session service

The existing Free Azure Static Web App runs the HTTP-only Functions API on
Node 22. The only separate resource is a Standard LRS storage account in
Central US. There is no always-on worker or scheduled renewal. Table storage
and operations are metered. See [Static Web Apps pricing](https://azure.microsoft.com/en-us/pricing/details/app-service/static/)
and [Table Storage pricing](https://azure.microsoft.com/en-us/pricing/details/storage/tables/).

Use an HTTPS-only StorageV2 account with public blob access disabled. Create
the `CloudSessions` table. Configure the following **Azure application
settings** on the Static Web App. Keep the values out of Git, Vite, build
artifacts, diagnostic output and preview environments.

| Azure setting | Value |
| --- | --- |
| `CLOUD_TABLE_ENDPOINT` | HTTPS account endpoint ending in `.table.core.windows.net` without a trailing slash |
| `CLOUD_TABLE_SAS` | HTTPS-only service SAS for the table, read/add/update/delete on partition `sessions` only |
| `CLOUD_SESSION_KEY` | 32 random bytes encoded as base64url, independent of the SAS |
| `CLOUD_GOOGLE_ID`, `CLOUD_MICROSOFT_ID` | Same registered clients as the public IDs |
| `CLOUD_GOOGLE_SECRET`, `CLOUD_MICROSOFT_SECRET` | Server credentials from those registrations |

Rotate the production table SAS and Microsoft credential **before 1 October
2028 UTC**. Issue replacements, update the app settings, test a renewal and
retire the old credentials. Rotate Google credentials through the same
overlapping process. Preserve the session key during ordinary rotations.
Replacing that key makes existing records unreadable. For emergency
invalidation, retire affected provider credentials, change the key, clear the
invalid session records and require fresh consent.

CI tests and audits the locked API, packages only runtime files and dependencies,
and deploys them from `dist/api` alongside the separately validated static
site. Use `/api/cloud/{google|microsoft}/` on the canonical origin.
`GET status` reports configuration only. `POST start` creates a
ten-minute authorization flow. `GET callback` completes it and returns a 303
to the local completion page. `POST token` supplies short-lived access.
`POST synced` renews the session after a successful sync. `POST disconnect`
deletes the matching grant. Restrict POSTs to same-origin
JSON with the custom header. Never log a request body, cookie, callback query,
authorization code, access token, SAS, or raw provider error.

After deployment check both provider status URLs, cancellation, and a missing
cookie returning 401 rather than an HTML fallback. Use separate test accounts
for full consent. To stop offering new server connections, remove the build
flag and rebuild. This switches the browser back to client-only grants and can
require players to reconnect. It does not revoke previous grants. For a
service shutdown, disable the API and retire its stored credentials too.

## Save versions and conflicts

Both providers store current data as ordinary files under each game's folder.
The default root is under `Apps` on OneDrive and `My Drive` on Google Drive.
**Account settings** uses the provider’s actual folder name and link.

```text
Bring a Controller/
  Hard Vacuum/
    expedition.json
    expedition.backup.json
    expedition.unreadable.json
    History/
  L.A.B. Experiments/
    personal-bests.json
    completed-levels.json
    trials.json
    facility-place.json
    facility-areas.json
    Levels/
      index.json
      My level.jump-level.json
      Deleted levels/<timestamp-uuid>/<original filename>
    History/
  Sync history/
    Versions/<uuid>.json
    Older versions/<uuid>.json
```

On first sync with an older folder, the adapter finds the existing root by its
private Google property or [OneDrive special folder](https://learn.microsoft.com/en-us/graph/api/drive-get-specialfolder?view=graph-rest-1.0).
It tries to rename the default `Dream Large Arcade` or `Dreamlarge Arcade` root in place. Custom names,
visible name conflicts and provider restrictions leave the original root in use.
The `Untitled Jumping Game` folder becomes `L.A.B. Experiments` in place, including
its history. A conditional rename preserves item IDs and checks for competing
updates. If both game folders exist, sync stops for review before writing game
data. Back up both and move the extra tree out of the app folder before retrying.

Existing version manifests stay immutable. Readers translate the old game
path prefix before validating paths, hashes and duplicate entries. Keep the
`Dream Large Arcade v2 ` format marker, the `dreamLargeArcade` private Drive
property, the OAuth project and browser storage keys stable to preserve access.

Files and folders are created as needed. Only games with persistent data get
files. The `Levels` directory is the same collection format as local folders and
`public/levels/jumping`: original filenames, level JSON bytes and `index.json`
metadata/order are retained. A missing manifest is generated in filename order.
Copy the level files and manifest together to move a collection; omit the
`Deleted levels` subfolder when publishing built-ins. Levels copied into OneDrive,
and edits, renames or removals made there, are picked up at the next safe-menu
sync. Missing indexed files retain their manifest entries just like local folders.
Invalid files stop sync with local data intact. OneDrive filenames must also meet
OneDrive's filename rules and cannot differ only by capitalization.

The shared `src/accounts/portableStore.ts` archives each game's files under its own
`History/<uuid>` directory before publishing current files. Unchanged files reuse
the previous version's immutable recovery file; frequent progress saves do not
upload more copies of unchanged levels. Each version records the source revision
and hash for each file. `Sync history` holds only revision metadata and file
hashes, not bundled game data. OneDrive can
HTML-escape item descriptions; the adapter decodes these metadata fields once
before validation, without transforming any game or level file contents. File
downloads request full item metadata: `$select` can omit the preauthenticated
download URL annotation. The item ID and eTag are checked before downloading.
Version records
are published only after all recovery files exist. Their parents and SHA-256
digests retain the existing conflict/recovery model. Original current files are
moved into the same game's `History/Replaced` using conditional metadata updates
(`If-Match`); replacement files are created with conflict behavior `fail`. There
are no unchecked overwrite uploads. This also preserves files changed externally
during a sync.

Google's adapter uses Drive v2's JSON `etag` field for conditional metadata
updates, so correctness does not depend on browsers exposing an HTTP ETag header.
Current-file replacement moves the old file with `If-Match` and creates a new
file; it never blindly overwrites contents. Since Drive permits duplicate names,
every listing rejects ambiguity rather than choosing an arbitrary file. Downloads
use Google's API origin, bounded reads and version checks. Folder-ID caches last
only for a snapshot and are refreshed before final verification. A real-account
check must still verify conditional updates and the provider's CORS behavior.

Folder listings use Graph's [path-based children endpoint](https://learn.microsoft.com/en-us/graph/api/driveitem-list-children?view=graph-rest-1.0),
avoiding a separate lookup before every listing. Immutable recovery files upload
with bounded concurrency, and the version record is only written once all files
have succeeded. Publication rechecks the previously read file IDs/eTags and then
verifies the final folder against the IDs/eTags returned by successful writes;
it does not download those same uploaded bytes again. Conditional writes and the
publication marker continue to protect against concurrent changes.

A conditional marker on the `Sync history` folder serializes publication. Other
devices wait while it is active. Failures mark the pending upload as interrupted;
after an abandoned tab, its marker expires after two minutes without renewal.
The next sync retains the partial folder contents and the complete intended
version as competing recovery choices, rather than silently downloading an
incomplete upload. If the files were all written, it finishes the marker instead.
If an interrupted rename leaves duplicate level IDs, the app offers an explicit
local or complete-cloud-version recovery choice. It never imports that invalid
collection, and conditionally retains the interrupted raw files before replacing
them, including any external edits made since the interruption.
Successful unchanged syncs do not rewrite files or create new versions.

There is no migration or reader for the original root-level OneDrive or hidden
Google `arcade-v1-*.json` snapshots. The new layout starts from current account data on
the device or an existing portable game folder. Old files are not automatically
removed. Reconnect Google Drive to grant `drive.file`; old hidden app data is
outside the new permission and remains untouched.

The sync engine compares the local baseline with the cloud graph. A clean local
copy can advance to a single remote head; local edits can advance the known
remote head. Divergence, multiple heads, or externally removed history requires
an explicit choice. Restoring remote progress first uploads unsynced local edits
as a recovery version. Existing versions remain intact. Timestamps never decide
which progress to discard.

The robot's facility place, and the state of the places it left, are
conveniences, not progress. A device whose only
change since its baseline is to those takes a newer cloud head as if it were
clean: the cloud's saves load with their place and places, and the local ones
stay in the recovery copy. The baseline records a progress hash, the workspace
without the place and the places' states, to tell; baselines from before the
place synced hashed no place, so their hash serves, and none held places' states. A place-only change with the cloud unchanged uploads as usual, and
progress changed on both sides still asks which version to keep. A local save
made while a download is being applied, such as the robot walking through a door,
retries the check a few seconds later instead of stopping sync.
SHA-256 detects mismatched content; it is not an authenticity signature or an
anti-cheat mechanism. Cloud files remain untrusted.

Account workspaces are bounded to 4 MB, including level history, with the existing
1 MB per-level and 500-file validation limits. Browser quota may be lower when
other accounts, anonymous saves and recovery copies consume storage. Local disk
folders keep their existing larger limits. A protective recovery write must
succeed before a restore; storage failures cannot silently discard the old data.

Cloud history is retained and counts against drive quota. Both providers keep about
100 version records in the active list, moving older metadata into **Older
versions** once there are more than 120. All unresolved heads and active
transactions remain available, with contiguous ancestry; timestamps do not
decide which branches survive. Parents move before children so an interrupted
archive cannot invent a conflict. Recovery payloads are never deleted or moved
by this housekeeping, and archived versions remain readable by reference.
Existing active histories of up to 20,000 records can be compacted, removing the
previous 2,000-version lifetime limit. Other folder listings remain bounded to
2,000 files, with bounded pagination.
The panel displays the latest 30 active versions. Data in user-controlled files supports
personal high scores, not a verified competitive leaderboard.

## Security and privacy boundaries

The selected provider, account ID, display name, cloud choice and a random
connection reference are remembered with the local profile. This reference
cannot authenticate API calls. A host-only Secure, HttpOnly, SameSite=Lax
cookie identifies a session on one browser and domain. After a successful sync
or conflict resolution, the browser sends only the account ID and connection
reference with this cookie. The service uses its receipt time to extend the
encrypted deadline and cleanup timestamp together, then reissues the same
cookie for 90 days. This works for existing unexpired sessions. A token request,
failed sync, deferred download or unresolved conflict leaves the deadline alone.
The notification runs in the background, including when the browser has cached
access. If it fails, the drive sync still counts as saved and the next successful
sync tries again. The last deadline recorded by Azure applies in the meantime.

Sign-out and Disconnect stop local sync and request server deletion.
Other tabs discard cached access on account changes. An offline browser queues
only the connection reference and provider for deletion on a later visit or
when it comes online. That retry cannot disconnect a newer connection.

Table keys are SHA-256 hashes of random session handles. A record contains
one AES-256-GCM encrypted payload bound to the row, plus an expiry time, an
optional lease and service metadata. The service checks the encrypted lifetime
before use. Expired records are removed on access and in batches of up to ten
on new connections. A quiet site can retain expired ciphertext until activity
resumes. If clearing site data prevents a disconnect, revoke the grant through
the provider. Deleting an Azure session never deletes a player’s files.

The production configs set a restrictive script policy, fixed provider origins,
frame protection, `nosniff`, referrer policy and disabled camera, microphone and
location access. Hosting request logs can include IP addresses and paths. The
completion page relays only a random correlation ID and status through a
same-origin broadcast channel. No access or renewal credentials are sent via
the page URL. New drive access tokens live in page memory. MSAL separately
manages identity and its own [browser cache](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/caching).
Sign-out clears the selected account’s SDK cache and remembered profile.

Downloaded data passes byte limits before parsing and schema validation before
use. Game-specific migration/validation still runs when an expedition loads;
unreadable or newer saves remain recoverable raw bytes. Level text is never
executed. Provider file IDs are encoded, and pagination cannot redirect bearer
tokens to another origin. OneDrive's preauthenticated download URL is accepted
only on supported HTTPS OneDrive hosts (`*.1drv.com`, `*.storage.live.com`, and
`my.microsoftpersonalcontent.com`) and fetched without Authorization or cookies.
The same hosts are allowed by the production browser policy. The personal-content
host is also returned by [personal OneDrive download responses](https://learn.microsoft.com/en-us/answers/questions/1694139/how-to-fix-the-401-fileopenuserunauthorized-error).
Unknown-host errors show only the hostname, never a private file path or signed
query string. Tokens never come from save-file metadata.

Account changes cancel cloud operations. Local save sessions capture their owner
rather than looking up a mutable current account on each write. Web Locks
serialize same-account sync across tabs. A separate, short workspace lock protects
every level-library mutation and workspace replacement, including import and
restore. The authoritative library is read and committed in an IndexedDB
transaction; localStorage remains a cache for synchronous status reads. Web Locks
alone are insufficient because different tabs can observe stale localStorage
caches even after taking the same lock. Library reads, sync snapshots and exports
refresh from the committed database. A save only resolves after its transaction
commits; failed commits roll back cache changes and keep the previous database
copy. Existing local library bytes seed the database on its first transaction.
Browsers without Web Locks reject these operations with an explanation. Revision graphs and local compare-before-
restore checks protect against conflicting devices/tabs.
Sign-out clears credentials, but keeps saves; disconnect does not revoke grants.
The account panel links to provider permission controls. The privacy page
explains clearing browser data and provider cloud data separately.

These measures limit damage; they do not make a compromised origin safe.
Malicious scripts, browser extensions or a compromised deployment could use
active tokens against authorized game data or attempt phishing. Browser caching
and PKCE do not prevent that. Keep dependencies, deployment access and
OAuth registrations protected. In-browser encryption with a key available to the
same scripts would not fix this threat.

## Verification

Run `npm ci --prefix api --ignore-scripts` and `npm test --prefix api`
to check signed identity fixtures, PKCE, cookie attributes, origin checks,
concurrent rotation, rolling expiry and deletion. After the root install, run
`npm run test:browser -- --config=playwright.cloud.config.mjs` to exercise
popups, browser restarts, renewal, outages and cross-tab sign-out in Chromium and WebKit with
simulated services. These tests use no real provider or storage credentials.

Unit tests cover namespace isolation, session ownership, concurrent cloud heads,
explicit recovery, cancellation, concurrent local edits, malformed/oversized
content, invalid destinations, bearer-token confinement and level-library
conflicts. Browser tests exercise anonymous operation, separate Google consent,
wrong-account rejection, import/sync/sign-out and account editing using mocked
provider endpoints. The production headers are exercised by browser preview.
Mocks do not prove real consent or provider scope enforcement.

Folder-layout coverage exercises portable collection round trips, byte-preserved
level/manifest imports, external changes, recycle/restore, competing writers,
conditional moves, interrupted publication, stale leases, tampered archives and
bearer-token confinement. Migration fixtures verify conditional renames,
collisions, custom names and restoring older versions on both providers.
Browser tests check button and text positions through hover, focus and press,
keyboard and controller navigation, short screens, backups, recovery and
temporary failures during identity checks. The account browser flow exercises the OneDrive layout
through mocked Graph and Google Drive boundaries, concurrent same-profile tabs, edits made during
uploads, and autosave batching with explicit sync. History tests cover file reuse,
more than 2,000 versions, clock skew and interrupted archiving. Real provider behavior still requires a signed-in
provider check; mocked responses do not establish live API guarantees. Google
browser coverage includes reloads, expiry, wrong cached accounts, disconnect,
sign-out, visible progress storage links and upload feedback.
Both providers also exercise fresh tabs or browser sessions with only persistent
storage retained, profile restoration before gameplay, legacy session upgrades,
and sign-out surviving a later visit. Google tests cover persistent-storage
failure; Microsoft tests use the real SDK cache and discard its session-cookie
encryption key to exercise credential expiry separately from profile persistence.

Use dedicated Google and Microsoft test accounts for live checks of the following.

- Actual consent, cancellation, partial consent, expiry, revocation and reconnect
  in Chrome/Edge, Firefox and Safari, including popup and privacy restrictions.
- Create/list/upload/download under only the documented app-storage scopes, and
  demonstrated denial when requesting an unrelated drive file.
- Two-device conflict/recovery, quota exhaustion and externally removed data.
- App-folder naming, OneDrive download-host compatibility and the deployed CSP.
- Consent-screen publication, privacy notice, domain ownership and final callback
  origins.
