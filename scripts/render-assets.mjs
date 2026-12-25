import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const chrome = "/usr/bin/google-chrome";

function screenshotHtml(htmlPath, outPng, width, height) {
  execFileSync(
    chrome,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--window-size=${width},${height}`,
      `--screenshot=${outPng}`,
      `file://${htmlPath}`,
    ],
    { stdio: "pipe" }
  );
  console.log(`Rendered ${path.relative(root, outPng)} (${width}x${height})`);
}

// 1. Render SVG icon at 16, 32, 48, 128, 512 PNG
for (const size of [16, 32, 48, 128, 512]) {
  const wrapperHtml = path.join(root, `icons/.render-${size}.html`);
  writeFileSync(
    wrapperHtml,
    `<!DOCTYPE html><html><body style="margin:0;padding:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent;"><img src="file://${path.join(root, "icons/icon.svg")}" style="width:${size}px;height:${size}px;display:block;"/></body></html>`
  );
  screenshotHtml(wrapperHtml, path.join(root, `icons/icon-${size}.png`), size, size);
}

// 2. Render 4 store promo screenshots at 1280x800
for (const name of ["01-hero", "02-latex-to-word", "03-selective-export", "04-free-vs-pro"]) {
  screenshotHtml(
    path.join(root, `store-assets/${name}.html`),
    path.join(root, `store-assets/${name}.png`),
    1280,
    800
  );
}
