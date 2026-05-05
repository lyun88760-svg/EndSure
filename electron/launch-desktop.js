const { spawn } = require("node:child_process");
const path = require("node:path");

const electronBinary = require("electron");
const entryFile = path.join(__dirname, "main.js");

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBinary, [entryFile], {
  cwd: path.join(__dirname, ".."),
  stdio: "inherit",
  env,
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
