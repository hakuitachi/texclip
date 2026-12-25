import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import path from "node:path";

const root = process.cwd();
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function walkFiles(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full, base));
    else out.push({ rel: path.relative(base, full).split(path.sep).join("/"), full });
  }
  return out;
}

function createZipFromDir(sourceDir, outZipPath) {
  const files = walkFiles(sourceDir);
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = Buffer.from(f.rel, "utf8");
    const raw = readFileSync(f.full);
    const compressed = deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw);

    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); // DEFLATE
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5421, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    nameBytes.copy(local, 30);
    locals.push(local, compressed);

    const central = Buffer.alloc(46 + nameBytes.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBytes.copy(central, 46);
    centrals.push(central);

    offset += local.length + compressed.length;
  }

  const centralSize = centrals.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  writeFileSync(outZipPath, Buffer.concat([...locals, ...centrals, eocd]));
}

async function buildTarget(target) {
  const outDir = path.join(root, `dist-${target}`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(path.join(outDir, "icons"), { recursive: true });

  await Promise.all([
    build({
      entryPoints: [path.join(root, "src/content/content.ts")],
      outfile: path.join(outDir, "content.js"),
      bundle: true,
      format: "iife",
      target: ["chrome120", "firefox121"],
      minify: true,
    }),
    build({
      entryPoints: [path.join(root, "src/background/background.ts")],
      outfile: path.join(outDir, "background.js"),
      bundle: true,
      format: "esm",
      target: ["chrome120", "firefox121"],
      minify: true,
    }),
    build({
      entryPoints: [path.join(root, "src/popup/popup.ts")],
      outfile: path.join(outDir, "popup.js"),
      bundle: true,
      format: "esm",
      target: ["chrome120", "firefox121"],
      minify: true,
    }),
  ]);

  cpSync(path.join(root, "src/popup/popup.html"), path.join(outDir, "popup.html"));
  cpSync(path.join(root, "src/popup/popup.css"), path.join(outDir, "popup.css"));
  cpSync(path.join(root, `manifests/manifest.${target}.json`), path.join(outDir, "manifest.json"));

  for (const size of [16, 32, 48, 128]) {
    const iconFile = path.join(root, `icons/icon-${size}.png`);
    if (existsSync(iconFile)) {
      cpSync(iconFile, path.join(outDir, `icons/icon-${size}.png`));
    }
  }

  const releasesDir = path.join(root, "releases");
  mkdirSync(releasesDir, { recursive: true });
  const zipPath = path.join(releasesDir, `texclip-v${version}-${target}.zip`);
  rmSync(zipPath, { force: true });
  createZipFromDir(outDir, zipPath);
  console.log(`Built dist-${target}/ and packaged ${path.relative(root, zipPath)}`);
}

await buildTarget("chrome");
await buildTarget("firefox");
