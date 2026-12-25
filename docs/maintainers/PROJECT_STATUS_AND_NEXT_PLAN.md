# Project Status And Next Plan

## Release checkpoint — 2026-12-26 (`b42fd81`)

Dependency and security release for #96, #106 and #107; no product change. i18next goes
23 → 26 (GHSA-6jcc-5g8w-32mx), backend pypdf goes 6.21.4 → 7.2.0 (CVE-2026-150312), and
the frontend lockfile picks up axios 1.23.0, postcss-selector-parser 6.1.6, cross-spawn
7.1.2 and vite 6.4.6. The owner asked for the merges and the release; release and
acceptance by Claude. Label content did not change.

- Release SHA: `b42fd81d78732dc76b43682b760196b4ff71bbc8` (equal to `main` at release
  time; its tree equals the tree checked before merge).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow`, production deployment
  `3eaf5955-037d-49f4-a4cb-ae60e070171b`, uploaded with wrangler from a clean clone built
  with Node v22.24.0 and npm 11.6.2. All 47 servable files on the canonical domain match
  the uploaded build.
- Backend: Railway `ghs-backend` native deploy `afd15f86-ac85-4a99-a752-7b34be04b8fe`
  (`railway up` from the clean clone after setting `BUILD_GIT_SHA` with `--skip-deploys`).
- Rollback references: frontend `ee98542b-8f9e-4508-b411-42d8cbce9b69`, backend
  `9f6b1ded-22e5-4fc6-912f-68318dc43575` (SHA `8e7db89`).
- Before merge, on the #107 tree: frontend 1,708 tests in 107 suites, print PDFs 42/42,
  backend 634 passed and 1 skipped, lint, docs, i18n, QA-script, print-contract, build and
  bundle-budget checks. Production QA scripts against a local build passed: search UI,
  print handoff, prepared solutions 9/9, batch print, lab-ready batch. The local backend
  had no PDF renderer.
- #106 exists because `pip-audit` started failing on `main` for pypdf, which blocked every
  open PR. pypdf is used in one place, the page count in `backend/pdf_render.py`.
- Acceptance: both `build-info.json` files and `/api/health` report the release SHA;
  health `healthy`, PDF available; CORS allows only the canonical and Pages origins and
  answers `https://evil.example` with 400; security headers present on both origins.
  `qa:production-health`, `qa:production-pdf-canary`, `qa:production-search-ui`,
  `qa:production-prepared`, `qa:production-batch-print`, `qa:production-lab-ready-batch`
  and `qa:production-product` passed from macOS. Download path with the real renderer: a
  desktop gets a download and 0 share calls; a phone gets 1 share call and 0 downloads
  (the share function is a recording stub, as before).
- Common reagents: production answered all 82 (70 with pictograms, 0 upstream errors).
  The script compares against the 2026-11-05 audit by default and reported 28
  differences. Compared field by field with the 2026-12-11 audit rows, the primary
  classification (CID, pictograms, H codes, signal word) is identical for all 82; against
  2026-11-05 only ammonia and ammonium hydroxide differ (H402), which predates this
  release. The remaining differences are in the other-classification lists. The search
  and parsing code did not change in this release.
- Production Print QA: the post-merge run `51812827165` and the manual product-mode run
  `51814572154` passed for this SHA. The runs for `af6075f` and `0bba82f` expected SHAs
  that were never deployed; the first failed and the second was cancelled.
- Seen on production by hand: the Chinese and English interfaces both render and switch,
  and a single search for 64-17-5 returns its result with no console errors.
- Dependabot: alerts 73 and 78 (nested minimatch, development only) were dismissed as
  tolerable risk at the owner's decision. parse5 through jsdom (tests only) stays open.

## Release checkpoint — 2026-12-11 (`8e7db89`)

Runtime release for #99, #101, #102, #103 and #104, all found by the same first-user test
as `7b37f15`. Every other classification now names its publisher and report; a saved
choice that no longer matches asks to be confirmed again; a favorite is looked up again
before its details open; loading a print-history job changes neither the saved choice nor
the saved lab details, and keeps every chemical of the job. The owner approved the label
changes below and the release; release and acceptance by Claude.

- **Label content changed for 17 substances** (listed in #99). The old parser ran a report
  without pictograms into the one before it, so codes of a second report were printed on
  the main label. 16 lose H-codes that belong to that report (for example H402 on ammonia),
  8 of them also P-codes, and one prints H412 once instead of twice. Pictograms and signal
  words are unchanged, no code of a main report is lost, and the removed codes stay
  selectable as their own classification. Methyl benzoate, 2-bromotoluene and decanal lose
  H227, which Taiwan's labelling rule lists and the EU does not.
- Release SHA: `8e7db893ad5a3ae21db113dfd93f5b70e3188efd` (equal to `main`; its tree equals
  the tree verified before merge).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload, production
  deployment `ee98542b-8f9e-4508-b411-42d8cbce9b69`, Node v22.23.5 and npm 11.6.2 from a
  clean clone, uploaded with `wrangler pages deploy --branch main`. All 47 servable files
  on the canonical domain match the build.
- Backend: Railway `ghs-backend` native deploy `9f6b1ded-22e5-4fc6-912f-68318dc43575`,
  `railway up` from the clean clone after setting `BUILD_GIT_SHA` with `--skip-deploys`.
- Rollback references: frontend `8c3df9e9-7e7a-4445-af48-a4c2acb80c0a`, backend
  `5cad7360-6bcd-49ba-a92e-ee580e7b86f5` (SHA `7b37f15`).
- Before merge, on the combined tree: frontend 1,708 tests, print contract 344, QA scripts
  61, print PDFs 42/42, backend 634 passed and 1 skipped, docs, i18n, lint, build and
  bundle budget. Production QA scripts against a local build passed before the last commit
  of #99, which only touches the dictionary audit. CI passed on every PR after it was
  brought up to date with `main`.
- Dictionary audit: 1,754 rows, 0 need a person, 0 common reagent changes, 0 stale reviewed
  rows. Nine substances whose report names were not on the record were checked against ECHA,
  NITE and Safe Work Australia; an independent review agreed on all nine and recomputed the
  17 label changes.
- Acceptance: both `build-info.json` and `/api/health` report the release SHA; health
  `healthy`, PDF available; CORS allows only the canonical and Pages origins; security
  headers present on both; Download PDF gives a desktop a file with 0 share calls and a
  phone 1 share call with 0 downloads. `qa:production-health`, `qa:production-pdf-canary`,
  `qa:production-search-ui`, `qa:production-prepared` (9/9), `qa:production-batch-print`,
  `qa:production-lab-ready-batch` and `qa:production-product` passed from macOS.
  Production Print QA in product mode, manual run `48733509104`, passed.
- On production: the 17 changed and 9 reviewed substances (25 in all) return the audited
  content; before the release the same check failed for all 25. All 82 common reagents
  match the audit. Opening an old favorite prints the full label (29 P-codes for
  dichloromethane), and loading print history passes 18 of 18 checks, where a build without
  #103 and #104 passes 5.

## Release checkpoint — 2026-12-11 (`7b37f15`)

Runtime release for #97. A first-time user on a 390px phone walked from search to a
printable dichloromethane label; the fixes are what they hit: the suggestion list pushed
the input off screen, alternate GHS classifications did not say how they differ, the
responsible-profile hint did not say whom to name, and the print preview was short and
cut the 62 mm QR label. The detail comparison also lost the primary's source, which
kept a note on the default classification from saving. The owner asked for the release;
release and acceptance by Claude. Backend code and label content did not change.

- Release SHA: `7b37f15d20d0ff4a1a85021e595ae692a40638ce` (equal to `main` at release
  time; its tree equals the verified branch).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload, production
  deployment `8c3df9e9-7e7a-4445-af48-a4c2acb80c0a`, Node v22.23.5 and npm 11.6.2 from a
  clean clone. Uploaded with `wrangler pages deploy --branch main` from the release Mac,
  not the dashboard: the browser extension's tab was on another computer, so a dashboard
  upload would have sent the file from there. All 46 servable files on the canonical
  domain match the verified build.
- Backend: Railway `ghs-backend` native deploy
  `5cad7360-6bcd-49ba-a92e-ee580e7b86f5`, `railway up` from the clean clone after setting
  `BUILD_GIT_SHA` with `--skip-deploys`. Its code is unchanged since `3af63bc`; it was
  deployed so both domains and health report one SHA.
- Rollback references: frontend `bc2d1366-0312-4159-9e47-7528b0039887`, backend
  `73cd0676-e044-4185-9aa7-160b73886c60` (SHA `3af63bc`).
- Before merge: frontend 1,607 tests, print contract 344, QA scripts 61, print PDFs
  42/42, backend 609 passed and 1 skipped, docs, i18n, lint, build and bundle budget; PR
  CI passed. Production QA scripts against a local build passed: search UI, print
  handoff 6/6, prepared solutions 9/9, batch, lab-ready batch.
- Acceptance: both `build-info.json` and `/api/health` report the release SHA; health
  `healthy`, PDF available; CORS allows only the canonical and Pages origins; security
  headers present on both origins; Download PDF gives a desktop a file with 0 share
  calls and a phone 1 share call with 0 downloads. `qa:production-health`,
  `qa:production-pdf-canary`, `qa:production-search-ui` (7/7),
  `qa:production-prepared` (9/9), `qa:production-batch-print`,
  `qa:production-lab-ready-batch`, and `qa:production-product` (51/51) passed from macOS.
  Production Print QA in product mode, manual run `48610904117` and the post-merge run
  `48610632522`, passed.
- On production at 375px: header actions fit one row, typed text stays visible with the
  suggestion list open, the alias row shows the alias, alternate classifications list
  added and missing H-codes, the detail comparison's default column shows the ECHA
  source with 1,930 reports, and the QR label preview scales to 0.521 with the whole
  label and QR code visible and no horizontal overflow.
- Common reagents: for all 82, production shows the audited primary classification (CID,
  pictograms, H-codes, signal word; 70 with pictograms). 27 differ from the 11-05 audit
  only in their list of other classifications. The backend is unchanged, so this is
  PubChem data that changed since 11-05, not this release.
- Dictionary audit at the release SHA passed after a rerun: 1,754 rows, 1,584 with hazard
  data, 0 need a person, 0 common reagent changes, 0 stale reviewed rows. The first pass
  ran alongside the acceptance scripts at concurrency 8; PubChem answered HTTP 503 for
  339 rows and kept refusing this Mac for about an hour, so those rows were rerun at
  concurrency 2 once it answered. The drifted other classifications therefore name no
  unread report.

## QA script fix — 2026-11-06

No release: only QA scripts changed, and production stays at `3af63bc`. The known limit
from `d5cd926`, where `ethylene-oxide-a4-primary-continuation` failed on macOS, is
fixed. A page flip now marks the old preview document, and the check waits for the new
document and its images before inspecting page 2. `qa:production-prepared` waited a
fixed 300 ms, so it could read the old page and leave page 2 unchecked; it now waits the
same way.

- Against production on macOS, that case alone: the old script failed 5 of 6 runs, the
  new one passed 6 of 6.
- With pictograms delayed by 1.5 seconds: the old script failed 3 of 3, the new one
  passed 3 of 3.
- With only page 2's pictograms made to fail: the new script still reports
  `preview-next-critical-elements-visible` for all 6 and nothing on page 1.
- `qa:production-prepared` and `qa:production-product` passed with the new scripts.
- That merge made production look stale: the freshness target used the same list as
  "should QA rerun", and changing a QA script should rerun QA but ships nothing. The
  resolver now leaves the production QA scripts out of the freshness decision. The
  post-merge run `42163511043` got stuck on this, waiting for a deploy that was not
  coming.

## Release checkpoint — 2026-11-05 (`3af63bc`)

Runtime release for #92. Download PDF tried the share sheet first, and desktop Chrome
reports that it can share files, so a desktop opened a share window and only downloaded
after it was cancelled. Desktops now download directly; phones and tablets keep the
share sheet and download if it is cancelled or unavailable. The owner asked for the fix
and the release; release and acceptance by Claude. Label content did not change.

- Release SHA: `3af63bc82e8b47831258284c34d5c3a31a634f11` (equal to `main` at release
  time).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload, production
  deployment `bc2d1366-0312-4159-9e47-7528b0039887`, Node v22.23.1 and npm 11.6.2 from a
  clean clone. All 46 servable files on the canonical domain match the verified build.
- Backend: Railway `ghs-backend` native deploy
  `73cd0676-e044-4185-9aa7-160b73886c60`, `railway up` from the clean clone after setting
  `BUILD_GIT_SHA` with `--skip-deploys`. Its code is unchanged; it was deployed so both
  domains and health report one SHA.
- Rollback references: frontend `704d870e-09ec-4189-a993-2b42bae83f22`, backend
  `46db2f2e-ffac-4f35-9a68-8995c19aaaeb` (SHA `eaab03c`).
- Before merge: frontend 1,588 tests, print PDFs 42/42, backend 609 passed and 1 skipped,
  docs and i18n checks. Production QA scripts against a local build passed: search UI,
  print handoff 6/6, prepared solutions 9/9, batch, lab-ready batch.
- Acceptance: both `build-info.json` and `/api/health` report the release SHA; health
  `healthy`, PDF available; `qa:production-health` and `qa:production-pdf-canary` passed;
  CORS allows only the canonical and Pages origins; security headers present on both
  origins. Production returned the audit's data for all 82 common reagents (70 with
  pictograms, 12 with no data, 0 differences, 0 upstream errors).
- `qa:production-search-ui`, `qa:production-prepared`, `qa:production-batch-print`,
  `qa:production-lab-ready-batch`, and `qa:production-product` passed from macOS. Manual
  Production Print QA in product mode, run `42062116606`, passed.
- Download path on production, with the real PDF renderer: a desktop browser that
  reports file sharing gets a download and 0 share calls; a phone gets 1 share call with
  the PDF and 0 downloads. The same check fails against the previous release. The share
  function was a recording stub on both, because a headless browser cannot show the
  sheet, so a real phone's share sheet has not been pressed. The owner's own desktop
  Chrome reports file sharing, no coarse pointer, and no phone user agent, which selects
  the download path; the button was not pressed there.
- The five print-validation PDFs regenerated from this release render pixel-identical at
  70 dpi to those from `eaab03c`, generated with no share stub.
- Physical printing remains unverified.

## Release checkpoint — 2026-11-05 (`eaab03c`)

Runtime release for #90, with the public-tree cleanup #89 and the #88 record in the
same deployment. Since `11e1114` (2026-05-11) a CAS lookup took the first PubChem
substance record, so nitric acid, acetic acid, and other common reagents showed no
GHS data and others showed another substance's hazards. A CAS now resolves to the
compound most of its substance records agree on, reports about another substance
are no longer offered, and a full-dictionary audit gates the release. The owner
read the common-reagent comparison before release and approved it; release and
acceptance by Claude.

- Release SHA: `eaab03c6df93763443b5b7350278e780c1d26cca` (equal to `main` at
  release time). Its tree is identical to the tree checked locally before merge.
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload,
  production deployment `704d870e-09ec-4189-a993-2b42bae83f22`, Node v22.23.1 and
  npm 11.6.2 from a clean clone. All 45 servable files on the canonical domain
  match the verified build.
- Backend: Railway `ghs-backend` native deploy
  `46db2f2e-ffac-4f35-9a68-8995c19aaaeb`, `railway up` from the clean clone after
  setting `BUILD_GIT_SHA` with `--skip-deploys`.
- Rollback references: frontend `411028e7-b142-441d-8943-9ad6c48d496a`, backend
  `fc6c65ff-b335-43ec-a880-795ff5d637c9` (SHA `d5cd926`).
- Before merge, on the integrated tree: frontend 1,583 tests, print contract 344,
  QA scripts 56, print PDFs 42/42, backend 609 passed and 1 skipped, docs and i18n
  checks. Production QA scripts against a local build passed: search UI, print
  handoff 6/6, prepared solutions 9/9, batch, lab-ready batch.
- Dictionary audit against real PubChem: 1,754 rows, 1,583 with hazard data, 0
  needing a person, 0 common reagent changes, 0 stale reviewed rows.
- Acceptance: both `build-info.json` and `/api/health` report the release SHA;
  health `healthy`/`ready`, PDF available; `qa:production-health` and
  `qa:production-pdf-canary` passed; CORS allows only the canonical and Pages
  origins (`https://evil.example` gets 400 without allow-origin); security headers
  present on both origins. Production returned the audit's data for all 82 common
  reagents (70 with pictograms, 12 with no GHS data in PubChem or no data by
  review, 0 differences, 0 upstream errors). The production UI was checked for
  nitric acid, sodium chloride, xylenes, and sodium hydride.
- `qa:production-search-ui`, `qa:production-prepared` 9/9, `qa:production-batch-print`,
  `qa:production-lab-ready-batch`, and `qa:production-product` passed from macOS.
  The ethylene oxide limit noted in the checkpoint below did not appear this run; the
  script is unchanged. Manual Production Print QA in product mode, run
  `42048350152`, passed.
- Known limit: the audit finds records and reports about the wrong substance. It
  cannot tell whether a classification is accurate, so the SDS reminder stays.
- Physical printing remains unverified.

## Release checkpoint — 2026-11-05 (`d5cd926`)

Runtime release for #87: names resolve only to that compound, prepared-solution
labels carry the solvent's hazards and no gas-container hazards, container labels
keep every H code ranked by severity, and `follow-redirects` moves to 1.16.2.
Before release, production returned the wrong compound for common names (`HCl`
returned Tris HCl, `dichloromethane` a palladium complex, `gold` gold trichloride,
`methane` methanesulfonic acid, `lead` lead tetraacetate). Released under the
manual provider-native model with the owner's authorization; release and
acceptance by Claude.

- Release SHA: `d5cd926bad4eb709e1271c502943eaed61e06319` (equal to `main` at
  release time).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload,
  production deployment `411028e7-b142-441d-8943-9ad6c48d496a`, Node v22.23.1
  and npm 11.6.2 from a clean clone, same origins and feature flags. After upload
  all 45 servable files on both the canonical and Pages domains match the verified
  build (`index.html` compared at `/`, because `/index.html` redirects there).
- Backend: Railway `ghs-backend` native deploy
  `fc6c65ff-b335-43ec-a880-795ff5d637c9` (`railway up` from the clean clone after
  setting `BUILD_GIT_SHA` with `--skip-deploys`, so only one deployment was
  created).
- Rollback references: frontend `88df4e56-6eb5-48a8-8829-d7331fa0a939`, backend
  `f0daedc9-afbf-43cd-ab06-824cb2d79268` (SHA `ac2a88a`).
- Acceptance: both `build-info.json` and `/api/health` report the release SHA;
  health `healthy`/`ready`, PDF available; `qa:production-health` and
  `qa:production-pdf-canary` passed; CORS allows only the canonical and Pages
  origins (`https://evil.example` gets 400 without allow-origin); security headers
  present on both origins. The five queries above now return the right compound,
  through the API and, for `HCl`, through the production UI.
- Manual Production Print QA in product mode, run `41966468116`, passed end to end
  (19/19 steps), including the freshness gate; the post-merge run `41966086681`
  also passed.
- Known QA script limit: run from macOS, `qa:production-smoke` fails
  `ethylene-oxide-a4-primary-continuation` on
  `preview-next-critical-elements-visible`. The check inspects page 2 right after
  `srcdoc` changes, and `waitForPreviewImagesReady` still sees the old document, so
  some pictograms read as not ready. With a 3-second wait the case passes, and the
  production UI shows all 6 pictograms on page 2. The Linux runners are unaffected.
  The script is unchanged in this release.
- Behaviour to expect: merged solvent hazards add content, so some label and stock
  combinations now stop and ask for a larger label instead of printing.
- Physical printing remains unverified. Dependabot #70 (`follow-redirects`) is
  addressed by the lockfile update in this release.

## Release checkpoint — 2026-11-01 (`ac2a88a`)

Runtime release for #83 (pypdf 6.21.2 → 6.21.4; CVE-2026-119203 to
CVE-2026-119209, which had started failing the Backend pip-audit step). #82
(black 26.10.1) only touches `backend/requirements-dev.txt` and does not ship.
The frontend build output is byte-identical to the 06f38b1 release except
build-info.json. Released under the manual provider-native model with the
owner's authorization; release and acceptance by Claude. Before release, the
pypdf 6.21.4 wheel and sdist SHA-256 digests were checked against PyPI and
their provenance attestations, which name the same trusted publisher as 6.21.2
(GitHub `py-pdf/pypdf`, `publish-to-pypi.yaml`, environment `pypi`).

- Release SHA: `ac2a88a3bc0947a431fb3a59eecfa161e60025f7` (equal to `main` at
  release time).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload,
  production deployment `88df4e56-6eb5-48a8-8829-d7331fa0a939`, Node v22.23.1
  and npm 11.6.2 from a clean clone, same origins and feature flags. Before
  upload, 40 of the 41 servable files were byte-identical to production (only
  `build-info.json` differed); after upload all 41 files on both the canonical
  and Pages domains match the verified build.
- Backend: Railway `ghs-backend` native deploy
  `f0daedc9-afbf-43cd-ab06-824cb2d79268` (`railway up` from the clean clone
  after setting `BUILD_GIT_SHA` with `--skip-deploys`, so only one deployment
  was created). The build log shows `pypdf-6.21.4` installed.
- Rollback references: frontend `4e8e335b-da4d-46b6-9d45-25743a4d1ee9`,
  backend `d07e9c06-33fc-421c-8490-0b3bfb0b71c5` (SHA `06f38b1`, built after
  Railway's 2026-10-21 incident).
- Acceptance: both `build-info.json` and `/api/health` report the release SHA;
  health `healthy`/`ready`, PDF available; `qa:production-health` (no failures
  or warnings) and `qa:production-pdf-canary` passed; CORS allows only the
  canonical and Pages origins (`https://evil.example` gets 400 without
  allow-origin); security headers present on both origins.
- Manual Production Print QA in product mode, run `41314663263`, passed end to
  end (19/19 steps), including the freshness gate. Post-merge runs: the #83 run
  `41313395273` (`aba9ceb`) failed only at the freshness gate after 60 attempts,
  as expected, because production went from `06f38b1` straight to `ac2a88a`;
  the #82 run `41313534528` (`ac2a88a`) then passed 19/19 against this
  deployment.
- Alerts: Dependabot #63 (`black`) closed as fixed when #82 merged. GitHub
  never raised Dependabot alerts for the pypdf CVEs (pip-audit caught them), so
  there is nothing to close there. #59 (postcss-selector-parser) has been
  withdrawn. New on 2026-11-01 and left for the next dependency batch:
  #70 `follow-redirects` 1.16.1 (runtime scope, high, fixed in 1.16.2), #72
  `minimatch` (development, fixed in 11.0.1), #69 `deepmerge` (development,
  low, no fix yet); #71 `glob` was auto-dismissed.

## Release checkpoint — 2026-10-24 (`06f38b1`)

Runtime release for #80 (frontend advisories: follow-redirects 1.16.1,
source-map-js 1.2.2, postcss-selector-parser 6.1.5, Vite 6.4.5). The frontend
build output is byte-identical to the ef2a9f2 release except build-info.json;
the backend release only syncs the build SHA. Released under the manual
provider-native model with the owner's authorization; release and acceptance
by Claude. Before merge, the four lockfile entries were checked against the npm
registry (integrity matches, same publishers as the previous versions, Vite
with SLSA provenance).

- Release SHA: `06f38b19ba4d02114900fde19bad93c1d724f208` (equal to `main` at
  release time).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload,
  production deployment `4e8e335b-da4d-46b6-9d45-25743a4d1ee9`, Node v22.23.1
  and npm 11.6.2 from a clean clone, same origins and feature flags; all 41
  servable production files match the verified build.
- Backend: Railway `ghs-backend` native deploy
  `d07e9c06-33fc-421c-8490-0b3bfb0b71c5` (`railway up` from the clean clone
  after setting `BUILD_GIT_SHA` with `--skip-deploys`).
- Rollback references: frontend `44f05441-ed05-49cb-8612-48b25733d024`,
  backend `498e14ce-24d0-43c7-9620-a5e1c558edd3` (SHA `ef2a9f2`).
- Acceptance: both `build-info.json` and `/api/health` report the release SHA;
  health `healthy`/`ready`, PDF available; `qa:production-health` (no failures
  or warnings) and `qa:production-pdf-canary` passed; CORS allows only the
  canonical and Pages origins (`https://evil.example` gets 400 without
  allow-origin); security headers present on both origins.
- Manual Production Print QA in product mode, run `40096444724`, passed end to
  end (19/19 steps), including the freshness gate; the post-merge run
  `40096179240` also passed. The run after #78 (docs only, `bf46aca`),
  `40096593575`, passed against this deployment.
- Remaining: Dependabot #59 stays open until GHSA-rj75-hqrm-r3gf lists 6.1.5
  (the upstream 6.x backport) as patched; braces (#58) has no fix and its
  advisory and alert were withdrawn on 2026-10-23. New alert #63: `black`
  26.3.1 in `backend/requirements-dev.txt` (CVE-2026-114134, fixed in 26.10.1;
  development only, and CI's pip-audit checks `requirements.txt` only) is left
  for the next dependency batch.

## Release checkpoint — 2026-10-24 (`ef2a9f2`)

Runtime release for #79 (pypdf 6.19.0 → 6.21.2; CVE-2026-113786 and
CVE-2026-113789 to CVE-2026-113795, which had started failing the Backend
pip-audit step). Released under the manual provider-native model with the
owner's authorization: backend, frontend build and Direct Upload (Claude in
Chrome), and acceptance by Claude.

- Release SHA: `ef2a9f2c06b7673dff56cbe27d80f3b0ac30dd06` (equal to `main` at
  release time). Frontend source is unchanged since `4c04559`.
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload,
  production deployment `44f05441-ed05-49cb-8612-48b25733d024`. Built from a
  clean clone with Node v22.23.1 and npm 11.6.2, same backend/public origins
  and feature flags as before. Before upload, 40 of the 41 servable files were
  byte-identical to the previous production build (only `build-info.json`
  differed); after upload all 41 production files match the verified build.
- Backend: Railway `ghs-backend` native deploy (`railway up` from the clean
  clone) `498e14ce-24d0-43c7-9620-a5e1c558edd3`, `Dockerfile.ghs-backend`;
  `BUILD_GIT_SHA` was set with `--skip-deploys` first, so only one deployment
  was created. The build log shows `pypdf-6.21.2` installed.
- Rollback references: frontend `30590404-a219-48df-b56e-17d67b707226`,
  backend `b99f00d9-04c7-41d7-a3f8-e74d288c6e81` (SHA `4c04559`). The backend
  reference predates Railway's 2026-10-21 security incident, and Railway warns
  that redeploying pre-incident builds fails; if a backend rollback is needed,
  run `railway up` from a clean clone of `4c04559` instead.
- Acceptance: both `build-info.json` and `/api/health` report the release SHA;
  health `healthy`/`ready`, PDF available; `qa:production-health` and
  `qa:production-pdf-canary` passed with no failures or warnings; CORS allows
  only the canonical and Pages origins (`https://evil.example` gets 400 without
  allow-origin); HSTS, nosniff, referrer, permissions, CSP/frame headers present
  on both origins.
- Manual Production Print QA in product mode, run `39997447442`, passed end to
  end (19/19 steps), including the freshness gate. The post-merge run
  `39996988227` also passed: the release finished while its freshness gate was
  still waiting.

## Railway security disclosure — 2026-10-23 (no GHS action needed)

Railway reported on 2026-10-21 that stored environment variables may have been
decrypted by a third party and asked customers to rotate them. A names-only
readback on 2026-10-23 showed `ghs-backend` holds only `BUILD_GIT_SHA`,
`CORS_ORIGINS`, `PUBLIC_APP_URL` and Railway-provided metadata, no secrets, and
the backend deploys natively rather than from GitHub, so Railway's GitHub token
reset does not affect it. Decision: change nothing, because a variable change
triggers a redeploy and Railway warns that redeploying pre-incident builds
fails. `/api/health` was healthy at `4c04559`
on 2026-10-23.

## Release checkpoint — 2026-10-09 (`4c04559`)

Runtime release for #76 (frontend Dependabot advisories: axios 1.20.0,
js-yaml 4.3.2, brace-expansion 1.1.21/2.1.7; Playwright 1.64.0). Released
under the manual provider-native model with the owner's authorization:
backend and build by Claude, frontend Direct Upload by Codex (Computer Use),
acceptance by Claude.

- Release SHA: `4c04559b090898c0f173af3e37e6fbde6f0a68df` (equal to `main` at
  release time). No backend code changed since `6f95cd5`; the backend release
  only synced `BUILD_GIT_SHA`.
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload,
  production. Built from a clean clone with Node v22.23.1 and npm 11.6.2 (the
  `packageManager` pin; Node 22's bundled npm 10 rejects the new lockfile in
  `npm ci`), same backend/public origins and feature flags as the previous
  build. A rebuild of `6f95cd5` with those settings was byte-identical to the
  previous production files; all 41 servable files now in production match the
  verified `4c04559` build.
- Backend: Railway `ghs-backend` native deploy
  `b99f00d9-04c7-41d7-a3f8-e74d288c6e81`, `Dockerfile.ghs-backend`.
- Rollback references: frontend `74055581-99fb-4ae7-970f-741fdc0ceafc`,
  backend `cfd2e783-8aa9-4fea-8da4-7c3218cfc858` (SHA `6f95cd5`).
- Acceptance: both `build-info.json` and `/api/health` report the release SHA;
  health `healthy`/`ready`, PDF available; `qa:production-health` and
  `qa:production-pdf-canary` passed with no failures or warnings; CORS allows
  only the canonical and Pages origins (`https://evil.example` gets 400 without
  allow-origin); HSTS, nosniff, referrer, permissions, CSP/frame headers present
  on both origins.
- Manual Production Print QA in product mode, run `37919571166`, passed end to
  end, including the freshness gate. The post-merge run `37801429611` failed
  before the frontend release, as expected.
- Remaining frontend `npm audit` findings (8) are all in the Tailwind v3 build
  chain (`braces` has no patched version); they are build-time only.

## Release checkpoint — 2026-10-03 (`6f95cd5`)

Runtime release for #74 (pypdf 6.16.1 → 6.19.0, eight PYSEC-2026-415x
advisories) together with #73 (scheduled QA freshness target). Released by
Codex under the manual provider-native model with the owner's authorization;
accepted by Claude.

- Release SHA: `6f95cd5d8d71df9d1c96d655d2f8e5eed3af5e1c` (equal to `main` at
  release time).
- Frontend: Cloudflare Pages `ghs-label-quick-search-shadow` Direct Upload,
  production deployment `74055581-99fb-4ae7-970f-741fdc0ceafc`; 43 files,
  Node v22.23.1, same backend/public origins and feature flags as the previous
  build (main JS byte-identical; only build metadata changed).
- Backend: Railway `ghs-backend` native deploy
  `cfd2e783-8aa9-4fea-8da4-7c3218cfc858`, `Dockerfile.ghs-backend`,
  healthcheck `/api/health`; only the build SHA field was synced.
- Rollback references: frontend `b34eaa99-3cc2-40ef-8df0-1cbc86c83736`,
  backend `720407b3-de57-412e-8f06-801f2b85d280` (SHA `13c5694`).
- Acceptance (Codex, re-verified by Claude): both `build-info.json` and
  `/api/health` report the release SHA; health `healthy`/`ready`, PDF
  available; `qa:production-health` and `qa:production-pdf-canary` passed;
  CORS allows only the canonical and Pages origins; HSTS, nosniff,
  referrer, permissions, CSP/frame headers present on both origins.
- Manual Production Print QA in product mode (same mode as the weekly
  schedule), run `37134532193`, passed end to end, including the new
  "Resolve production freshness target" step, the freshness gate, and the
  selected production print QA.
- The Railway account moved from trial to the Hobby plan on 2026-10-03, so the
  backend no longer depends on trial credits.

## Diagnosis checkpoint — 2026-10-03

Root cause of the September 14/21/28 scheduled Production Print QA failures
(diagnosed read-only on 2026-10-03; fix below):

- Production is healthy. `https://ghs.yuchelab.com/build-info.json` and
  `https://ghs-api.yuchelab.com/api/health` both report `gitSha`
  `13c5694260cb4fc66141933ee008e263d00bf983` (built 2026-09-08); health is
  `healthy` / `ready`. Frontend is Cloudflare Pages
  (`ghs-label-quick-search-shadow.pages.dev`); backend is Railway project
  `ghs-label-quick-search-shadow`, service `ghs-backend` (`sfjhrvyl.up.railway.app`).
- `main` moved to `4cef004` through five non-runtime commits (#70–#72: docs,
  workflow, QA scripts/tests, `frontend/package.json` test-script list only),
  so nothing was redeployed under manual release mode.
- Scheduled runs skip the relevance classifier (`run_full=true`) and
  `resolveProductionQaExpectedSha` falls back to `GITHUB_SHA` = `main` HEAD.
  The freshness gate therefore waits for `4cef004` that will never be
  deployed, exhausts 60 attempts for both `frontend-html-and-asset` and
  `backend-health`, and skips print QA. It is a false freshness failure, not
  an outage or print defect.
- The next scheduled run (`0 20 * * 1`, Tue 04:00 Asia/Taipei) will fail the
  same way until scheduled runs pin the expected SHA to the deployed or last
  runtime-relevant commit, or the schedule is paused.
- Fix (branch `claude/qa-deployed-freshness-target`): the job now exposes the
  source commit as `PRINT_QA_SOURCE_GIT_SHA`, and a new "Resolve production
  freshness target" step reads the live frontend `build-info.json` and runs
  `.github/scripts/resolve-production-expected-sha.sh`. If the deployed commit
  is an ancestor of the source commit and every change in between is
  non-runtime (existing classifier; `frontend/package.json` counts as
  non-runtime only when just `test:*`/`qa:*` scripts changed), the deployed
  commit becomes `PRINT_QA_EXPECTED_GIT_SHA`; otherwise the source commit stays
  the strict target. For the current state it resolves `4cef004` → `13c5694`.
  Covered by new tests in `frontend/scripts/__tests__/production-qa-trust.test.mjs`.
- Hosting risk: the Railway account trial notice (2026-09-30) says apps pause
  when the trial expires (~2026-10-07) or credits run out; `ghs-backend` and
  BakeCalc production both run on this account.

## Monitoring checkpoint — 2026-09-29

Read-only GitHub Actions verification found three consecutive failed scheduled
Production Print QA runs on September 14, 21, and 28 (UTC), all at source
`4cef004912fe72f2aa1e1533c833c88ab3391754`. The latest
[run 36476562345](https://github.com/rjsky311/GHS-label-quick-search/actions/runs/36476562345)
spent approximately 48 minutes in `Wait for production freshness` before
failing: `frontend-html-and-asset` and `backend-health` each exhausted 60
attempts. The downstream production print QA step was skipped. This proves
a failed freshness gate, not a confirmed printing defect or current outage.

Next maintenance triage should compare the intended runtime source, deployed
frontend/backend versions, and the existing relevance gate before another
run. The root cause and current live service health remain unverified. No
workflow was rerun, canceled, disabled, or modified, and no release was made.
The earlier September 8 release and manual-deployment decisions below remain
historical evidence; this checkpoint adds a concrete monitoring issue without
starting an implementation batch.

This is the canonical planning entry point for the project. Read this file
first when choosing the next autonomous product slice. Use the linked planning
and QA files only after this file has set the priority.

The priority order below is a default decision system, not a permanent
autopilot. Use `AUTONOMOUS_WORKFLOW.md` to re-rank after several completed
slices, after 10-20 commits cluster around one workstream, or when user
feedback shows that another product bottleneck has become more important.

Platform migration and retirement checkpoint (2026-09-08): the
owner-authorized first-party domain cutover was promoted through PR #67 and
the dedicated legacy Zeabur `GHS-label` project was subsequently deleted after
exact project/service confirmation. The repository `ZEABUR_TOKEN` and merged
migration branch were also removed. The canonical frontend is
`https://ghs.yuchelab.com` on Cloudflare Pages and the canonical backend is
`https://ghs-api.yuchelab.com` on Railway. Both report deployed source SHA
`051baa2f8c547d4f5a2c414dded9d91d28b90b99` at the promotion boundary; both
custom domains have valid TLS, the frontend CSP points to the canonical API,
canonical CORS is allowed, and an unrelated origin is rejected. A real A4 PDF
render and an eight-row deployed synthetic-fixture browser pass covering batch
summary, export preview, all three label outputs, canonical QR targets, 390 px
layout, and console health passed. Provider-native Cloudflare/Railway URLs
remain available, but they are aliases for the current infrastructure rather
than a separate legacy stack. Live PubChem-backed lookup remains an external
evidence gap because the upstream GHS endpoint returned HTTP 503. Production
QA now records the bounded rendered retry contract as
`external-upstream-unavailable`, keeps exact-SHA health/bundle/PDF gates hard,
and stops downstream product walks that cannot run without source data. The
migration source-promotion gate remains self-validating: accepted production must expose
the same full SHA as `origin/main` through both canonical health surfaces.

Data Correction / Admin no-op audit checkpoint (2026-09-08): the local pilot
store reported `openWorkItemCount: 0`, `attentionSignalCount: 0`, no open
correction requests or miss queries, no manual entries or aliases awaiting
review, and no inactive reference links. The maintainer-only candidate
discovery dry run checked zero queued requests, returned zero candidates,
reported `publicDataChanged: false`, and left the original `pilot.db` SHA-256
unchanged. Focused backend storage/discovery/handoff/name-search tests passed
269 tests; focused frontend correction/admin tests passed 87 tests. This closes
the explicitly requested audit without inventing queue data or opening another
admin feature slice. Reopen only when real queue or user evidence appears.

Release and monitoring-mode decision checkpoint (2026-09-08): the owner chose
the recommended low-frequency manual provider-native release model. GitHub
remains the source and CI layer; runtime-impacting releases use Cloudflare Pages
Direct Upload for the frontend and Railway's provider-native deployment path
for the backend, followed by exact full-SHA readback on both canonical health
surfaces and production QA. Do not add GitHub deployment credentials or an
automatic provider-deploy workflow. Explicitly non-runtime commits may advance
`main` without advancing the production runtime SHA; report both SHAs and let
the relevance-gated Production Print QA skip them. The detailed contract is in
`AUTONOMOUS_WORKFLOW.md`.

There is no active implementation batch after this checkpoint. Physical print
validation remains deferred until the owner has actual paper/label stock,
printer/scaling conditions, and QR/readability checks to perform. Real batch
review/export handoff validation remains deferred until an actual batch file,
recipient, or observed handoff problem exists. Do not generate synthetic work
to simulate either deferred item. Reopen work only from a concrete trigger:
runtime product change or user report, CI/production failure, physical-print
readiness, a real batch/export handoff, real admin queue evidence, or a Railway
trial/billing decision that requires owner action.

Current roadmap direction: `LAB_WORKFLOW_READINESS_ROADMAP.md` defines the next
product phase while real physical printing remains deferred. Use it to keep the
next slices oriented around human-first lab workflow clarity: prepared-solution
entry, batch review/export handoff, data correction/source trust, safe
agent-readable access, and daily-use comfort. Prepared Solution Entry Clarity
is now shipped and production-verified, and the `c3b3bc3` Production Print QA
Zeabur-probe fallback hygiene fix is closed. The Agent-Ready API Scope Decision
is now closed on `35c3067`, and the `agent_label_summary.v0` backend
contract/fixture slice is closed on `b0260bb`; the Agent label summary endpoint
v0 slice is closed on `2b9dfe4`. The Agent `/llms.txt` guide slice is closed on
`e582f0c`, and the follow-up live availability audit verified that production
OpenAPI, `/llms.txt`, and the read-only label-summary endpoint are reachable.
All four implementation slices and the availability audit have green local or
remote evidence at the slice boundary. Follow-up docs-only reconciliations on
`74976a3`, `c432d22`, and `92200fb`, followed by the state checkpoint at
`fab9248`, aligned the roadmap/live queue with that shipped state and removed
stale active-slice wording. This cleanup record is intentionally non-recursive:
later no-op audits or wording-only maintenance do not become new product-slice
evidence unless they change slice status, evidence gates, or promotion
triggers. On 2026-06-28, the owner explicitly approved both Daily-use Comfort /
Dark Bench and Batch Review And Export Handoff Clarity as next roadmap
directions and delegated ordering. Daily-use Comfort / Dark Bench Activation v0
is shipped and production-verified: implementation commit `0ea7aab`, local
state record `2d1de99`, production SHA
`2d1de9915bb8c10cfb8fc2fd1138269e91b58f31`, GitHub CI run `28322688691`,
Production Print QA run `28322728851`, expected-SHA production health, and
live Dark Bench workbench QA all passed. Keep Batch/export handoff second and
evidence-gated until a real batch list, export example, workbook audit,
production QA failure, screenshot, or user report selects the concrete handoff
issue.
The 2026-06-29 Dark Bench legibility follow-up is locally verified from an
owner/user report that main-page, post-query, and pre-print text colors were
unclear. It keeps print previews and label output white/unchanged, replaces
fixed light-theme chrome/control colors with notebook tokens across the
reported surfaces, and adds regression tests plus desktop/mobile browser
screenshots for the three surfaces. This is a follow-up comfort slice, not a
new print-product or backend/API scope change.

Diagnostic closure checkpoint (2026-07-15): PR #44 was merged as
`c7737436e1121fd83cdc01556ce3de9d8d97e25c`. Main CI and Production Print QA
run `29417342863` passed the exact SHA: Zeabur freshness, active PDF canary,
search UI, prepared, batch, print handoff, H/P coverage, inline Dockerfile
parity, and all 9 product blocks are green with zero failures/warnings. The
line-by-line evidence record is
`docs/evidence/2026-07-15-diagnostic-closure.md`; all 18 findings are closed.
The original main protection (including one-review requirement) was restored
after the owner-authorized merge.

Production-readiness hardening checkpoint (2026-07-16): PR #46 was merged as
`655b155c9f06ad095ddaaa23f141c1f3ead277bf`. Main CI run `29478467505`,
Production Print QA run `29478558444`, exact-SHA Zeabur freshness, live HSTS,
backend readiness/PDF capability, active PDF canary, search UI, 6/6 print
handoff cases, 9/9 prepared/reprint/preset cases, the 51-item batch workflow,
and all 8 product blocks passed with zero report failures or warnings. The
repository was removed from the Genspark builder app without changing the
app's 27 other selected repositories, and the original one-review branch
protection was restored immediately after the owner-authorized merge. The
canonical evidence record is
`docs/evidence/2026-07-16-production-readiness-hardening.md`. This hardening
slice is closed; only real printer/paper/stock, thermal quality, physical
readability, and printed-QR device checks remain as external owner validation.
Do not open another software slice from this checkpoint without fresh product
or operational evidence.

Active print simplification baseline: `SIMPLIFIED_LABEL_OUTPUT_MODEL.md` is the
canonical product model for label-printing work. It replaces the prior
first-level print UI model with exactly three outputs: complete A4/Letter
label, QR small label, and identification small label.

Scientific lookup skill evaluation: `SCIENTIFIC_AGENT_SKILLS_EVALUATION.md`
records the reviewed `K-Dense-AI/scientific-agent-skills` repository and the
current decision to avoid full installation. Reopen that file only for future
data-governance, dictionary-cleanup, SDS/reference, or literature-checking
work.

Product scope gate: `PRODUCT_SCOPE_GATE.md` defines the project-level
"grill me" workflow for large or ambiguous product decisions. Use it before
changing product direction, label-printing models, data trust boundaries,
workflow simplification, or multi-surface UX behavior when the acceptance
standard is not already clear.

Persona integration: role-based workflows are pinned as scenario gates in
`frontend/src/__tests__/persona*.integration.test.js`. Simulated or external
survey feedback is product-research input only; it is never GHS correctness,
SDS, legal, or compliance validation. The first simulated survey opened the
bounded Batch Review Self-Service Clarity slice, and its write-up is no longer
kept in this repository.

External design exploration: output from an external design tool is advisory
input for UI hierarchy and handoff language only. It is not GHS, SDS, legal,
data-trust, or print-safety authority, and mock code is never applied directly.

Production UI checkpoint: `PRODUCTION_UI_CHECKPOINT_2026_06_18.md` records
the shipped experiment-notebook main-screen and simplified print-workflow
polish baseline, the deployed SHA, green production QA, and the visual
acceptance screenshot package. Treat that slice as closed unless fresh
screenshot, PDF, physical-print, CI/deployment, or admin/export evidence opens
a concrete new issue.

Proactive insight habit: `AUTONOMOUS_WORKFLOW.md` requires each meaningful
work slice to surface newly noticed blind spots, repeated-fix patterns,
workstream imbalance, or QA/user-purpose mismatches, then record actionable
insights in docs, tests, QA checks, or the backlog.

Current product requirements decisions: `PRODUCT_REQUIREMENTS_DECISIONS.md`
pins the 2026-05-22 requirements alignment for target users, priority order,
three-output labels, Chinese-name candidate handling, in-app correction intake,
batch workflow acceptance, and completion standard. Read it before converting
the current data-governance or correction-intake direction into code.

Post-95 target selection: `POST_95_REPRIORITIZATION.md` records the current
re-rank after the 95% Lab-Ready Pilot target shipped. Use it after this file
when choosing the next major product slice. The latest post-95 owner doc is
`PILOT_OPERATIONS_READY_PLAN.md`; it is now the shipped Pilot Operations Ready
baseline, with the operator-facing checklist in `PILOT_RUNBOOK.md`.
`LAB_READY_PILOT_95_PLAN.md` is the shipped 95% evidence packet, not an active
unfinished target.

Current major productization baseline: `BATCH_FIRST_LAB_PILOT_V1_PLAN.md` is
now the shipped/monitoring owner doc for the latest batch-first round, not an
open implementation target. Use it after the shipped pilot evidence docs as
the evidence baseline for new monitoring-driven slices in batch review flow,
batch label confidence, batch export usefulness, correction/admin triage, or
bounded maintainability work that directly supports those workflows.

Shipped short-term evidence: `PILOT_EVIDENCE_AND_MAINTAINABILITY_PASS.md`
records the representative pilot-evidence audit, export conclusion,
data-quality next-step recommendation, maintainability audit, and historical
doc cleanup. Treat it as evidence for the current target, not as the active
unfinished slice.

## 1. Product Positioning

GHS Label Quick Search is a free public GHS lookup and label-printing utility.
Its first job is to help lab, operations, and safety-adjacent users search a
chemical, understand the hazard source, preview the correct label output, and
print without becoming layout experts.

The product may support brand visibility, support requests, education, and
future indirect monetization, but those surfaces must stay outside
safety-critical label content. Printed GHS labels are not ad inventory.

Core product promises:

- Search should quickly return useful chemical identity, GHS classification,
  SDS/reference paths, and export/print actions.
- Batch lookup is the highest-value daily workflow: users should be able to
  paste a chemical list and understand valid, duplicate, invalid, unresolved,
  printable, continuation, and exportable items without learning the internal
  data model.
- Preview should show the actual output role: Complete A4/Letter label,
  QR small label, Identification small label, same-output continuation, or
  blocked output with a concrete recovery path.
- Print output must preserve available GHS pictograms on hazard labels. QR,
  brand surfaces, or supplemental labels must not replace required visual
  hazard communication.
- Label printing should converge on the simplified three-output model in
  `SIMPLIFIED_LABEL_OUTPUT_MODEL.md` instead of exposing internal template,
  purpose, density, H-code, and stock-planning concepts to ordinary users.
- The app must remain honest about its authority boundary: it is a reference
  tool, and users should verify against SDS, supplier labels, and local rules.

## 2. Current Baseline

Runtime/code version is `1.10.0`. Do not version-bump without an explicit
request.

Production:

- Frontend: https://ghs.yuchelab.com (Cloudflare Pages)
- Backend: https://ghs-api.yuchelab.com (Railway)
- Provider-native aliases:
  `https://ghs-label-quick-search-shadow.pages.dev` and
  `https://ghs-backend-production.up.railway.app`.
- The dedicated legacy Zeabur project, its two services, repository token, and
  deployment-only configuration were retired on 2026-09-08.
- GitHub repository visibility is intentionally public so the website's
  GitHub Issues feedback links remain usable for outside users.
- Public repository safety pass on 2026-06-20 replaced the tracked inventory
  fixture with synthetic inventory-shaped QA data and removed historical
  inventory-derived batch PDF artifacts from the current tree. The old
  inventory-derived files still exist in git history at commit `a080588`; do
  not rewrite history unless the owner explicitly opens a coordinated
  history-purge slice.
- Root-level and frontend `.node-version` files plus the exact-major
  `frontend/package.json` engine keep local, CI, and Cloudflare builds on Node
  22. `Dockerfile.ghs-backend` is the Railway backend image definition.

Current baseline capabilities:

- Vite/npm frontend build and FastAPI backend have hosting-neutral Cloudflare
  Pages/Railway production gates. No live Zeabur diagnostic remains.
- The 95% Lab-Ready Pilot target has shipped. `LAB_READY_PILOT_95_PLAN.md` is
  the evidence packet for that milestone. The shipped post-95 target selection
  lives in `POST_95_REPRIORITIZATION.md`, and the shipped post-95 target owner
  doc is `PILOT_OPERATIONS_READY_PLAN.md`. The latest batch-first
  productization target is also shipped/monitoring in
  `BATCH_FIRST_LAB_PILOT_V1_PLAN.md`; new work should be selected from fresh
  monitoring evidence instead of continuing that implementation by inertia.
- Product priority is now explicit: batch lookup -> batch print, batch export,
  data correction/governance, single lookup polish, then brand/support polish.
- Print workflow now exposes the simplified three-output model on the first
  screen: Complete A4/Letter label, QR small label, and Identification small
  label. Legacy stock/template complexity remains internal or advanced only.
- A4 and Letter are complete primary outputs with full H/P text and QR back to
  this product's lookup page. QR small labels use 62 x 40 mm; identification
  small labels use 70 x 24 mm.
- Batch search can now plan, preview, and print a fixed-stock batch with
  per-item fit categories, representative previews, acknowledged
  reduced/continuation scope, and deployed production QA evidence. Keep future
  changes aligned with `BATCH_LABEL_PRINT_REFACTOR_PLAN.md`.
- The 2026-06-18 experiment-notebook UI polish checkpoint has shipped on
  production at `3a95100eca298cd80158f01bab2b12358ceb2d98`, with the main
  screen, simplified print modal, prepared print, and batch print covered by
  green production product QA plus the visual evidence package in
  `qa/evidence/production-visual-acceptance-2026-06-18/`.
- The 2026-06-21 safety/QA hardening checkpoint has shipped on production at
  `5d9c0c384fd2b174430f1794e8ff093caba5008e`, with backend public-data
  boundaries, P-code wording coverage, frontend search/print state guards,
  backend git-SHA health reporting, Zeabur deployment freshness, and
  production summary gating covered by green local and production QA.
- The 2026-06-21 post-deploy print lookup and production QA hardening
  checkpoint has shipped on production at
  `0455d721ce883be6332cc0fee41d6b8379712040`. PR #38 hardened GHS parsing,
  favorite print rehydration, stale print lookup cancellation, QR target
  allowlisting, and expected-SHA production QA. Production deployment,
  health, search UI, batch print, prepared print, and product QA passed
  against the expected SHA. The follow-up manual-directed spot check found the
  next concrete P1 issue: alternate classifications still contained
  Traditional Chinese placeholder hazard wording for H360 variants (`H360FD`
  and `H360Fd`). Implementation commit
  `9f868deda22626e6def370d93baf151c66cdba55` adds reviewed H360-family wording
  and commit `d0659b9e79496a37fdca07a4a5c9d9150e64647c` makes that patrol
  dependency-light for GitHub/production QA. Production is verified at
  `d0659b9e79496a37fdca07a4a5c9d9150e64647c`: Zeabur freshness,
  production health, H-code wording coverage, P-code wording coverage, and
  GitHub Production Print QA all passed. Evidence lives in
  `qa/evidence/2026-06-21-h-code-wording-closure/`. Use
  `POST_DEPLOY_QA_CHECKPOINT_2026_06_21.md` before reopening another wording
  or print-quality slice.
- The 2026-06-22 PR #39 pictogram print/export hardening checkpoint has
  shipped on production at `2f81602cb3082b247a0527cf53e0cb0ed623c84a`.
  PR #39 tightened the safety boundary for text-only GHS data, made export
  `Printable` require renderable GHS pictograms, locked QR and identification
  small labels to complete identity plus pictograms, and fixed the mixed
  `pictograms: []` / `ghs_pictograms` fallback edge case. GitHub main CI,
  Zeabur deployment freshness, production health, production product QA,
  prepared print QA, and batch print QA all passed against the expected SHA.
  Evidence lives in
  `qa/evidence/2026-06-22-pr39-pictogram-print-export-hardening/`.
- Batch review, export preview, and admin triage now share the same
  data-quality terminology for missing trusted Chinese names, upstream retry
  states, no-GHS data, and source conflicts. Admin triage consumes the shared
  data-quality label helper directly, so users and maintainers do not see
  different names for the same action bucket. The pilot/admin triage payload
  also exposes a data-quality workflow so maintainers can start from the
  closest-to-approval stage: manual review, candidate evidence, missing
  Chinese-name reports, inventory handoff, unresolved searches, then general
  correction intake.
- LINER/persona workflow research has been converted into five executable
  persona gates: batch print, export handoff, teaching prepared-solution setup,
  admin triage, and single-lookup trust. Reopen a persona workflow only from
  fresh evidence, not from survey output alone.
- Batch export handoff now preserves both the number of review signals and the
  first recommended action in backend CSV/XLSX, frontend export preview, and
  local CSV fallback. Production search UI QA now asserts those columns and the
  preview explanation, so the handoff cannot silently drift back to
  reason-only exports.
- The simplified print UX baseline follows `SIMPLIFIED_LABEL_OUTPUT_MODEL.md`:
  one batch output type at a time, no first-level purpose/card sprawl, and
  small-label continuation on the same output instead of recommending mixed A4
  recovery.
- `PRINT_LABEL_CONTRACT.md` defines the print safety contract.
- `BATCH_LABEL_PRINT_REFACTOR_PLAN.md` defines the current batch-print product
  contract: purpose-first, one physical stock per batch, per-item fit report,
  representative preview, explicit reduced/continuation print scope,
  excluded-list handling, and deployed batch QA.
- `NEXT_REMAINING_PRODUCT_WORK.md` holds the detailed execution backlog for the
  current product work blocks.
- `AUTONOMOUS_WORKFLOW.md` defines when to continue, verify, push, deploy, and
  stop for user input.
- `PRODUCT_SCOPE_GATE.md` defines how to align broad or ambiguous work before
  implementation without relying on hidden memory or repeated chat context.

Current validation gates:

- Docs-only: `git diff --check`
- Docs drift: `npm run test:docs` from `frontend/`
- Frontend: `npm test -- --runInBand`, `npm run test:i18n`, `npm run build`
- GitHub resource patrol: `npm run qa:github-resource` from `frontend/`
  reports repository disk usage, Actions artifacts, Actions caches, and
  visibility. Public visibility is the default expected state; override
  `GITHUB_RESOURCE_EXPECTED_VISIBILITY` only if the product decision changes.
  The 2026-06-21 cleanup removed expired GitHub Actions artifacts; the clean
  baseline is PUBLIC visibility, 12.07 MiB repository disk usage,
  97.44 MiB active artifacts, 0.00 MiB expired artifacts, and 367.79 MiB
  Actions caches.
- P-code wording coverage patrol: `npm run qa:p-code-coverage` from
  `frontend/` queries the bounded backend smoke set and fails when observed
  precautionary statement codes are missing English or Traditional Chinese
  wording, or when the API payload has already degraded to code-only text.
- H-code wording coverage patrol: `npm run qa:h-code-coverage` from
  `frontend/` queries the same bounded backend smoke set and fails when
  observed primary or alternate hazard statement codes are missing reviewed
  Traditional Chinese wording, or when the API payload has already degraded to
  the missing-wording placeholder.
- Print contract: `npm run test:print-contract`
- Print PDF QA: `npm run qa:print-pdf`
- Production availability and freshness: `npm run qa:production-health`
  (frontend HTML, current Vite asset, `/build-info.json`, backend
  `/api/health`, bounded retries, and provider-neutral request IDs). When
  `PRODUCTION_HEALTH_EXPECTED_GIT_SHA`, `PRINT_QA_EXPECTED_GIT_SHA`, or
  `GITHUB_SHA` is present, this gate fails if the deployed build metadata does
  not match the expected commit.
- Production deploy evidence is provider-neutral: the health gate requires
  the canonical frontend build metadata and backend health response to expose
  the exact expected Git SHA and verifies the configured backend origin.
  Use the summary's deployment-freshness block before deciding whether a QA
  result needs product-code work or infrastructure inspection.
  If `/build-info.json` is unreadable but no expected SHA was supplied,
  `qa:production-health` stays an availability check but records a warning;
  do not use that weaker pass as proof that production is on the latest commit.
  If GitHub Actions fails during `actions/checkout` with a 403/account access
  message, treat CI as externally blocked and rerun only after repository or
  account access is restored.
- Production search UI: `npm run qa:production-search-ui` (desktop
  search/detail, source/trust surfaces, no-GHS data-state boundary,
  export-preview trust/review columns, row-level multiple-GHS confirmation
  action, detail-to-prepared modal keyboard/focus checks, batch messy-paste
  normalization including spreadsheet numeric CAS and leading-zero workbook
  artifacts, `?cas=` QR-return hydration, plus 390px narrow read-first result
  and detail-comparison checks; bounded first-search retry for transient
  deployed load/search delays)
- Production print handoff: `npm run qa:production-smoke`,
  `npm run qa:production-primary`, `npm run qa:production-compact`,
  `npm run qa:production-multi-chemical`, `npm run qa:production-print`
- Production fixed-stock batch print: `npm run qa:production-batch-print`
  (fixed-stock scope, print handoff, and multiple-GHS pre-handoff warning)
- Prepared production workflow: `npm run qa:production-prepared`
- Whole product closure: `npm run qa:production-product`
- Backend: `python -m py_compile server.py api_models.py api_validation.py export_helpers.py`
  and `python -m pytest -q`

Current completion snapshot:

- **Stable automated baseline**: CI, production availability QA, production
  product QA, production search UI QA, production print handoff, prepared
  production QA, print contract/PDF QA, reference-link safety checks, and
  modal keyboard containment are all represented by repeatable gates.
- **Production UI checkpoint 2026-06-18**: the notebook-style main screen and
  simplified print workflow polish are shipped and production-verified at
  `3a95100eca298cd80158f01bab2b12358ceb2d98`. Use
  `PRODUCTION_UI_CHECKPOINT_2026_06_18.md` and
  `qa/evidence/production-visual-acceptance-2026-06-18/` as the handoff record
  before considering more visual work.
- **Evidence-driven monitoring checkpoint 2026-05-30**: this historical
  checkpoint recorded a clean product-code baseline on `main` at `bc56672`,
  green GitHub CI, Zeabur production serving
  `bc56672332a970e2f09ca5d9c66f2913be3a1d7f`, and expected-SHA
  `npm run qa:production-health` passing at that time. Do not treat that SHA
  as the current deployment; use the canonical Cloudflare Pages/Railway
  expected-SHA production gates to prove current freshness. The current
  operating mode remains monitoring/maintenance: open a new product slice only
  from concrete user, production, admin, export, or code-review evidence.
- **Post-95 re-rank checkpoint 2026-05-24**:
  `POST_95_REPRIORITIZATION.md` reviewed the last 20 commits and moved the
  next default target from broad lab-ready closure to a small pilot observation
  and operator loop. The main reason is that the controlled 95% gates are now
  green; the next product risk is whether real pilot usage creates actionable
  correction, data-quality, export, UX, or production-reliability work without
  manual chat-driven triage.
- **Pilot Operations Ready checkpoint 2026-05-24**:
  `PILOT_OPERATIONS_READY_PLAN.md` owned the post-95 product target, and
  `PILOT_RUNBOOK.md` defines the daily/weekly maintainer checklist for small
  real pilots. This target is shipped as the post-95 baseline. The next product
  slice should be selected from pilot evidence, admin/export usability gaps, or
  blockers, not from the old P0-P4 list by inertia.
- **Pilot Evidence And Maintainability checkpoint 2026-05-25**:
  `PILOT_EVIDENCE_AND_MAINTAINABILITY_PASS.md` shipped. It recorded
  representative production/pilot evidence, data-quality next-step selection,
  batch export usability, low-risk maintainability boundaries, and
  historical-doc cleanup.
- **Batch-First Lab Pilot v1 checkpoint 2026-05-26**:
  `BATCH_FIRST_LAB_PILOT_V1_PLAN.md` is now the shipped/monitoring owner doc.
  It converted the shipped evidence into a closeable productization target:
  batch-first review clarity, three-output batch label confidence, practical
  export handoff, correction/admin triage, and bounded maintainability.
  The closure audit moved this target from `Open` to `Shipped / Monitoring`;
  future work should come from new monitoring evidence, not from continuing
  Batch-First implementation by inertia.
- **Real inventory audit evidence checkpoint 2026-06-01**:
  the maintainer-only workbook audit was rerun on a large user-provided lab
  roster and converted into a non-authoritative QA evidence fixture. The audit
  found 3,000 valid CAS rows, 1,635 unique valid CAS numbers, 246 invalid CAS
  cells, 121 CAS cleanup signals, 52 seed-dictionary gaps, and 4 workbook
  Chinese-name candidates. Treat this as parser/data-governance evidence only:
  it proves batch cleanup and triage pressure, not approved public dictionary
  data.
- **Batch-first clarity slice checkpoint 2026-05-25**:
  batch review clarity, batch export scope, and admin triage next-action
  visibility shipped in `20b5745`. `BATCH_FIRST_LAB_PILOT_V1_PLAN.md` records
  measurable success indicators and verification gates for that slice. Local
  tests/build/docs checks and deployed production health, bundle, search UI,
  lab-ready batch, and product QA gates passed after `20b5745`.
- **Maintainability extraction checkpoint 2026-05-25**:
  bounded low-risk slices are shipped. Admin triage, candidate evidence,
  curation status helpers, print-modal helper/config, print advanced controls,
  print output/readiness summaries, print continuation pagination, H/P
  statement prioritization, print stylesheet generation, print overflow
  inspection, print lifecycle/QA handoff helpers, required image preflight,
  label output selection, stock-size summary/picker rendering,
  output-plan detail rendering, label preview panel rendering,
  selected-label controls, preview diagnostics, batch fit/report UI,
  correction request review sections, backend export trust/summary code,
  backend API schemas, backend bounded payload validation, and backend
  pilot/admin routes now have separate modules while preserving existing
  API/test contracts. Historical line counts from this checkpoint are not the
  current source of truth; run a fresh line-count scan before opening any
  large-file refactor. Treat this checkpoint as a map of responsibility
  boundaries: print orchestration/styles/preview, label-print modal sections,
  batch fit/report UI, correction/admin review sections, backend export trust,
  backend API validation, and pilot/admin persistence.
  Remaining large-file work should be selected only when it directly supports
  the next batch, data-governance, print, or admin workflow change.
- **Documentation audit checkpoint 2026-05-25**:
  active docs were refreshed after the latest extraction slices. The simplified
  label model now treats `?cas=` QR return hydration as implemented baseline,
  the remaining maintainability candidates no longer list already-split
  pagination/stylesheet/print-lifecycle/output-plan/stock-size
  selector/selected-label-controls/preview-panel/preview-diagnostics work as
  unfinished, and future compact renderer checks are scoped to the three public
  outputs before reopening older internal stock families.
- **Repository hygiene and bundle checkpoint 2026-05-25**:
  the dirty worktree has been classified into reviewable scopes:
  maintainability extraction, backend/API boundary extraction, frontend
  print/admin component extraction, tests, and docs. The frontend app shell now
  lazy-loads non-first-screen surfaces such as result tables, sidebars, detail
  and comparison modals, export preview, prepared-solution modal, print modal,
  and admin dashboard. Export download logic is also isolated behind a dynamic
  import while CSV escaping and export preview rows stay in light shared utils.
  `npm run build` now emits no 500 kB chunk warning and the heavy
  print/admin/detail/export surfaces are separated from the first-screen app
  shell. Use the current `build/bundle-budget-report.json` output as the
  source of truth for exact chunk sizes; do not copy historical chunk numbers
  forward as acceptance criteria. Keep future code-splitting work
  evidence-based rather than splitting stable first-screen code by default.
- **Bundle-budget gate checkpoint 2026-05-27**:
  `npm run qa:bundle-budget` now records `build/bundle-budget-report.json`
  after `npm run build` and fails only on meaningful chunk-boundary regressions:
  the initial app chunk, lazy print modal, lazy print engine, and lazy pilot
  dashboard must stay within explicit raw/gzip budgets and remain separate
  chunks. Use this as the code-splitting guardrail instead of reopening
  maintainability work solely because the bundle "feels large". GitHub CI runs
  this gate after the frontend production build so the boundary is enforced on
  push and PRs, not just as a local suggestion.
- **State-check checkpoint 2026-05-28**:
  the repository is in monitoring/maintenance mode unless fresh evidence opens
  a product slice. `main` was clean and recent GitHub CI runs were green.
  Expected-SHA `npm run qa:production-health` passed against
  `dd732eb5215d9ea8399b4ddbf119cd373a7f7b02`, proving Zeabur served the
  current frontend build metadata and the backend health endpoint was healthy.
  `npm run qa:production-batch-print` passed against the deployed default
  51-CAS batch fixture, exercising fixed-stock batch modal handoff, export
  preview trust/review fields, multiple-GHS warning copy, and print handoff
  metadata. `npm run build` and `npm run qa:bundle-budget` passed; use the
  generated bundle-budget report for exact raw/gzip chunk values. Treat this
  as evidence that the current product baseline is deployable and split enough
  for now, not as permission to keep adding polish by inertia.
- **Full-product QA checkpoint 2026-05-28**:
  after the state check, `qa:zeabur-deployment` reported
  `statusCategory: fresh-running` for commit
  `22ff46837b91be7a81499ccfe3c5b96c6d111333`, and expected-SHA
  `qa:production-health` passed against the same commit. Then
  `npm run qa:production-product` passed. The generated product report listed
  all eight product blocks as green: deployment freshness, production
  availability, print renderer/stock fit, result-table pictograms,
  trust/source/SDS boundaries, prepared-solution reprint, fixed-stock batch
  printing, and whole-product UX/brand utility. The summary reported eight
  present reports, zero failed reports, zero incomplete product blocks, zero
  actionable failures, and no failure-triage buckets. This is the strongest
  current evidence that the deployed product baseline is healthy; future work
  should still start from new monitoring evidence rather than continuing by
  inertia.
- **Deployment follow-up 2026-05-28**:
  the docs/evidence checkpoint commit
  `c1ddf4e12a394dbd043dff50bfa13feaf9a61e4f` was also deployed by Zeabur.
  `qa:zeabur-deployment` reported `statusCategory: fresh-running`, and
  expected-SHA `qa:production-health` proved `/build-info.json` plus backend
  health were aligned with that commit. No product-code slice was opened from
  this follow-up because it only verified that the latest canonical status
  checkpoint is live.
- **Admin triage UX checkpoint 2026-05-28**:
  the pilot/admin triage panel now separates unique queue items from
  overlapping data-quality review signals, with an inline note explaining why
  one correction request can increase several signal buckets. This keeps the
  maintainer workflow focused on the primary action without hiding missing
  Chinese names, no-GHS reports, source conflicts, unresolved searches, or
  telemetry work.
- **Canonical-doc baseline**: this file, `NEXT_PRODUCT_WORK.md`,
  `NEXT_REMAINING_PRODUCT_WORK.md`, and `AUTONOMOUS_WORKFLOW.md` now agree on
  the evidence-triggered continuation rules and done criteria.
- **Scope-gate baseline**: `PRODUCT_SCOPE_GATE.md` is the decision process for
  large ambiguous product slices. It is not a global Codex memory or installed
  skill; it keeps the "grill me" pattern inside the repo where decisions are
  reviewable.
- **Intentionally deferred**: real-printer validation remains deferred until
  physical paper/stock/printer access is available. Automated Browser/PDF
  checks are strong preconditions, not proof of real printer behavior.
- **Monitoring-only recurring risks**: fixed-stock batch regression coverage,
  source-conflict governance, upstream outage states, QR real-world
  reliability, compact multilingual labels, long chemical names, case/custom
  identity fields, admin/telemetry limits, and low-noise UX should continue to
  receive new regression cases when evidence appears. Track these
  non-physical-print follow-ups in `FUTURE_PRODUCT_TODO_AFTER_PRINT_DEFERRAL.md`;
  use `BATCH_LABEL_PRINT_REFACTOR_PLAN.md` for the batch-print contract.
- **Implemented product simplification baseline**: `SIMPLIFIED_LABEL_OUTPUT_MODEL.md`
  now defines the public print workflow model. It intentionally cuts the public
  label flow down to complete labels, QR small labels, and identification
  small labels.
- **Data-trust export baseline**: effective custom classification selections
  now carry source/report-count evidence through result/detail surfaces,
  print/export preparation, export preview, frontend CSV fallback, and backend
  CSV/XLSX exports. Export rows include data state, primary source, report
  count, cache state, reference-link count, and classification-selection
  context.
- **Batch-output confidence checkpoint 2026-05-24**: batch result review
  reasons now separate `multiple-classifications` from true `source-conflict`
  states. Review reason chips can filter the table directly, and
  multiple-GHS row chips open the existing classification choices instead of
  pretending this is a data-correction-only issue. Export preview, frontend CSV
  fallback, and backend CSV/XLSX exports now preserve printable status, review
  required, review reasons, source-conflict state, missing trusted Chinese name,
  and multiple-GHS confirmation status so downstream cleanup does not lose the
  trust context. The label-print modal now also surfaces a pre-handoff warning
  when selected items still have unconfirmed multiple-GHS versions, while
  preserving the non-blocking "use the system-suggested primary unless changed"
  workflow.
- **Batch-output contract checkpoint 2026-05-25**: the batch label modal now
  shows a fixed-stock output contract before handoff: selected item count,
  physical label count, physical page count, and selected stock/purpose. The
  print action repeats the same physical counts, and the deployed
  `qa:production-batch-print` gate now fails if those counts are missing or
  internally inconsistent.
- **Batch-export v1 checkpoint 2026-05-25**: backend CSV/XLSX exports now share
  one readable row contract for trust/review columns. XLSX exports include
  `GHS Results`, `Ready Rows`, `Needs Review`, `Unresolved`, and
  `Pilot Summary` sheets, while the frontend export preview explains that XLSX
  downloads are already separated for lab-manager triage. Export preview now
  also shows selected-scope ready, needs-review, and unresolved counts before
  download, so users can tell whether they are exporting a working handoff or a
  cleanup queue before opening the file. The export row contract now also
  carries `Review Signal Count` and `Primary Review Action`, and the XLSX
  `Pilot Summary` distinguishes unique needs-review rows from total review
  signals and rows with overlapping signals.
- **Batch handoff/export closure checkpoint 2026-05-25**: `5195b3a` shipped
  the fixed-stock batch handoff/export closure scope and `5d51401` fixed the
  production batch QA ordering so the handoff contract is asserted after the
  required lab/supplier profile is present. CI passed, Zeabur production
  refreshed, and production health, batch-print, and product QA gates passed.
- **Batch-First closure audit checkpoint 2026-05-26**: the final owner-doc
  audit closed the target as `Shipped / Monitoring`. The audit patched two
  evidence gaps: XLSX `Pilot Summary` now receives original batch total and
  visible-row context from the frontend export payload, and admin triage now
  exposes open corrections plus stale telemetry cleanup as first-level cards.
  The next Batch-First work should be a new evidence-driven monitoring slice,
  not another implementation pass unless user, QA, CI, or pilot evidence
  reopens a specific workflow.
- **Admin triage primary-action checkpoint 2026-05-27**: the pilot triage
  panel now turns the first recommended focus into an explicit primary admin
  action above the counter grid. Detailed correction, unresolved-search,
  candidate, manual-entry, and telemetry counters remain available, but the
  operator first sees the next data-quality action instead of deriving it from
  multiple cards. The primary action and each recommended focus row now carry
  stable target queues, human-readable target labels, and can jump directly to
  the related admin section, so this surface is an action launcher rather than
  another summary-only card.
- **Candidate discovery dry-run summary checkpoint 2026-05-27**: maintainer
  dry-run discovery reports now summarize candidate-found rows, no-candidate
  rows, skipped rows, and evidence-type counts before the item payloads. This
  improves admin/data-governance triage without changing the review-only
  boundary for generated or external suggestions.
- **Inventory-derived batch hardening checkpoint 2026-05-26**: a real roster
  sample reopened a narrow monitoring slice without changing the product's
  100-item batch model. The app now rehyphenates pure numeric CAS values copied
  from spreadsheets, accepts Chinese `CAS編號` inventory columns, trims harmless
  terminal punctuation from CAS cells, reports cleanup in UI/telemetry, keeps a
  small representative inventory data-quality fixture for review buckets, and
  classifies production print handoff source outages separately from true
  print/layout regressions. Spreadsheet formula/date errors such as `#VALUE!`
  and date-coerced cells remain invalid instead of being guessed. Batch review
  summaries now also show a compact action queue so every active review bucket
  exposes its next step through a single batch-level filter surface. The batch
  result ready-output count and export preview ready scope both match the
  backend XLSX `Ready Rows` sheet, so review and unresolved rows cannot be
  mixed into a "ready" output. Upstream outage rows are routed to needs-review
  retry work instead of unresolved identity cleanup.
  Multiple-GHS rows now get a dedicated batch-level confirmation callout when
  present, because the selected classification controls the downstream label
  and export handoff. Admin triage recommended-focus
  messages and next actions now resolve through frontend locale keys keyed by
  the stable backend focus id, so the dashboard can stay bilingual while
  backend message strings remain API fallbacks rather than final UI copy.
- **Inventory workbook audit checkpoint 2026-05-28**: the user-provided
  multi-sheet lab workbook is now represented by a maintainer-only dry-run
  audit path instead of a one-off manual inspection. Run
  `python backend/scripts/audit_inventory_workbook.py <xlsx>` to extract CAS
  columns, validate and re-hyphenate spreadsheet CAS values, canonicalize
  first-segment leading-zero CAS artifacts, report duplicates/invalid rows,
  compare CAS coverage against the seed dictionary, and emit review-only
  Chinese-name candidate evidence. The command now also emits an `actionQueue`
  that separates blocking workbook cleanup, review-only Chinese-name
  candidates, seed-dictionary gaps, missing-name evidence collection,
  parser/production-QA coverage, and duplicate-row cleanup. It does not change
  public lookup, labels, exports, or manual dictionary data. The first run on
  the supplied workbook found 3,246 CAS cells, 3,000 valid CAS rows, 1,635
  unique valid CAS numbers, 246 invalid CAS cells, 99 re-hyphenated CAS cells,
  22 leading-zero CAS artifacts, 121 total CAS cleanup signals, 52 rows outside
  the seed dictionary, and 4 workbook Chinese-name candidate rows after
  canonicalization. The CLI can now write a maintainer handoff packet with
  `--handoff-dir <output-dir>`: `audit.json`, `action-queue.csv`, per-category
  CSVs, and `README.md` so invalid CAS cleanup, candidate review,
  seed-dictionary triage, missing-name evidence, parser QA fixtures, and
  duplicate cleanup can be handled without manually interpreting raw JSON.
- **Detail comparison evidence checkpoint**: same-chemical Detail comparisons
  now show compact selection evidence for each available public
  classification: current selection, report count, source family, and
  pictogram/H/P coverage. This keeps alternate reports inspectable without
  making source conflicts look legally resolved.
- **A4/Letter complete-primary print fix checkpoint 2026-05-18**: deployed
  production now uses resolved full-page typography metrics for H/P text and
  tighter continuation thresholds for dense complete-label content.
  `test:print-contract`, `qa:print-pdf`, `qa:production-batch-print`, and
  `qa:production-primary` pass, including A4, Letter, formaldehyde
  continuation, and 50+ item batch handoff artifacts.
- **Batch input governance checkpoint**: pasted batch CAS input is normalized,
  deduplicated, checksum-checked, and summarized before request. The parser
  accepts common spreadsheet separators plus same-line space-separated CAS
  values with `CAS No.` / `CAS:` prefixes, while preserving spaces that belong
  inside a single CAS token. Real roster evidence added a stricter
  tabular-paste rule: if a spreadsheet paste has a `CAS`, `CAS No.`, `Cas`, or
  `CAS編號` header, only that column is parsed; if a multi-column paste has no
  CAS header, unrelated numeric cells such as dates, item numbers, and supplier
  IDs are not rehyphenated into CAS values unless they are explicitly
  CAS-prefixed or already hyphenated. Search history and frontend observability
  now follow the same normalized handoff, with bounded telemetry metadata
  instead of raw invalid paste payloads. `qa:production-search-ui` now exercises
  the deployed messy-paste path and fails if the ready summary, duplicate/invalid
  diagnostics, or enabled search handoff regress.
- **QR return-path checkpoint**: `qa:production-search-ui` now opens the
  deployed app with `?cas=<CAS>` and fails if the app does not hydrate the
  single-search input, stay on the single-search path, and render the matching
  result row. This keeps QR labels tied to an actual lookup workflow rather
  than only proving that a QR image can be generated.
- **Dictionary miss telemetry checkpoint**: unresolved-search miss reporting is
  double opt-in (`VITE_ENABLE_DICTIONARY_MISS_CAPTURE=true` in the frontend and
  `CAPTURE_DICTIONARY_MISSES=true` in the backend). Public builds remain
  no-capture by default, and optional pilot payloads are trimmed and
  allow-listed before posting.
- **Miss-query review checkpoint 2026-05-21**: pilot miss-query rows now have
  an admin review closure path. The dashboard can mark a miss as resolved with
  a CAS, needs-evidence, or ignored; duplicate capture preserves non-open
  review status instead of turning a handled item back into an open task. Admin
  reports also expose status-count totals so maintainers can tell whether the
  queue is being reduced or merely accumulating, while the top-miss review list
  stays focused on open and needs-evidence rows. Retention enforcement is now
  actionable: reports show purgeable stale rows, admin/CLI cleanup keeps raw
  miss telemetry inside the review window, and dictionary snapshot exports
  redact miss-query context unless a maintainer explicitly requests it. Admin
  summary/report payloads also redact miss-query context because dashboard
  triage only needs query, status, count, endpoint, and timing.
- **Chinese-name trust checkpoint 2026-05-20**: frontend display and print
  surfaces now use a shared trusted-Chinese-name resolver. English-only
  placeholders in `name_zh`/`name_zh_tw` are not shown as Chinese, and small
  labels omit the Chinese line rather than duplicating English. Export preview,
  backend export payloads, frontend CSV fallback, and backend CSV/XLSX export
  endpoints use the same CJK-only boundary for the `Chinese Name` column.
  Admin manual dictionary writes now also reject English-only `name_zh`, while
  still allowing the field to stay empty until a sourced Chinese name is known.
  The Detail modal now exposes a contextual data-correction link for missing
  trusted Chinese names, and the admin manual-entry UI blocks English-only
  Chinese-name submissions before the backend request.
- **Data-quality correction checkpoint 2026-05-21**: result rows and Detail
  now share an explicit data-quality issue model for upstream failures,
  confirmed no-GHS data gaps, text-only GHS records without pictograms,
  source-conflict review, and missing trusted Chinese names. User-facing
  correction links prefill CAS/name context and issue type, while upstream
  transient failures remain retry states rather than correction requests.
  Export preview and backend CSV/XLSX review-reason columns now reuse the same
  shared data-quality labels, keeping batch review, admin correction queues,
  structured correction/support issue titles, and downloaded handoff wording
  aligned.
  Results workflow summaries, row primary review actions, and frontend export
  preview review reasons now also share the same data-quality review-priority
  order.
  `qa:production-search-ui` now verifies the row and Detail correction links
  for missing Chinese names, no-GHS gaps, and source-conflict review.
- **Unresolved lookup intake checkpoint 2026-05-22**: not-found search rows
  now use the same data-quality issue model instead of ending at a dead error
  message. They expose an `unresolved-search` correction link with CAS/query
  context, current output, expected output, and dictionary-curation local
  context, while upstream transient failures remain retry-only states.
  `qa:production-search-ui` includes a mocked deployed not-found lookup so the
  correction path cannot disappear from production unnoticed.
- **Structured support intake checkpoint 2026-05-22**: contextual
  data-correction links now prefill repository issue-form fields for CAS,
  chemical name, issue type, current output, expected output, evidence type,
  and local context. Product-trust workflow links can prefill workflow area,
  user goal, current problem, desired behavior, and examples while the generic
  footer links remain low-pressure. This keeps safety-data corrections and
  workflow requests auditable without adding another in-app form.
  `qa:production-search-ui` now checks the structured workflow and
  missing-Chinese-name correction fields on the deployed frontend. The same
  production gate also checks structured no-GHS and source-conflict correction
  fields in both result-row and Detail paths, so all public data-quality
  correction links keep actionable issue-form context.
- **Issue-form schema checkpoint 2026-05-22**: structured correction and
  workflow links now normalize dropdown-backed query fields to values that
  exist in the GitHub issue templates. Internal issue keys such as
  `missing-chinese-name`, `source-conflict`, `no-ghs-data`, and
  `unresolved-search` remain in the generated issue body as `Issue key`, while
  `issue_type` and `workflow_area` use human template options so the actual
  GitHub form can prefill reliably. Data-correction evidence prompts are also
  split from the dropdown value: broad guidance such as SDS/supplier
  label/regulatory source stays in the body as `Evidence prompt`, while
  `evidence_type` uses a valid single option such as `Other`. A focused unit
  test now reads the repository issue templates and fails if generated
  support-link dropdown values or prefill field ids drift from those option and
  field-id lists. The deployed production search UI gate also reads the
  repository issue templates at run time, so production QA no longer depends on
  a stale hard-coded copy of the GitHub form dropdown options or prefill field
  ids.
- **Requirements decision checkpoint 2026-05-22**:
  `PRODUCT_REQUIREMENTS_DECISIONS.md` records the user-confirmed product
  direction: prioritize batch lookup/print/export, keep three public label
  outputs, use same-output continuation, treat generated/external Chinese names
  as candidates until admin review, and move future data-correction intake
  toward an in-app/backend-admin flow with GitHub issues as fallback.
- **Correction intake checkpoint 2026-05-22**: backend correction-request
  storage/API, admin dashboard review, the public in-app correction dialog, and
  admin-only candidate evidence bundles are now in place. Contextual
  result-row, Detail, and product-trust correction links open the in-app queue
  submission first while preserving GitHub issue URLs as fallback. Public
  submissions are bounded and rate-limited, admin review can list and status
  requests, candidate bundles remain `approved_for_public_use: false`, and
  stored candidate bundles can now seed pending manual-dictionary review
  entries. Public lookup, labels, and exports still change only after a
  maintainer approves the resulting curated record. When a candidate bundle is
  used to create a pending manual dictionary entry, the originating correction
  request is also written back with conversion metadata so the queue remains
  traceable without implying that public data changed. Admin summary metrics
  expose how many correction candidates have entered manual review, and the
  admin overview now lists those converted requests with their review-only
  candidate evidence so maintainers do not have to dig through the full queue.
  Converted candidates are separated from the ordinary open correction list to
  keep the admin overview focused on the next action. Candidate evidence
  payloads are now also sanitized at the backend boundary: unknown keys are
  dropped, unsafe evidence URL schemes and oversized fields are rejected, CAS is
  normalized, and stored payloads are forced to review-only flags so future
  external or LLM candidate discovery cannot bypass admin approval. Public
  submissions cannot set manual-review conversion metadata; only admin
  status-update flows can mark candidate evidence as converted into manual
  review. `CANDIDATE_DISCOVERY_DRY_RUN_PLAN.md` now defines the next safe
  implementation contract for future external/LLM/scientific-skill candidate
  discovery: dry-run first, evidence bundle only, no public-data side effects.
  Inventory handoff correction rows now also show a row-level next action and
  block approval until the review-only candidate evidence has been converted
  into a manual dictionary review entry and that manual entry is approved.
  Missing-Chinese-name candidates must contain real CJK Chinese text before the
  admin UI can create that manual-review entry; English placeholders or
  workbook-only text cannot silently become public curation work. The backend
  store enforces the same inventory-handoff approval boundary so scripts or
  direct admin API calls cannot bypass the dashboard guard.
  The first maintainer CLI implementation now exists in
  `backend/scripts/discover_candidates.py`: it reads approved manual entries
  and the local seed dictionary by default, can resolve exact local names to
  CAS for unresolved-search rows, can optionally query Wikidata by CAS when
  explicitly requested, and emits suggested admin candidate payloads without
  writing approved data or changing public lookup, labels, exports, or QR
  targets.
- The public correction dialog now gives issue-specific guidance before
  submission, so missing Chinese names, unresolved lookups, no-GHS states,
  pictogram gaps, source conflicts, and reference-link fixes ask for the right
  correction and evidence without becoming a general support form.
- **Manual dictionary review checkpoint 2026-05-21**: manual dictionary rows
  now carry review status, public surfaces consume approved rows only, and the
  admin dashboard can approve, mark needs-evidence, or reject pending manual
  entries directly from the review queue. Recent manual entries and aliases now
  use newest-first ordering with visible status badges, matching the reference
  link curation list and reducing the chance that stale approved rows look like
  current review work. Alias review also exposes
  approved/pending/needs-evidence/rejected counts in the admin summary, and
  pending or recent aliases can be approved, marked needs-evidence, or rejected
  directly while automated synonym capture remains unable to overwrite an
  already final manual alias decision. Recent manual entries can also be
  approved, marked needs-evidence, or rejected directly from the curation list
  without retyping the CAS/name payload.
- **Reference-link curation checkpoint 2026-05-21**: admin reference links now
  carry active/inactive status through backend validation, dashboard fetches,
  overview counts, and dictionary snapshots. Public lookup, Detail, QR target
  selection, labels, and exports keep active-only defaults so retired SDS or
  obsolete reference links remain auditable without becoming user-facing.
  Maintainers can also activate or deactivate recent reference links directly
  from a newest-first admin list.

## 3. Next Priority Order

Use this order unless a fresh production screenshot, failing CI/QA run, security
finding, or user-reported blocker clearly points elsewhere. The `Do next`
items below are guardrails for opening an evidence-backed slice, not an
always-open checklist. Do not reopen shipped/monitoring work unless current
evidence proves the baseline no longer lets users complete the intended job.

Before continuing the same workstream for another round, apply the next-step
decision loop from `AUTONOMOUS_WORKFLOW.md` when:

- The last 3-5 slices have landed without a product-level re-rank.
- The last 10-20 commits are mostly admin/tooling/docs/QA instead of
  user-visible product work, or mostly print-rendering fixes instead of the
  broader workflow.
- The current workstream still has follow-ups, but the main user job would get
  more value from a different surface.
- The user asks whether the recent order was correct.

When re-ranking, keep blockers first, then choose the next closeable slice by
user-visible value, safety/data-risk reduction, loop closure, testability, and
blast radius. Update `NEXT_PRODUCT_WORK.md` with the active slice, exit
condition, and likely switch point.

Before starting a broad slice, use `PRODUCT_SCOPE_GATE.md` when the goal,
non-goals, required content, or acceptance criteria are not already clear. Do
not use it to delay obvious bug fixes or CI/security blockers.

### 0. Simplified Label Output Model

Goal: keep the newly simplified print modal from drifting back into the old
complex model. The three user-facing outputs in
`SIMPLIFIED_LABEL_OUTPUT_MODEL.md` are now the baseline.

Do next:

- Keep the A4/Letter complete-label overflow fix covered: dense H/P or
  P-statement content must fit with calibrated full-page typography or paginate
  onto same-stock continuation pages before the workflow blocks print for
  `compliance-precautions-overflow`.
- Maintain regression coverage for A4/Letter complete labels, including the
  2-Aminobiphenyl A4 fixture, formaldehyde continuation, and 50-item batch A4
  print artifact.
- Confirm the deployed modal does not regress after each production deployment
  touching print layout, and that preview/page count clearly shows
  continuation pages when they are needed.
- Keep the first-level print UI limited to complete label, QR small label, and
  identification small label.
- Keep A4/Letter complete labels high-utilization first: one physical label per
  page, full H/P, QR on the first page, and same-stock continuation only when
  the rendered H/P load truly needs more pages.
- Keep small labels identity-first: CAS, English name, Chinese name, all GHS
  pictograms, and QR only for the first QR small label in a continuation set.
- Keep H/P text, signal words, H-code chips, teaser summaries, and dense
  purpose language out of small labels.
- For small-label overfit, continue on the same selected output type and stock
  by creating second/third small labels instead of recommending A4/Letter.
- Keep URL-query hydration for `?cas=...` covered so QR codes scan back to this
  product's lookup page.
- Keep batch paste/import normalization aligned with real lab workbooks:
  spreadsheet numeric CAS values and first-segment leading-zero CAS artifacts
  should become canonical CAS before search, review, print, and export.
  Production search UI QA must keep at least one deployed leading-zero case
  such as `0118-12-7` -> `118-12-7`, not only local parser unit tests.

Done means:

- The modal first screen exposes exactly the three outputs.
- Batch printing uses one selected output type and physical stock for the
  whole batch.
- PDF and production QA cover all three outputs, including long names,
  many-pictogram chemicals, and continuation labels.
- Complete A4/Letter dense H/P batches paginate on the same stock rather than
  showing `compliance-precautions-overflow` for content that can continue onto
  later pages.

### 1. CI And Production QA Operationalization

Goal: deployment confidence should not depend on memory or manual screenshots.

Do next:

- Keep `qa:production-product` as the default closure gate for user-facing
  product work.
- Keep split gates available for narrower rounds: search UI, primary print,
  compact print, prepared workflow, and full print matrix.
- Make production QA artifacts easy to review: JSON reports, screenshots,
  generated PDFs, print HTML, and summary reports.
- Keep stale-deploy checks and bundle markers strict enough that production QA
  cannot accidentally validate an old frontend asset.
- Keep a fast production availability gate before heavy browser QA so transient
  or persistent 502/health failures are captured with response status,
  latency, and provider-neutral request IDs.

Current status:

- The `Production Print QA` GitHub Actions workflow exposes `product` mode as
  the manual default and scheduled fallback.
- Automatic runs after a successful main CI first classify the changed paths.
  Documentation, workflow, test-only, and explicitly non-runtime maintenance
  changes exit successfully before Node setup or dependency installation;
  runtime paths and any unknown path still run the full production gate.
  Manual and scheduled runs always execute their requested QA mode.
- The main `CI` workflow now supports manual dispatch in addition to normal
  `push` and `pull_request` triggers, so a pushed commit can still receive the
  full frontend/backend CI gate if GitHub creates deployment checks but no
  automatic Actions run.
- Workflow job summaries include product-block pass/fail status when product
  block evidence is present.
- Workflow job summaries and `build/production-print-qa-summary.json` also
  include failure triage buckets. Scheduled print failures are grouped as
  upstream/source, external image or QR asset, deployment freshness, QA-runner,
  product print/layout, or unknown, with a suggested next action for each
  bucket.
- A verified PubChem retry state is reported as
  `external-upstream-unavailable`. It can stop downstream source-dependent
  walks without failing the product gate only when exact-SHA health, bundle,
  PDF canary, upstream banner, and row-level upstream-state evidence all agree.
  Missing or unhealthy platform evidence remains a hard failure.
- `qa:production-health` checks the deployed frontend HTML, current Vite index
  asset, generated `/build-info.json`, and backend `/api/health` with bounded
  retries. The build-info gate also requires the deployed frontend to report
  the pinned Node 22 build major, so a provider build cannot silently
  diverge from the CI/runtime contract. It writes
  `build/production-health-report.json` with request IDs, timing, deployed git
  SHA, and Node build evidence so a 502, stale-deploy, or builder-version
  incident can be diagnosed without replaying ad hoc curl commands.
  Set `PRINT_QA_EXPECTED_ASSET_TEXT` or
  `PRODUCTION_HEALTH_EXPECTED_ASSET_TEXT` to a short marker from the new UI
  when a production-facing change needs proof that the canonical frontend serves the
  refreshed frontend bundle, not only a reachable older asset.
  Prefer `PRODUCTION_HEALTH_EXPECTED_GIT_SHA=$(git rev-parse HEAD)` or the
  GitHub workflow-provided `PRINT_QA_EXPECTED_GIT_SHA` for commit-level proof.
- Split modes remain available for focused reruns: `health`, `smoke`,
  `primary`, `compact`, `multi-chemical`, `prepared`, `batch`, `full`, and
  `all`.
- `qa:production-search-ui` keeps the full deployed evidence in
  `build/production-search-ui-report.json`, but prints a compact console
  summary so CI logs show the action, pictogram, trust, data-state, keyboard,
  mobile, and image-load checks without burying failures in raw DOM text.
- `qa:production-search-ui` writes screenshots for the deployed batch
  messy-paste path and `?cas=` QR-return hydration path, so regressions in
  those non-print lookup flows are reviewable without manually replaying the
  browser steps.
- `qa:production-search-ui` also covers the deployed missing-Chinese-name
  correction path with a mocked search result, so the Detail data-correction
  link cannot disappear without the production gate failing.
- Local `qa:production-product` runs should be given at least a 12 minute
  timeout; a healthy full product pass can take several minutes because it runs
  deployed Chrome flows, print handoff checks, prepared workflow checks,
  fixed-stock batch checks, and summary generation.
- Production print handoff QA now checks QR small-label scan-target metadata
  and visible QR target role copy, so the lookup/reference scan path is not
  only manually inspected.
- Production print handoff QA also includes a blocked A4 complete-primary
  recovery case with missing responsible profile, so blocked print states must
  show a concrete recovery route rather than only disabling the button.

Done means:

- A user-facing frontend change can be traced from code change to CI result,
  Cloudflare/Railway deployment, production asset refresh, and production QA
  evidence.
- The final report can name which product block passed or failed.

### 2. Documentation Consolidation And Autonomous Continuation

Goal: future work should have one entry point and no competing roadmaps.

Do next:

- Keep this file as the canonical current planning file.
- Keep `PRODUCT_REQUIREMENTS_DECISIONS.md` as the current product-decision and
  completion-standard packet for batch-first utility work, correction intake,
  and Chinese-name candidate policy.
- Keep `NEXT_PRODUCT_WORK.md` as a short live queue only.
- Keep `NEXT_REMAINING_PRODUCT_WORK.md` as the detailed execution backlog.
- Keep historical documents such as `NEXT_PRINT_WORKSTREAMS.md`,
  `PRINT_OUTPUT_REFACTOR_PLAN.md`, and v1.8/v1.10 planning docs as baseline or
  historical context, not active priority selectors.
- Update docs whenever behavior, acceptance criteria, QA gates, or workflow
  assumptions change.
- Keep `npm run test:docs` covering the owner docs, including Batch-First
  shipped/monitoring evidence, data governance, simplified labels, print
  contract, physical print deferral, brand/support strategy, and
  scientific-skill evaluation.

Done means:

- A new session can read `AGENTS.md`, this file, and
  `AUTONOMOUS_WORKFLOW.md` and know exactly how to continue.
- No active doc contradicts the canonical queue or claims that completed
  baseline work is still the next product target.
- Owner docs keep a visible pointer back to this canonical plan before they
  define local product, safety, support, or QA rules.

Current status:

- `PROJECT_STATUS_AND_NEXT_PLAN.md` is now the canonical planning entry point.
- `NEXT_PRODUCT_WORK.md` is the short live queue.
- `NEXT_REMAINING_PRODUCT_WORK.md` is the detailed execution backlog, not the
  priority selector.

### 3. Fixed-Stock Batch Label Printing

Goal: batch printing should solve the real workflow of choosing one physical
label stock and printing many chemicals, without forcing every item through
complete-primary/A4 logic.

Monitoring guardrails:

- Use `BATCH_LABEL_PRINT_REFACTOR_PLAN.md` as the implementation contract.
- Treat batch printing as purpose-first inside the current three-output model:
  Complete A4/Letter label, QR small label, or Identification small label.
- Keep one selected physical stock for the batch. Do not silently split a batch
  across A4, Letter, tube, rack, and QR stocks.
- Keep the batch fit report visible before print handoff, with each item
  classified as ready, ready-tight, reduced-purpose, same-stock-continuation,
  excluded-data, or excluded-fit.
- Keep representative previews available: first, worst-fit, longest name, most
  pictograms, densest text, and excluded list.
- Keep the true 50-item fixed-stock batch fixture and QA gate healthy. The
  existing `multi-chemical` production layer remains representative coverage,
  not proof of a real batch workflow.

Done means:

- A user can select one stock and one purpose, then understand exactly which
  items will print, which are reduced, which need same-stock continuation, and
  which are excluded before pressing print.
- QR small-label and Identification small-label batches remain printable when
  truthful, even when a complete A4/Letter label would not be the selected
  output.
- Complete batches never silently omit required content; they continue,
  exclude, or ask the user to choose a different purpose/stock.

Current status:

- Status is shipped/monitoring, with the owner contract in
  `BATCH_LABEL_PRINT_REFACTOR_PLAN.md` and the latest Batch-First evidence in
  `BATCH_FIRST_LAB_PILOT_V1_PLAN.md`.
- Planner-layer classification lives in `frontend/src/utils/printBatchPlanner.js`;
  the reusable mixed fixture and unit coverage live in
  `frontend/src/utils/testFixtures/batchPrintFixtures.js` and
  `frontend/src/utils/__tests__/printBatchPlanner.test.js`.
- `LabelPrintModal` surfaces the batch fit report for multi-item selections,
  supports representative preview switching, aligns the sheet preview to the
  current selected print scope, and exposes review/excluded items with CSV
  export before print handoff.
- Batch print actions and the batch output contract now name selected item
  count, physical label count, physical page count, selected purpose, and
  physical stock. Scope summaries still name excluded count and unselected
  review count, so the user can understand the handoff before pressing print.
- Batch print handoff now defaults to ready items but can explicitly include
  acknowledged `reduced-purpose` and `same-stock-continuation` items on the
  same physical stock. The renderer records per-label batch metadata and
  per-label layout overrides so mixed ready/reduced batches remain inspectable.
- `npm run qa:production-batch-print` exists as a deploy-time gate for the
  fixed-stock batch modal flow, including acknowledged scope exercise when a
  reduced/continuation path is available. It is folded into
  `qa:production-product` plus the `fixed-stock-batch-printing` product block
  in the production QA summary.
- Deployed batch evidence remains part of `qa:production-product`. The latest
  post-handoff checkpoint passed production product QA after `a97bd97`; the
  later `cba6ae9` Zeabur deployment is retained only as historical evidence
  from that provider era.
- `qa:print-report` now also writes a 50-item fixed-stock compact batch print
  artifact, and `qa:print-pdf` checks that artifact for stock metadata, batch
  categories, required pictograms, identity text, clipping, and visual overlap.
  Re-run the deployed batch/product gates after each production-facing batch
  change.

### 4. Physical Print Validation

Goal: browser/PDF QA should be complemented by real-world print evidence.

Do next:

- Keep the manual physical-print checklist current for A4, Letter, common
  bottle labels, tube/vial labels, rack labels, 62 mm continuous stock, QR
  supplement, and prepared-solution outputs.
- Check browser print scaling, printer margins, orientation, paper/label stock,
  thermal/label-printer legibility, QR scan success, and pictogram readability.
- Record when the expected outcome is a complete A4/Letter label versus a
  truthful QR small label or Identification small label.
- Convert repeated manual findings into automated geometry/PDF/production QA
  assertions where possible.

Done means:

- Each supported physical stock family has a clear print expectation and at
  least one representative physical or production-rendered acceptance path.
- Real-printer failures become checklist items, tests, or renderer rules rather
  than remaining only in chat.

Current status:

- `PHYSICAL_PRINT_VALIDATION_CHECKLIST.md` defines the real-printer evidence
  workflow for paper/stock, printer scaling, QR scan success, and physical
  readability.
- `npm run qa:physical-print-plan` converts the current print QA matrix report
  into `frontend/build/physical-print-validation-plan.md` and `.json`. Its
  default work order covers the three public outputs, complete-label
  continuation, and one blocked-output control; legacy/internal stock cases
  remain opt-in through `PHYSICAL_PRINT_CASES=all` or an explicit case list.
- Real-printer validation is intentionally deferred until physical paper/stock
  and printer access are available.
- Automated Browser/PDF/production QA remains the precondition before physical
  print validation, not a replacement for it.

### 5. Data Governance And Safety Boundaries

Goal: users should trust the workflow without mistaking the app for the legal
authority.

Do next:

- Use `SCIENTIFIC_AGENT_SKILLS_EVALUATION.md` as the future reference if a
  data-governance round needs external scientific lookup skills. Do not install
  the whole `scientific-agent-skills` repo; only consider the documented
  whitelist (`database-lookup`, `paper-lookup`, and later `datamol`) as
  maintainer-only evidence tools.
- Keep source conflict handling clear between PubChem, ECHA, manual entries,
  SDS links, and local dictionary aliases. Detail comparison now exposes the
  report-count/source/coverage evidence that explains why alternate public GHS
  reports differ.
- Keep unsafe URLs filtered on frontend and backend.
- Keep dictionary miss telemetry opt-in, bounded, and abuse-resistant.
- Keep Chinese display names honest: show only dictionary/manual values that
  contain real CJK text, and route missing names into curation rather than
  repeating English as fake Chinese. Missing-name correction links should carry
  CAS and English-name context, but accepted entries still require sourced
  evidence and admin review.
- Keep unresolved lookup rows connected to dictionary curation with structured
  correction links, while keeping transient upstream outages out of correction
  intake.
- Keep manual entries, aliases, and reference links admin-gated.
- Make "unavailable upstream data" impossible to confuse with "no hazards."
- Keep data-correction requests separate from workflow/business requests.

Done means:

- A user can tell where data came from and when to verify against SDS,
  supplier labels, or local regulations.
- Admin/manual data paths remain constrained, auditable, and safe to expose in
  labels, references, QR targets, and exports.

Current status:

- `DATA_GOVERNANCE_AND_SAFETY_BOUNDARIES.md` defines source roles, hazard data
  states, reference-link policy, conflict handling, admin boundaries, telemetry
  boundaries, and required regression tests.
- QR target selection now prefers SDS, regulatory, and occupational links before
  generic references, even when a generic reference has a lower numeric
  priority.
- Duplicate reference URLs preserve the strongest role on backend and frontend
  before priority sorting, so a generic mirror cannot downgrade the same URL
  when it is also available as SDS or regulatory evidence.
- Detail/reference lists now share the QR target's role-first source order
  (`SDS`, `Regulatory`, `Occupational`, then generic `Reference`) before
  numeric priority, so low-priority values cannot make a generic note look more
  authoritative than verification links.
- Backend reference-link payloads now use the same role-first source order, so
  the API, frontend display, and QR target selection share one authority model.
- QR small-label planning now uses the same source model for scan targets: the
  UI shows the target role/source before printing, and printed QR images carry
  target URL/type/source/label metadata for QA and troubleshooting.
- The deployed print handoff gate now fails QR small-label cases if that target
  metadata or visible role copy disappears.
- Admin curation writes are bounded on the backend: manual dictionary entries,
  aliases, and reference links trim text, cap long fields, reject unsupported
  locale/status values, and constrain numeric priority/confidence before data
  reaches SQLite. Optional workspace document writes also reject oversized JSON
  payloads.
- Manual dictionary entries now have explicit review states (`approved`,
  `pending`, `needs_evidence`, `rejected`). Public lookup/name resolution,
  labels, and exports only consume approved entries; pending and
  needs-evidence rows remain available to admin review and dictionary snapshot
  export without changing user-facing chemistry identity.
- Optional miss-query telemetry remains opt-in and now stores only allow-listed
  non-freeform context metadata, so public capture cannot persist arbitrary
  email/free-text/nested payloads.
- Detail views now match the result table's data-state contract: GHS text
  without renderable pictograms is called out explicitly, and alternate
  classifications remain inspectable even if the primary report has no icons.
- Label-print entry points now preserve that same data-state boundary: found
  chemicals with no GHS hazard content stay out of label selection and print
  handoff, while text-only GHS records can still be selected because they carry
  hazard content.

### 6. User Guidance, Brand Utility, And Low-Noise UX

Goal: the tool should feel useful, calm, and trustworthy enough for repeated
daily use.

Do next:

- Keep the first-screen workflow task-first: search, inspect, print/export, and
  verify.
- Keep advanced controls behind secondary surfaces unless they directly affect
  the immediate decision.
- Use brand/support surfaces only after the safety task has been served:
  footer, support band, help/education, optional exports, and correction
  requests.
- Keep data-correction and workflow-request issue links compatible with the
  GitHub issue-form dropdown and field-id schema; do not use internal issue
  keys as dropdown field values or stale query parameters.
- Improve first-time orientation without adding marketing-style noise or
  instructions that compete with the main task.
- Review narrow-width and mobile read-only usage for search/SDS/reference
  workflows, even if mobile printing remains secondary.

Done means:

- A first-time user can complete the main search-to-print path without reading
  long instructions.
- The app can create visibility and trust for the broader brand without
  weakening hazard communication.

Current status:

- Search results now use the same result-row DOM as a narrow-screen card layout
  on phone-width viewports, keeping chemical identity, GHS pictograms, signal
  word, detail action, and SDS action inside the viewport instead of requiring
  horizontal table scrolling.
- Brand/support boundaries stay explicit: conversion surfaces must stay outside
  GHS icons, signal words, H/P statements, SDS authority copy, blocked-output
  warnings, and printed label bodies.
- The detail modal's same-chemical classification comparison uses readable
  stacked cards on narrow viewports instead of a desktop-width comparison
  table, so alternate GHS reports can be inspected without horizontal dragging.
- The same comparison now exposes source/ranking evidence on both desktop and
  narrow layouts, so users can see report count, source family, and coverage
  before changing the active classification.
- `qa:production-search-ui` now captures 390px deployed screenshots for both
  search results and detail comparison, and fails when either area needs
  horizontal scrolling or when key actions/cards are outside the narrow
  viewport.
- Core custom dialogs now share focus-trap behavior. DetailModal keeps its
  keyboard trap active for normal review, but disables it while a
  prepared-solution modal is stacked above it so the visible top layer owns
  Tab/Escape.
- `qa:production-search-ui` now exercises that deployed keyboard path: Detail
  modal Tab/Shift+Tab wrapping, detail suppression while Prepare Solution is
  stacked, Prepare Solution Tab/Shift+Tab wrapping, and Escape closing only the
  top modal before returning to Detail.
- Print-output diagnostics now include a specific recovery route for blocked or
  upgraded complete-primary flows: the current stock, the recommended next
  action, and the full-page stock or missing profile requirement are visible
  before print handoff without adding more first-screen controls.

## 4. Known Blind Spots

Treat these as recurring review prompts before claiming a larger milestone is
complete.

- Physical printing: automated browser/PDF checks do not fully prove printer
  scaling, margin, media, thermal resolution, or label-stock behavior.
- Batch printing: the fixed-stock 50-item workflow is now gated, but new
  real-world batch lists can still expose fit, guidance, or exclusion cases.
  Keep one selected stock, classify each item, show representative previews,
  and expose excluded reasons before print.
- Browser and OS print dialogs: Chrome, Edge, Windows print scaling, PDF
  viewers, and printer drivers can change output after the app hands off.
- QR reliability: QR must stay large enough, scan quickly, and point to safe,
  persistent http(s) targets.
- Compact multilingual layout: long names, bilingual H/P text, case numbers,
  prepared metadata, and custom fields can create pressure in small labels.
- Data conflicts: PubChem, ECHA, SDS, supplier labels, and manual curation can
  disagree; the app needs clear precedence and verification language.
- External scientific-agent skills: broad research skills can be useful for
  maintainer lookup, but they can also introduce dependency sprawl, unsafe
  cross-skill behavior, and unreviewed source authority. Keep them out of the
  product runtime unless separately reviewed.
- Upstream availability: transient PubChem or network failures must remain
  visible and must not degrade into false no-hazard states.
- Admin and telemetry surfaces: storage growth, privacy, abuse limits, and
  admin-key CORS behavior need ongoing review.
- Mobile and narrow screens: mobile may be read/search/SDS-first rather than
  print-first, but the core path should not break visually.
- Accessibility: complex modals, focus traps, keyboard paths, and screen-reader
  labels should stay aligned as UI is simplified.
- Documentation drift: old roadmap documents can become misleading if they are
  not explicitly marked as baseline, backlog, or historical.
- Collaboration drift: long autonomous runs can become task execution without a
  fresh hypothesis about the highest-value next slice. Re-rank after clustered
  commits, repeated fixes, or QA/user-purpose mismatch.

## 5. Definition Of Done

Every autonomous work slice should close with evidence, not just code changes.

Minimum closure requirements:

- State the user-facing problem being solved.
- State the product block affected.
- Update docs when assumptions, user behavior, QA gates, or acceptance criteria
  change.
- Add or update the test/QA layer that would have caught the issue.
- Run targeted checks first, then broader checks based on blast radius.
- For production-facing UI changes, verify the canonical Cloudflare Pages and
  Railway paths report the expected full SHA before claiming production
  closure.
- For print changes, preserve the print contract: no silent missing required
  images, no hidden GHS pictograms, no clipped output treated as printable, and
  no QR/supplemental label presented as a complete primary label.
- If a slice cannot be fully verified, record the exact blocker and do not
  claim it as complete.
- Include proactive observations in the final report: newly noticed risks,
  stale assumptions, repeated-fix patterns, or the absence of new untracked
  risk.

Docs-only closure:

- `git diff --check`
- `npm run test:docs` from `frontend/` when canonical docs, version strings,
  status labels, or planning links changed
- `rg "PROJECT_STATUS_AND_NEXT_PLAN" .`
- `rg "PRODUCT_SCOPE_GATE" .`
- `cd frontend && npm run build && npm run qa:bundle-budget`
- Confirm the changed docs do not contradict the canonical planning role of
  this file.

## 6. Supporting Documents

Use these files by role:

- `AGENTS.md`: project context, architecture, current runtime state, and
  session bootstrap guidance.
- `CLAUDE.md`: short compatibility entry point that delegates to `AGENTS.md`.
- `AUTONOMOUS_WORKFLOW.md`: standing approval, default work loop, stop
  conditions, and verification rules.
- `PRODUCT_SCOPE_GATE.md`: project-level scope alignment workflow for broad
  product decisions and repeated rework risks.
- Repository hygiene, code splitting, the Batch-First handoff/export closure
  scope, and the Batch-First closure-audit patch have reviewable scopes.
  Future work should start from a new evidence-driven slice rather than
  accumulating more cleanup in the shipped Batch-First scope.
- `POST_95_REPRIORITIZATION.md`: post-95 decision packet and shipped
  pilot-operations/evidence target history after the Lab-Ready Pilot shipped.
- `BATCH_FIRST_LAB_PILOT_V1_PLAN.md`: shipped/monitoring owner doc for the
  Batch-First productization round: batch review flow, batch label confidence,
  batch export, correction/admin triage, and maintainability.
- `PILOT_EVIDENCE_AND_MAINTAINABILITY_PASS.md`: shipped evidence packet for
  pilot evidence, export usability, data-quality next-step selection,
  maintainability boundaries, and historical-doc cleanup.
- `NEXT_PRODUCT_WORK.md`: short evidence-triggered live queue for the next
  slice, including source, affected user job, proof, and stop condition.
- `NEXT_REMAINING_PRODUCT_WORK.md`: detailed execution backlog and
  current status.
- `PRINT_LABEL_CONTRACT.md`: print safety contract.
- `BATCH_LABEL_PRINT_REFACTOR_PLAN.md`: fixed-stock, purpose-first batch label
  printing contract and future 50-item QA plan.
- `PRINT_ACCEPTANCE_STANDARD.md`: print acceptance bar.
- `PRINT_BROWSER_QA_CHECKLIST.md`: browser QA checklist.
- `PHYSICAL_PRINT_VALIDATION_CHECKLIST.md`: real paper, label stock, printer
  scaling, QR scan, and physical readability checklist.
- `DATA_GOVERNANCE_AND_SAFETY_BOUNDARIES.md`: source roles, SDS/reference
  policy, admin/manual data boundaries, telemetry limits, and conflict handling.
- `backend/scripts/audit_inventory_workbook.py`: maintainer-only dry-run
  inventory workbook audit for real lab rosters; use it to find CAS cleanup,
  duplicate rows, seed-dictionary gaps, and review-only Chinese-name candidates
  before deciding whether a product, parser, or admin-curation slice is needed.
  Its `actionQueue` is the handoff surface for maintainers/Coding Agent: it
  states what blocks batch use, what needs evidence, what can become QA
  coverage, and what must remain review-only. Use `--handoff-dir` when the
  next step needs CSV/README files that a maintainer can open directly.
- `backend/scripts/import_inventory_handoff.py`: maintainer-only dry-run/apply
  bridge from an inventory audit handoff packet into the admin correction
  queue. Use it when the next step is to turn review-only workbook Chinese-name
  candidates or seed-dictionary gaps into admin-triage tasks. It creates no
  approved public dictionary data; even `--apply` writes correction requests
  only. The admin dashboard now treats these rows as a distinct
  `inventory-workbook-audit` handoff queue with its own triage count,
  next-action focus, source badges, expected/current-output context,
  issue-type breakdown, full-queue versus visible-row count, issue-type quick
  filters, priority ordering, and maintainer review-plan summary. The queue
  should use the full admin correction-request list when available instead of
  treating the limited ops-report sample as the whole backlog.
- `SCIENTIFIC_AGENT_SKILLS_EVALUATION.md`: future whitelist and risk review for
  optional scientific lookup skills such as `database-lookup`, `paper-lookup`,
  and `datamol`.
- `FUTURE_PRODUCT_TODO_AFTER_PRINT_DEFERRAL.md`: future work tracker for data
  trust, UX guidance, public docs, and brand/support surfaces while real
  physical printing is deferred.
- `PRINT_OUTPUT_REFACTOR_PLAN.md`: v1.10 print refactor baseline; supporting
  history, not the active user-facing print model.
- `NEXT_PRINT_WORKSTREAMS.md`: completed print workstream baseline; supporting
  history, not the active live queue.
- `DESIGN.md` and `REDESIGN_ROADMAP.md`: productized utility design direction;
  supporting history for the shipped/monitoring Batch-First baseline and future
  evidence-driven slices.
