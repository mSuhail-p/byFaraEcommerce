import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, devices, webkit } from "playwright";

const url = process.env.PREVIEW_URL ?? "http://127.0.0.1:3000";
const engine = process.env.MOBILE_ENGINE ?? "chromium";
const output = process.env.MOBILE_SCREENSHOTS;
const viewports = [
  [320, 568],
  [360, 800],
  [375, 812],
  [390, 844],
  [393, 852],
  [412, 924],
  [430, 932],
  [768, 1024],
];
const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 16"];
const browser = engine === "webkit"
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });

async function newPhone(width, height) {
  return browser.newContext({ userAgent, deviceScaleFactor, isMobile, hasTouch, viewport: { width, height }, screen: { width, height } });
}

async function measure(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const width = root.clientWidth;
    const escapesViewport = (left, right) => left < -1 || right > width + 1;

    function visibleInlineBounds(rect, node) {
      let { left, right } = rect;
      for (let parent = node; parent && parent !== document.body; parent = parent.parentElement) {
        if (!/auto|scroll|hidden|clip/.test(getComputedStyle(parent).overflowX)) continue;
        const box = parent.getBoundingClientRect();
        left = Math.max(left, box.left + parent.clientLeft);
        right = Math.min(right, box.left + parent.clientLeft + parent.clientWidth);
      }
      return { left, right };
    }

    const elements = [];
    const text = [];
    for (const node of document.querySelectorAll("body *")) {
      if (node.closest(".sr-only")) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || getComputedStyle(node).visibility === "hidden") continue;
      const name = node.id ? `#${node.id}` : `${node.localName}${node.classList[0] ? `.${node.classList[0]}` : ""}`;
      const box = visibleInlineBounds(rect, node.parentElement);
      if (box.left < box.right && escapesViewport(box.left, box.right)) {
        elements.push({ name, left: box.left, right: box.right });
      }
      for (const child of node.childNodes) {
        if (child.nodeType !== Node.TEXT_NODE || !child.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(child);
        for (const line of range.getClientRects()) {
          const bounds = visibleInlineBounds(line, node);
          if (bounds.left < bounds.right && escapesViewport(bounds.left, bounds.right)) {
            text.push({ text: child.textContent.trim(), ...bounds });
          }
        }
      }
    }
    return { width, scrollWidth: root.scrollWidth, scrollX: window.scrollX, elements, text };
  });
}

async function expectFits(page, viewport, state) {
  const result = await measure(page);
  const context = `${engine} ${viewport}px, ${state}`;
  assert.equal(result.width, viewport, context);
  assert.ok(result.scrollWidth <= result.width, `${context}: ${JSON.stringify(result)}`);
  assert.equal(result.scrollX, 0, context);
  assert.deepEqual(result.elements, [], context);
  assert.deepEqual(result.text, [], context);
}

async function expectCannotScrollHorizontally(page) {
  const position = await page.evaluate(() => {
    window.scrollTo({ left: 2000, top: window.scrollY, behavior: "instant" });
    return { left: window.scrollX, visualLeft: window.visualViewport.offsetLeft };
  });
  assert.deepEqual(position, { left: 0, visualLeft: 0 });
}

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  });
}

async function capture(page, name, fullPage = false) {
  if (!output) return;
  await page.evaluate(async (full) => {
    const images = full ? Array.from(document.images) : [...document.images].filter((img) => {
      const rect = img.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < innerHeight;
    });
    for (const img of images) img.loading = "eager";
    await Promise.all(images.map((img) => img.decode()));
  }, fullPage);
  await page.screenshot({ path: join(output, name), fullPage, scale: "css", animations: "disabled" });
}

async function checkViewport(width, height) {
  const context = await newPhone(width, height);
  try {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await expectFits(page, width, "initial layout");
    await settle(page);
    await expectFits(page, width, "loaded fonts and finished animations");
    await expectCannotScrollHorizontally(page);
    await capture(page, `mobile-${width}.png`);
    if (width === 393) await capture(page, "iphone-16-full-page.png", true);

    const filterBar = page.locator(".filter-bar");
    for (const name of ["Pyjama Sets", "Nightdresses", "Loungewear", "Plus-Size Collection", "All Styles"]) {
      await filterBar.getByRole("button", { name, exact: true }).click();
      await expectFits(page, width, `filtered to ${name}`);
    }
    await expectCannotScrollHorizontally(page);

    const hamburger = page.getByRole("button", { name: "Open navigation" });
    if (await hamburger.isVisible()) {
      await hamburger.click();
      await expectFits(page, width, "opening mobile navigation");
      await settle(page);
      await expectFits(page, width, "mobile navigation open");
      await page.getByRole("button", { name: "Close dialog" }).click();
    } else {
      const collections = page.locator(".desktop-nav summary");
      await collections.click();
      await expectFits(page, width, "tablet navigation dropdown open");
      await page.keyboard.press("Escape");
    }
    await expectFits(page, width, "navigation closed");

    await page.getByRole("button", { name: "Search collection" }).click();
    await page.getByRole("searchbox").fill("pyjama");
    await expectFits(page, width, "search with results and clear button");
    await page.getByRole("button", { name: "Close dialog" }).click();
    await expectFits(page, width, "search closed");

    await page.getByRole("button", { name: "Quick view: Piped Pyjama Set", exact: true }).click();
    await expectFits(page, width, "quick view open");
    await page.getByRole("button", { name: "View full image" }).click();
    await expectFits(page, width, "lightbox open");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expectFits(page, width, "lightbox zoomed");
    await page.getByRole("button", { name: "Close full image" }).click();
    await expectFits(page, width, "lightbox closed");
    await page.getByRole("button", { name: "Close dialog" }).click();
    await expectFits(page, width, "quick view closed");
    await expectCannotScrollHorizontally(page);
    console.log(`${engine} ${width} × ${height}: no horizontal overflow in the page or overlays.`);
  } finally {
    await context.close();
  }
}

async function checkAsymmetricInsets() {
  const context = await newPhone(393, 852);
  try {
    const page = await context.newPage();
    await page.goto(url);
    await page.addStyleTag({
      content: ":root { --safe-left: 59px; --safe-right: 0px; -webkit-text-size-adjust: 150%; text-size-adjust: 150%; }",
    });
    await settle(page);
    await expectFits(page, 393, "left safe-area inset with 150% text");
    const frames = await page.locator(".frame").evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().left));
    assert.ok(frames.every((left) => left >= 58), `Frames enter the simulated left safe area: ${frames.join(", ")}`);
    console.log(`${engine} 393px: enlarged text and asymmetric safe area stay within bounds.`);
  } finally {
    await context.close();
  }
}

try {
  if (output) await mkdir(output, { recursive: true });
  for (const [width, height] of viewports) await checkViewport(width, height);
  await checkAsymmetricInsets();
} finally {
  await browser.close();
}
