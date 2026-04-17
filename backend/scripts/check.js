const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const srcDir = path.resolve(__dirname, "../src");

const collectJsFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return collectJsFiles(fullPath);
    }

    return entry.name.endsWith(".js") ? [fullPath] : [];
  });

const files = collectJsFiles(srcDir);

for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], {
    stdio: "inherit",
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

console.log(`Syntax check passed for ${files.length} backend files.`);
