const fs = require("fs");
const path = require("path");
const cp = require("child_process");

function removeIfExists(targetPath) {
  try {
    if (fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { recursive: true, force: true });
      console.log(`[eas-postinstall] removed: ${targetPath}`);
    }
  } catch (error) {
    console.warn(`[eas-postinstall] failed to remove ${targetPath}: ${error.message}`);
  }
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function run(command, args, cwd) {
  return cp.execFileSync(command, args, {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
  });
}

const projectRoot = process.cwd();
const androidDir = path.join(projectRoot, "android");

if (!fs.existsSync(androidDir)) {
  console.log("[eas-postinstall] android directory not present yet, skipping autolinking regeneration");
  process.exit(0);
}

const generatedRoot = path.join(projectRoot, "android", "build", "generated");
const autolinkingDir = path.join(generatedRoot, "autolinking");
const autolinkingJsonPath = path.join(autolinkingDir, "autolinking.json");
const codegenDir = path.join(generatedRoot, "source", "codegen");

console.log("[eas-postinstall] cleaning and regenerating Android autolinking metadata...");
removeIfExists(autolinkingDir);
removeIfExists(codegenDir);

ensureDir(autolinkingDir);

try {
  const cliPath = path.join(
    projectRoot,
    "node_modules",
    "expo-modules-autolinking",
    "bin",
    "expo-modules-autolinking.js"
  );

  const json = run(
    process.execPath,
    [
      cliPath,
      "react-native-config",
      "--platform",
      "android",
      "--project-root",
      projectRoot,
      "--source-dir",
      androidDir,
      "--json",
    ],
    projectRoot
  );

  fs.writeFileSync(autolinkingJsonPath, json, "utf8");

  const parsed = JSON.parse(json);
  const rootPath = typeof parsed?.root === "string" ? parsed.root : "unknown";
  console.log(`[eas-postinstall] autolinking.json regenerated with root: ${rootPath}`);
} catch (error) {
  console.warn(`[eas-postinstall] failed to regenerate autolinking metadata: ${error.message}`);
}

console.log("[eas-postinstall] done");
