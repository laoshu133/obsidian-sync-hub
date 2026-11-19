# Obsidian Sync Hub acceptance

## 2026-11-19 Vault deletion

Desktop Chromium verified the owner’s deletion flow and cancellation in an isolated database. At 390×844, the confirmation fit within the viewport. A cross-account deletion was rejected. Deleting the fixture removed its sync events, snapshots, shortcuts, trash dismissals, and device grants. Its WebSocket closed with code 1008 and further device requests returned HTTP 401. The same key still worked for another vault. Recreating the same name assigned a new UUID and started without the prior key grant. All 17 tests, type checking, and the production build passed.

The development instance at [http://localhost:3002/](http://localhost:3002/) was restarted and the existing test vault still accepted authenticated sync reads. The deletion did not run against the development database. The API removes access to the deleted vault’s attachments. Unreferenced binary blocks remain in the shared blob table. Browser and database evidence is under `~/.local/state/obsidian-sync-hub/2026-11-19/vault-deletion/`.

## 2026-11-19 Vault UUIDs and device key scopes

The host development service at [http://localhost:3002/keys](http://localhost:3002/keys) applied migration 0005 after a backup and a migration rehearsal on a database copy. The existing test vault kept its five events and cursor 5. Its original device key could discover and pull the migrated vault. Compatibility requests using the old qualified name and requests using the UUID and bare name returned the same events in the rehearsal.

Chromium desktop created a key for two vaults. Editing the key changed its scope without changing its value. The deleted grant returned HTTP 401 and closed its WebSocket with code 1008. An unrelated account’s vault returned HTTP 401. Chromium at 390×844 showed no horizontal overflow. The compiled plugin ran against the isolated HTTP server through an Obsidian API test adapter. It listed authorized vaults, stored the selected UUID, applied all three merge strategies, and kept a local-only file that had been deleted in the remote history. All 17 tests, type checking, and the production build passed.

Evidence and the pre-deployment PostgreSQL backup are under `~/.local/state/obsidian-sync-hub/2026-11-19/vault-uuid/`. The new plugin build was copied to the named test vault. The desktop Obsidian automation connection timed out while trying to reload it.

## 2026-11-19 first administrator keeps their chosen username

Chromium registered `workspace-owner` as the first administrator in an isolated database and signed in again with the same username and password. The second account reached Access pending, verified at 390×844. Two concurrent registrations with different usernames retained both usernames and assigned exactly one Administrator role. All 17 tests, type checking, and the production build passed. The dev instance at [http://localhost:3002/register](http://localhost:3002/register) showed the first-registration form with zero accounts after deployment. Evidence is under `~/.local/state/obsidian-sync-hub/2026-11-19/first-admin-username/`.

## Earlier 2026-11-19 registration update

The login and registration pages use the same flow on empty and populated databases. Removing registration-order privileges was verified with a new account on an empty isolated database. The browser reached Access pending, the Vault API returned 403, and the account remained a Guest after the startup check ran again. Chromium verified desktop registration and the 390×844 pending screen.

## Earlier 2026-11-19 first registration

On an empty database, the normal registration form creates the first administrator. Subsequent registrations create Guests. Chromium verified the first account reached User management and the next account reached Access pending. Guest Vault requests returned 403. The registration and approval pages fit within 390×844 without horizontal overflow. Two concurrent submissions to an empty fixture database created one Administrator and one Guest and signed both accounts in. All 17 tests passed, along with type checking, the production build, and Compose configuration validation.

The project development database was backed up and reset. The host app at [http://localhost:3002/register](http://localhost:3002/register) showed the first-registration page with zero users after restart. Evidence and the reset backup are under `~/.local/state/obsidian-sync-hub/2026-11-19/open-registration/`.

## Earlier 2026-11-19 account setup and roles

The development app runs on the host at [http://localhost:3002/login](http://localhost:3002/login) with the shared PostgreSQL service. Migration `0004_account_roles.sql` applied successfully. The existing development account `admin` was selected with `LEGACY_ADMIN_USERNAME`. The old Kiri application and database containers were removed. The former database volume is retained.

| Area | Evidence |
| --- | --- |
| First run | Desktop Chromium opened setup from the login URL. An invalid token was rejected. A valid token created the administrator and opened the workspace. Two simultaneous setup submissions against a fresh database created one administrator and issued one session. |
| Registration and roles | Chromium registered a Guest, showed the approval screen, approved the account as a User, and saved its display name. A User could create a Vault and open its workspace. The last administrator could not be demoted. |
| Isolation | A Guest's authenticated Vault API call returned 403. A User's attempt to open user management returned 404. An administrator could read another account's Vault name and file count in User management. A direct request for the other account's note returned 404. |
| Sync | Before demotion, the fixture device could pull the web-created Loro note over HTTP and WebSocket. Replaying the same event added zero events. On demotion to Guest both live connections closed with code 1008. The revoked device key returned 401 for HTTP pull and realtime tickets, including after approval was restored. The fixture note retained its content. |
| Legacy upgrade | An isolated database at migration 0003 preserved existing password hashes, Vault ownership, and device keys. The selected account became Administrator and other accounts became Users. Repeating startup preserved those roles. |
| Layout and build | Chromium desktop at 1320×897 and mobile emulation at 390×844 covered setup, pending approval, and user management. The mobile screens measured 390px across with no horizontal overflow. All 17 tests passed, as did type checking, the production build, and Compose configuration validation. |

Screenshots and verification records are under `~/.local/state/obsidian-sync-hub/2026-11-19/accounts/`. The sync regression used an isolated database and a protocol client. Physical mobile and desktop Obsidian clients were outside this account release's test runs. Immediate WebSocket disconnection was verified in the deployed single-process server.

## 2026-11-19 navigation update

The deployed Docker image is `sha256:f78e6d7d5613ac21a9e225ece7186cd11a8aa0bc94222b47f472e9954e056173`, built at `44cbe71`. The original database volume still contains its four sync events. The backup from before migration `0003_vault_navigation` is at `~/.local/state/obsidian-sync-hub/2026-11-19/navigation/before-navigation.dump`.

- Desktop Chromium verified the login logo, favicon, one-row-per-vault home, and the link to connection instructions in API keys. The deployed `/vaults` and `/docs` URLs redirect to the corresponding current pages.
- Chromium at 390×844 showed all nine vault controls and no horizontal overflow. The mobile trash and bookmarks panels opened from the ribbon. Screenshots and measurements are saved under `~/.local/state/obsidian-sync-hub/2026-11-19/navigation/`.
- The isolated vault verified sidebar controls, nested-tag search, bookmark creation, short-link copy and resolution, rename tracking, template insertion, daily note creation and reopening, and trash restore and dismissal. Type checking, 17 tests, and the production Docker build passed.

## Earlier 2026-11-19 deployment

The Docker application was available at [http://172.16.33.3:3001/](http://172.16.33.3:3001/). The installed server image is `sha256:e2699559b55f819eda0abbce1d819d3d91860d98882e752a738889b98e8343e6`, built at `4e2b3c5` with Next.js 16.4.6. Desktop plugin acceptance used the plugin built at `3550748`.

The app uses the existing PostgreSQL container and volume `obsidian-sync-hub_postgres_data`. The migration changed the sync-event primary key to `(vault_name, cursor)`. All four existing events were present after migration. The original app container is stopped under `obsidian-sync-hub-app-before-refactor`. The pre-migration `pg_dump -Fc` archive was checked with `pg_restore -l` and saved with owner-only permissions at `~/.local/state/obsidian-sync-hub/2026-11-19/before-refactor.dump`.

The original desktop vault remains in place with its original plugin and state. Its saved cursor was 69 against a server maximum of 4 before deployment. The current server contains four attachment events for that vault. An isolated exchange with a cursor ahead of its server returned HTTP 400 before accepting any event. Production data and the original test vault were excluded from write acceptance. The round trip used a separate PostgreSQL database and a disposable Obsidian 1.12.7 profile and vault. Resume the original sync relationship after selecting the authoritative backup or a fresh baseline from the local vault.

## Verified

| Area | Evidence |
| --- | --- |
| Browser and layout | Real Chromium against the deployed LAN server at 1320×897 and device emulation at 390×844. Vaults, Account, API keys, guide, and editor had zero horizontal and document-level vertical overflow. The logo and gear stayed at the same coordinates across pages. At 390px the main area was 390px wide and the guide and forms had no sidebar offset. The mobile history dialog measured 359×540px and its overlay was fixed. |
| Onboarding | A fresh account saw Welcome and first-vault creation. One vault opened directly with no note selected. Two vaults opened the chooser in the same tab. Both vaults independently committed cursor 1. Registration was disabled on the deployed service. |
| Session | LAN HTTP sign-in, refresh, sign-out, and unauthenticated redirect passed in Chromium. Direct HTTP and a temporary HTTPS termination probe both issued HttpOnly session cookies. The HTTPS response also carried Secure. |
| API keys | Key creation stayed on `/keys`. Chromium on LAN HTTP showed Copy feedback. Dismiss removed the key and reload did not reveal it. Signed-in requests to `/keys/reveal` returned 404. Cross-account page and file-list access returned 404. A forged selection could not generate another account’s key, a foreign revoke left the key usable, and a wrong-vault plugin pull returned 401. Revoking the test key caused HTTP sync and ticket issuance to return 401. |
| Web and Obsidian | Created and edited notes on both sides. A filesystem edit to a formerly remote-created note reached the web. Renames from both clients preserved content, supported further editing, and retained earlier versions. Reload restored the selected tab and its exact content. Tested file-tree copy, move into a folder, and deletion in each direction. |
| Workspace | Search found and opened the fixture. Editing and reading views worked. PNG and WAV attachments opened in separate tabs with no extra browser window. Viewed a version from before rename and restored it to the current path. The restored text arrived in Obsidian. |
| Sync resilience | The desktop log reused one panel, filtered errors, capped 210 injected entries at 200, and cleared the log on request. A controlled WebSocket cut emitted one disconnect entry while HTTP exchange still carried an edit. A full outage persisted a new note in the outbox. Restoring connectivity and running sync drained the queue and preserved the note. A stable WebSocket logged recovery and returned to OPEN. |
| Build | `pnpm build`, `pnpm typecheck`, `pnpm test` with 17 passing tests, and a production Docker build passed. |

Local screenshots and geometry measurements are under `~/.local/state/obsidian-sync-hub/2026-11-19/evidence/`. `deployed-layout.json` contains all ten deployed page measurements.

## Remaining verification

- UI sign-off belongs to the user. The screenshots and measurements record this engineering pass.
- Physical iOS and Android Obsidian clients, simultaneous edits on two physical devices, prolonged offline operation across process termination, and retention expiry are outside the tested scenarios.
- The event log stores delete records and the note history UI restores saved text. Durable offline editing in the web client and empty-folder synchronization remain gaps. Obsidian desktop offline outbox persistence and recovery were tested.
- The Obsidita repository’s upstream README states MIT, and the inspected source lacks a license file. Public distribution still requires an explicit license grant or replacement.
