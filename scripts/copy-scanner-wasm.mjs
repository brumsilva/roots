// The QR scanner fallback (barcode-detector → zxing-wasm) loads its WebAssembly from our own
// origin instead of a CDN. Copied on install/dev/build so it always matches the installed version.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const source = require.resolve("zxing-wasm/reader/zxing_reader.wasm");
mkdirSync("public/vendor", { recursive: true });
copyFileSync(source, "public/vendor/zxing_reader.wasm");
