const fs = require("node:fs");
const path = require("node:path");
const Tesseract = require("tesseract.js");

function resolveLangPath() {
  if (process.env.TESSERACT_LANG_PATH) {
    return process.env.TESSERACT_LANG_PATH;
  }

  const cwdPath = process.cwd();
  const localEng = path.join(cwdPath, "eng.traineddata");
  if (fs.existsSync(localEng)) {
    return cwdPath;
  }

  return undefined;
}

async function tryRecognize(imagePath, langs) {
  try {
    const langPath = resolveLangPath();
    const result = await Tesseract.recognize(imagePath, langs, {
      tessedit_pageseg_mode: "6",
      preserve_interword_spaces: "1",
      ...(langPath ? { langPath } : {}),
    });
    return result?.data?.text || "";
  } catch (_error) {
    return "";
  }
}

async function recognizeImageText(imagePath, mode = "zh_en") {
  const order =
    mode === "eng_only"
      ? ["eng"]
      : mode === "zh_only"
        ? ["chi_sim", "chi_sim+eng", "eng"]
        : ["chi_sim+eng", "eng", "chi_sim"];

  for (const langs of order) {
    const text = await tryRecognize(imagePath, langs);
    if (text && text.trim().length > 0) {
      return text;
    }
  }
  return "";
}

module.exports = {
  recognizeImageText,
};
