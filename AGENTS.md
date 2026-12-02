# Project guidance

This is the isolated public-source preparation for 随时问. Source lives in src/app.js and src/motion.js (JXA + AppKit + WKWebView), not Swift or Electron. Keep the bundle identifier local.anytimeask.trial unless explicitly migrating website and preference storage.

Never commit chat data, runtime files, private keys, certificates, signing identity fingerprints or absolute author-machine paths. Never modify Keychain permissions from build scripts. Use SIGN_IDENTITY supplied by the developer. Failed signing must not silently fall back to ad-hoc signing; unsigned builds require explicit ALLOW_UNSIGNED=1.

Run node tests/hover.cjs for pointer-state changes. Building does not establish installation compatibility. Keep README, known issues and test evidence honest; do not claim notarization, automatic login registration or external-device validation without evidence.
