const fs = require("node:fs");
const path = require("node:path");

function findAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    "C:\\Users\\a\\AppData\\Local\\Android\\Sdk",
    "C:\\Android\\Sdk",
  ].filter(Boolean);
  for (const one of candidates) {
    if (fs.existsSync(one)) return one;
  }
  return "";
}

function toGradlePath(p) {
  return String(p).replace(/\\/g, "\\\\");
}

function main() {
  const sdk = findAndroidSdk();
  if (!sdk) {
    console.error("Android SDK not found. Please install Android Studio and set ANDROID_HOME/ANDROID_SDK_ROOT.");
    process.exit(1);
  }
  const file = path.join(process.cwd(), "android", "local.properties");
  const content = `sdk.dir=${toGradlePath(sdk)}\n`;
  fs.writeFileSync(file, content, "utf8");
  console.log(`local_properties_written=${file}`);
  console.log(`sdk_dir=${sdk}`);
}

main();

