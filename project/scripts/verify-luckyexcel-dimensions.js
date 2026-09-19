global.window = { navigator: { userAgent: "node" } };
global.document = {
  createElement: () => ({ getContext: () => ({}), toDataURL: () => "" }),
};
global.Image = class {};

const fs = require("fs");
const path = require("path");
const LuckyExcel = require("../src/main/resources/static/luckysheet/luckyexcel.umd.js");

const roots = process.argv.slice(2).map((root) => path.resolve(root));
if (roots.length === 0) {
  throw new Error("Usage: node scripts/verify-luckyexcel-dimensions.js <xlsx-directory> [...]");
}

const originalConsole = { ...console };
console.log = () => {};
console.warn = () => {};
console.error = () => {};

const files = roots.flatMap((root) => fs.readdirSync(root)
  .filter((name) => name.toLowerCase().endsWith(".xlsx"))
  .map((name) => ({ root, name })));

function getUsedColumnCount(sheet) {
  let result = Number(sheet.column) || 0;
  (sheet.celldata || []).forEach((cell) => {
    if (cell && Number.isInteger(Number(cell.c))) result = Math.max(result, Number(cell.c) + 1);
  });
  Object.values((sheet.config && sheet.config.merge) || {}).forEach((merge) => {
    if (merge) result = Math.max(result, Number(merge.c) + Number(merge.cs));
  });
  Object.values(sheet.images || {}).forEach((image) => {
    if (image) result = Math.max(result, Number(image.toCol) + 1, Number(image.fromCol) + 1);
  });
  return result;
}

function parseFile(file) {
  return new Promise((resolve, reject) => {
    const filePath = path.join(file.root, file.name);
    const startedAt = Date.now();
    try {
      LuckyExcel.transformExcelToLucky(fs.readFileSync(filePath), (json) => {
        const sheets = json.sheets || [];
        const invalid = sheets
          .filter((sheet) => getUsedColumnCount(sheet) > 1024)
          .map((sheet) => `${sheet.name}:${getUsedColumnCount(sheet)}`);
        resolve({
          name: file.name,
          sheets: sheets.length,
          parseMs: Date.now() - startedAt,
          outputBytes: Buffer.byteLength(JSON.stringify(json)),
          invalid,
        });
      });
    } catch (error) {
      reject(new Error(`${file.name}: ${error.message}`));
    }
  });
}

(async () => {
  const results = [];
  for (const file of files) results.push(await parseFile(file));
  const failed = results.filter((result) => result.invalid.length > 0);
  const targets = results.filter((result) => /20斜楔|29\.xlsx$/i.test(result.name));
  originalConsole.log(JSON.stringify({
    fileCount: files.length,
    failed,
    targets,
    maxParseMs: Math.max(...results.map((result) => result.parseMs)),
  }, null, 2));
  if (failed.length > 0) process.exitCode = 1;
})();
