# Merchant console and scanner review
Date: 2026-10-26. Reviewer: actual authenticated Claude Code CLI, tools disabled, session persistence disabled. Source passed directly in memory. No local project source, dependency installation, checkout, or build.

## Review 1
Claude reviewed MerchantPanel.tsx, Scanner.tsx, and copy-ocr.mjs. It found two high issues: edits during an in-flight save could be wiped; shop switches retained armed key-rotation/CSV state. Both fixed: editors disabled while busy, all transient shop state reset, and root instructed to key MerchantPanel by shop.id.

Medium findings and fixes:
- On CAS save failure refresh shop while retaining original dirty draft/revision.
- Compare explicit CSV fields, not object property order.
- Remove capture attribute so OS picker offers gallery and camera.
- Decode phone images with EXIF orientation.
- Race OCR initialization/parameter/recognition promises with cancellation, terminate worker and late initialization, zero canvas in finally. Timer cancellation uses the same abort path.
- Require every LSTM wasm/js asset explicitly.
- Serve OCR under installed package-version paths; remove stale build assets; actual package version in manifest and client.
- Engine/core licence copies fail builds if missing. English npm package has no licence file; include verbatim Apache2 upstream naptha/tessdata LICENSE blob261eeb9e9f8b2b4b0d119366dda99c6fd7d35c64 plus package metadata/readme.
- Native dialog close handled; photo-selection sequence prevents out-of-order images replacing newer selection; file input reset permits same-file retry.
- Status/live containers mounted before text; card suggestions role group; badge has readable screen-reader suffix; invalid numeric drafts cannot export.
- Basic Energy cards with no provider image use local placeholder, never empty src.

Claude verified Tesseract7 createWorker('eng',1,options), PSM.SPARSE_TEXT, worker.recognize(canvas), data.text, worker/core/lang path options and gzipped language data usage.

## Evidence and verification limits
Asset paths and API declarations inspected from official npm7 tarballs in memory. All card images come from seed; no local image files. Real Tesseract inference uses same-origin worker/core/traineddata, lazy loaded when scanning. No photo upload, storage or accuracy claim. Mandatory user selection/confirmation before collection callback.

No tests/build run on the Mac. Root cloud CI must typecheck/build and browser-test desktop/mobile, manual fallback, synthetic OCR pipeline (plumbing only), shop create→request→accept→release/fulfil, and review CSP headers.

## Review 2
A second real Claude invocation reviews the corrected asynchronous scanner and merchant save/state paths before final handoff. Results appended in the final component commit.

## Review 2 result and disposition
Claude confirmed abort racing/late termination, generation guards, URL revocation, CAS refresh/rethrow, explicit CSV diff and busy guards are correct. It requested these additional fixes:
- Prevent pending file picks swapping the image during recognition; recognize invalidates pick sequence, file input is disabled while scanning.
- Guard all late metadata/error results by current pick sequence.
- Reject >20MP from PNG/JPEG/WebP metadata BEFORE full bitmap decode, then decode with bounded resize. Added imageDimensions helper and five cloud unit fixtures covering slices, malformed headers, metadata segment skipping, and malicious oversized dimensions.
- Clear rejected previous photo; remove duplicate cancel/close callbacks; clear timeout status/progress; disable quantity while busy.
- Merchant effect already depends on dirty (confirmed in source), so save-resolution revision synchronization is correct.
- Prevent accept/release while a draft is dirty; disable stale-discard and key-rotation controls while busy; label draft exports; invalidate CSV preview after table edits.
All adopted. Native close handler also ignores cleanup-close events if StrictMode already reopened the dialog.

## Review 3
Claude traced PNG/JPEG/WebP dimensions and original fixtures byte-by-byte and confirmed the offset math and20MP limit. It identified EXIF-oriented resize axes as a remaining medium bug. Fixed: bounded TIFF IFD0 orientation parser for JPEG APP1, PNG eXIf and WebP EXIF; dimensions swap for orientations5–8 before decode sizing. Added orientation6 progressive-JPEG fixture, VP8/VP8L cases, fill bytes, embedded-thumbnail skipping and truncated-segment rejection. No additional blocking issue reported. Root cloud test suite is the execution gate.
