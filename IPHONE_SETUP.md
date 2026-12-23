# RepCam Pro — iPhone and Windows

## Free deployment (GitHub Pages)
1. Back up existing RepCam data via Settings & data → Export full backup.
2. Create a free GitHub account if needed, and create a public repository named `repcam-pro`.
3. Upload the CONTENTS of the RepCam-Pro folder, including vendor/wasm and icons, preserving folder structure. Do not upload personal backup files. You can use GitHub Desktop to commit and push the folder, or GitHub's web uploader. All individual runtime files are under 25 MB.
4. In repository Settings → Pages, choose Deploy from a branch, main, / (root), then Save. Wait for GitHub to display the published HTTPS address. Enable Enforce HTTPS if offered.
5. On iPhone open that address in Safari. Tap Share → Add to Home Screen (enable Open as Web App if offered), then Add.
6. Open the installed icon while online. Wait for “Offline files verified” in the app. Allow camera permission when enabling camera. Test a few reps and manual correction.
7. Turn on airplane mode and reopen the installed app to verify offline operation on your device. If camera tracking fails, use manual mode. Keep regular JSON backups in Files.

Windows: continue using Start RepCam.bat or the hosted address. Localhost and hosted addresses have separate storage; import a JSON backup to transfer history. No automatic sync. Do not clear browser data before exporting.

The service worker caches all core assets including the full model and both WASM variants (about 29 MB uncompressed). iOS may evict storage. Wake lock is best effort and depends on iOS support. Backgrounding pauses active exercise and releases the camera; enable it again when returning. Public hosting exposes code, not local workout records. No paid service is required under GitHub Pages free public-repository terms.

Validation: all 31 existing Node logic tests passed; service worker and PWA scripts passed Node syntax checks. Browser test attempted but local navigation was blocked by the environment (ERR_BLOCKED_BY_ADMINISTRATOR). Actual iPhone Safari installation, offline camera inference, wake lock and deployment have not been verified. No repository was created or published.
