const fs = require("fs");
const path = require("path");

function removeIfExists(targetPath) {
  try {
    if (fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { recursive: true, force: true });
      console.log(`[eas-preinstall] removed: ${targetPath}`);
    }
  } catch (error) {
    console.warn(`[eas-preinstall] failed to remove ${targetPath}: ${error.message}`);
  }
}

const projectRoot = process.cwd();

const pathsToClean = [
  path.join(projectRoot, "android", "build", "generated", "autolinking"),
  path.join(projectRoot, "android", "build", "generated", "source", "codegen"),
  path.join(projectRoot, "android", ".gradle"),
];

console.log("[eas-preinstall] cleaning stale Android generated artifacts...");
for (const target of pathsToClean) {
  removeIfExists(target);
}
console.log("[eas-preinstall] done");
