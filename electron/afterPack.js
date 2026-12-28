const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * Re-sign the packaged macOS .app bundle with an ad-hoc signature so
 * Apple Silicon (arm64) and Intel builds have valid sealed resources
 * when distributed without an Apple Developer ID certificate.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${appName}.app`);
  if (!fs.existsSync(appPath)) return;

  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
    stdio: 'inherit'
  });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], {
    stdio: 'inherit'
  });
};
