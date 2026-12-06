/* Usage: node export_presentation.cjs <output.pptx>
 * Requires playwright, pptxgenjs, and Chrome (or set PPT_CHROME_PATH).
 * The source is the site's presentation layout at index.html?format=ppt.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { pipeline } = require("node:stream/promises");
const { chromium } = require("playwright");
const PptxGenJS = require("pptxgenjs");
const JSZip = require("jszip"); // Used by pptxgenjs to package Office files.

const siteRoot = __dirname;
const slideTitle = "사출성형 외관 검사 결과 사전 예측";
const siteUrl = "https://system-arcane.github.io/process-signal-study/index.html";
const width = 1600, height = 900;
const slideWidth = 40 / 3, slideHeight = 7.5;
const mediaTypes = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2"
};

function serveSite() {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost/");
      const file = path.resolve(siteRoot, "." + decodeURIComponent(url.pathname));
      if (path.relative(siteRoot, file).startsWith("..") || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.setHeader("Content-Type", mediaTypes[path.extname(file)] || "application/octet-stream");
      await pipeline(fs.createReadStream(file), response);
    } catch {
      if (!response.headersSent) response.writeHead(400);
      response.end();
    }
  });
}

async function readPage(page, id) {
  await page.evaluate(id => { location.hash = id; }, id);
  await page.waitForFunction(id => document.documentElement.dataset.pptReady === id, id);
  await page.locator("#" + id).evaluate(async section => {
    await document.fonts.ready;
    const visible = [...section.querySelectorAll("img")].filter(image => image.getClientRects().length);
    await Promise.all(visible.map(image => image.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  return page.locator("#" + id).evaluate(section => {
    const notes = [section.innerText.trim()];
    for (const details of section.querySelectorAll("details:not([open])")) {
      const heading = details.querySelector("summary")?.textContent.trim();
      const body = [...details.children].filter(child => child.tagName !== "SUMMARY")
        .map(child => child.textContent.trim()).filter(Boolean).join("\n");
      if (body) notes.push([heading, body].filter(Boolean).join("\n"));
    }
    const link = section.querySelector("[data-ppt-link]");
    let linkBox = null;
    if (link) {
      const {x, y, width, height} = link.getBoundingClientRect();
      if (width && height) linkBox = {x, y, width, height, href: link.href};
    }
    return {title: section.dataset.title, notes: notes.join("\n\n"), linkBox};
  });
}

async function exportDeck(output) {
  const server = serveSite();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  let browser;
  try {
    browser = await chromium.launch(process.env.PPT_CHROME_PATH ?
      {executablePath: process.env.PPT_CHROME_PATH} : {channel: "chrome"});
    const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: 1.2, reducedMotion: "reduce"});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("http://127.0.0.1:" + server.address().port + "/index.html?format=ppt#intro");
    await page.waitForFunction(() => document.querySelectorAll("#rows tr").length > 0);
    const ids = await page.locator("section[data-title]").evaluateAll(sections => sections.map(section => section.id));
    if (!ids.length || new Set(ids).size !== ids.length) throw new Error("Missing or duplicate slide IDs");
    const deck = new PptxGenJS();
    deck.layout = "LAYOUT_WIDE";
    deck.author = "데이터기반제조 3조";
    deck.title = slideTitle;
    deck.lang = "ko-KR";
    for (const [index, id] of ids.entries()) {
      const {title, notes, linkBox} = await readPage(page, id);
      const screenshot = await page.screenshot({animations: "disabled", type: "png"});
      const slide = deck.addSlide();
      slide.addImage({data: "image/png;base64," + screenshot.toString("base64"), x: 0, y: 0,
        w: slideWidth, h: slideHeight, altText: title, objectName: title});
      const url = siteUrl + "#" + id;
      if (linkBox) {
        const target = new URL(linkBox.href, page.url());
        const publicUrl = target.origin === new URL(page.url()).origin
          ? new URL(target.pathname.slice(1) + target.search + target.hash, siteUrl).href : target.href;
        slide.addShape(deck.ShapeType.rect, {x: slideWidth * linkBox.x / width, y: slideHeight * linkBox.y / height,
          w: slideWidth * linkBox.width / width, h: slideHeight * linkBox.height / height,
          fill: {color: "FFFFFF", transparency: 100}, line: {transparency: 100},
          hyperlink: {url: publicUrl}, objectName: "웹에서 열기"});
      }
      slide.addNotes(title + "\n\n" + notes + "\n\n웹 발표\n" + url);
      console.log((index + 1) + "/" + ids.length, title);
    }
    if (errors.length) throw new Error("Presentation JavaScript error: " + errors.join("; "));
    const archive = await JSZip.loadAsync(await deck.write({outputType: "nodebuffer"}));
    // Office files contain parts, not directory placeholders. Some online editors reject the latter.
    for (const [name, entry] of Object.entries(archive.files)) {
      if (entry.dir) delete archive.files[name];
    }
    await fs.promises.writeFile(output, await archive.generateAsync({type: "nodebuffer", compression: "DEFLATE"}));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

const output = process.argv[2];
if (!output || output === "--help") {
  console.log("Usage: node export_presentation.cjs <output.pptx>");
  process.exitCode = output ? 0 : 2;
} else {
  exportDeck(path.resolve(output)).catch(error => { console.error(error); process.exitCode = 1; });
}
