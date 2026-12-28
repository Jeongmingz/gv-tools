import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const source = dirname(fileURLToPath(import.meta.resolve("pdfjs-dist/package.json")));
const destination = "public/pdfjs";
mkdirSync(destination, { recursive: true });
for (const name of ["cmaps", "standard_fonts", "wasm", "LICENSE"]) {
  cpSync(join(source, name), join(destination, name), { recursive: true });
}
cpSync(join(source, "build/pdf.worker.min.mjs"), join(destination, "pdf.worker.min.mjs"));
