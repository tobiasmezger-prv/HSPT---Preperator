# Barron’s Tests 2 and 3 — awaiting sample approval

Intake date: 2026-11-29. Fifty supplied photos contain two complete tests: 596 source positions across 98 book pages. Original photos and synced sources remain unchanged.

All 596 positions have individually formatted text, source locators, reviewed choices and explanations, and recorded editorial decisions. Forty-seven diagrams were recreated as SVG and visually inspected; eight shared passages were reviewed. The 596 printed keys were reconciled, and 140 numerical questions received independent exact-arithmetic checks. Eleven duplicates are excluded, leaving 585 staged additions: verbal 118, quantitative 104, reading 116, mathematics 127, language 120. Forty-six diagrams remain in the additions.

The current review is `app/content/review/barrons-tests-2-3-v2`, with 20 questions per section, ten from each test, covering all eight passages. Earlier v1 review material is superseded. User-facing review: `output/question-bank/barrons-tests-2-3-review-v2/index.html`. This batch has no user approval yet; previous approvals do not apply.

After explicit sample approval, record the reviewer, date and decisions against the current manifest, then use the existing append-only content-release workflow to append all 585 accepted additions and regenerate the section files and overall index. Preserve existing IDs, question content and student progress. Validate the candidate release before activation. Do not treat exported browser scratch notes as automatic approval. The new policy does not require self-calibration against Gables.

Verification: all 70 tests across 15 files passed, TypeScript compilation passed, and production/PWA build passed. The existing accepted release validates at 1,691 questions. Sample membership, ten-per-test balance, all-passage coverage, local links, and all 596 archive records passed artifact checks. The publication gate rejects pending approval. Diagrams were visually inspected as rendered images; full review-page browser/iPad visual QA was not performed.

No additions have been activated, uploaded to GitHub, or deployed to Vercel. After approval the proposed total is 2,276 questions.

## Approved and integrated

The owner explicitly approved all samples and authorized adding all questions. Approval is recorded in the v2 decisions file. Release all-sections-v0004 is now active locally: 585 added, zero revised, zero retired, 2,276 total. All 1,691 existing records were compared and remain identical. The cumulative index and five browsable section banks are updated. Remote deployment remains separate.
