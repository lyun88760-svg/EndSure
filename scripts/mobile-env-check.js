const { spawnSync } = require("node:child_process");
const https = require("node:https");

function run(cmd, args, options = {}) {
  const out = spawnSync(cmd, args, { encoding: "utf8", ...options });
  return {
    ok: out.status === 0,
    status: out.status,
    stdout: String(out.stdout || "").trim(),
    stderr: String(out.stderr || "").trim(),
    error: out.error ? String(out.error.message || out.error) : "",
  };
}

function findJavaCandidates() {
  const list = [];
  if (process.env.JAVA_HOME) {
    list.push(`${process.env.JAVA_HOME}\\bin\\java.exe`);
  }
  list.push("java");
  list.push("D:\\java\\bin\\java.exe");
  return [...new Set(list)];
}

function findAndroidSdkCandidates() {
  const out = [];
  if (process.env.ANDROID_HOME) out.push(process.env.ANDROID_HOME);
  if (process.env.ANDROID_SDK_ROOT) out.push(process.env.ANDROID_SDK_ROOT);
  out.push("C:\\Users\\a\\AppData\\Local\\Android\\Sdk");
  out.push("C:\\Android\\Sdk");
  return [...new Set(out)];
}

function probeHttps(url) {
  return new Promise((resolve) => {
    const req = https.request(url, { method: "HEAD", timeout: 15000 }, (res) => {
      resolve({ ok: true, statusCode: res.statusCode || 0 });
    });
    req.on("timeout", () => {
      req.destroy(new Error("timeout"));
    });
    req.on("error", (error) => {
      resolve({ ok: false, error: String(error.message || error) });
    });
    req.end();
  });
}

async function main() {
  let java = { ok: false, status: 1, stdout: "", stderr: "", error: "java_not_found" };
  let javaCmd = "";
  for (const candidate of findJavaCandidates()) {
    const one = run(candidate, ["-version"]);
    if (one.ok) {
      java = one;
      javaCmd = candidate;
      break;
    }
    if (!java.ok) java = one;
  }
  const adb = run("adb", ["devices"]);
  const gradle = run("cmd.exe", ["/c", "where gradle"]);
  const tls = await probeHttps("https://repo.maven.apache.org/maven2/");
  const sdkCandidates = findAndroidSdkCandidates();
  const fs = require("node:fs");
  const foundSdk = sdkCandidates.find((p) => p && fs.existsSync(p));
  const localPropsPath = "android\\local.properties";
  const hasLocalProps = fs.existsSync(localPropsPath);

  console.log(`java_ok=${java.ok}`);
  if (javaCmd) console.log(`java_cmd=${javaCmd}`);
  if (java.stdout) console.log(`java_stdout=${java.stdout.replace(/\r?\n/g, " | ")}`);
  if (java.stderr) console.log(`java_stderr=${java.stderr.replace(/\r?\n/g, " | ")}`);

  console.log(`adb_ok=${adb.ok}`);
  if (adb.stdout) console.log(`adb_stdout=${adb.stdout.replace(/\r?\n/g, " | ")}`);
  if (!adb.ok && adb.error) console.log(`adb_error=${adb.error}`);
  if (!adb.ok && adb.stderr) console.log(`adb_stderr=${adb.stderr.replace(/\r?\n/g, " | ")}`);

  console.log(`gradle_in_path=${gradle.ok}`);
  if (gradle.stdout) console.log(`gradle_paths=${gradle.stdout.replace(/\r?\n/g, " | ")}`);
  console.log(`android_sdk_found=${Boolean(foundSdk)}`);
  if (foundSdk) console.log(`android_sdk_path=${foundSdk}`);
  console.log(`android_local_properties_exists=${hasLocalProps}`);

  console.log(`maven_tls_ok=${tls.ok}`);
  if (tls.ok) {
    console.log(`maven_status=${tls.statusCode}`);
  } else {
    console.log(`maven_tls_error=${tls.error}`);
  }

  const advice = [];
  if (!java.ok) advice.push("Install JDK 17+ and set JAVA_HOME.");
  if (!adb.ok) advice.push("Install Android platform-tools and add adb to PATH.");
  if (!foundSdk) advice.push("Install Android SDK (Android Studio) and set ANDROID_HOME/ANDROID_SDK_ROOT.");
  if (!hasLocalProps && foundSdk) advice.push("Create android/local.properties with sdk.dir set to Android SDK path.");
  if (!tls.ok) advice.push("Fix TLS/certificate/proxy access to repo.maven.apache.org.");
  if (advice.length === 0) advice.push("Environment looks good for Android build/install.");
  console.log(`advice=${advice.join(" ")}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
