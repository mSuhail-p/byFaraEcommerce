import assert from "node:assert/strict";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const url = process.env.PREVIEW_URL ?? "http://127.0.0.1:3000";
const screenshots = "screenshots";
const viewports = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 412, height: 924 },
  { width: 430, height: 932 },
];
const forbiddenText = /wholesalePrice|DOZEN PRICE|\bAED\s*\d|catalogue-source\.json/i;
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
const context = await browser.newContext({ reducedMotion: "reduce" });
const page = await context.newPage();
const pageErrors = [];
const failedAssets = [];
function trackPage(target) {
  target.on("pageerror", (error) => pageErrors.push(error.message));
  target.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  target.on("response", (response) => {
    if (response.status() >= 400 && ["image", "stylesheet", "font", "script"].includes(response.request().resourceType())) {
      failedAssets.push(`${response.status()} ${response.url()}`);
    }
  });
}
trackPage(page);

async function screenshot(name, fullPage = false, target = page, section) {
  await target.evaluate(async () => {
    await document.fonts.ready;
    const images = Array.from(document.images);
    for (const image of images) image.loading = "eager";
    await Promise.all(images.map((image) => image.decode()));
  });
  const path = join(screenshots, name);
  if (section) await target.locator(section).screenshot({ path });
  else await target.screenshot({ path, fullPage });
}

async function expectStyleCount(count) {
  assert.equal(await page.locator("#product-grid > li").count(), count);
}

async function inspectPhoto(image, { landscape = false } = {}) {
  const geometry = await image.evaluate(async (img, landscapeFixture) => {
    if (landscapeFixture) {
      img.removeAttribute("srcset");
      img.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><rect width="900" height="500" fill="#d6c4b3"/></svg>');
      img.setAttribute("width", "900");
      img.setAttribute("height", "500");
      img.parentElement.style.setProperty("--photo-ratio", "1.8");
    }
    await img.decode();
    const frame = img.getBoundingClientRect();
    const stage = img.parentElement.getBoundingClientRect();
    const curtain = img.closest("dialog").getBoundingClientRect();
    const controls = [...img.closest("dialog").querySelectorAll(".gallery-controls, .image-expand, .overlay-close, .image-preview-controls")]
      .map((control) => control.getBoundingClientRect());
    const scale = Math.min(frame.width / img.naturalWidth, frame.height / img.naturalHeight);
    const width = img.naturalWidth * scale;
    const height = img.naturalHeight * scale;
    return {
      fit: getComputedStyle(img).objectFit,
      position: getComputedStyle(img).objectPosition,
      sourceRatio: Number(img.getAttribute("width")) / Number(img.getAttribute("height")),
      source: img.currentSrc,
      displayedRatio: width / height,
      photoLeft: frame.left + (frame.width - width) / 2,
      photoRight: frame.right - (frame.width - width) / 2,
      photoTop: frame.top + (frame.height - height) / 2,
      photoBottom: frame.bottom - (frame.height - height) / 2,
      stage: stage.toJSON(),
      curtain: curtain.toJSON(),
      controls: controls.map((control) => control.toJSON()),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      bodyOverflow: getComputedStyle(document.body).overflowY,
    };
  }, landscape);
  const { fit, position, sourceRatio, displayedRatio, photoLeft, photoRight, photoTop, photoBottom, stage, curtain, controls, viewportWidth, viewportHeight, bodyOverflow } = geometry;
  assert.equal(fit, "contain");
  assert.equal(position, "50% 50%");
  if (!landscape) assert.match(new URL(geometry.source).searchParams.get("url") ?? new URL(geometry.source).pathname, /^\/images\/products\//);
  assert.ok(Math.abs(sourceRatio - displayedRatio) < 0.01, JSON.stringify(geometry));
  assert.ok(photoLeft >= stage.left - 1 && photoRight <= stage.right + 1, JSON.stringify(geometry));
  assert.ok(photoTop >= stage.top - 1 && photoBottom <= stage.bottom + 1, JSON.stringify(geometry));
  assert.ok(photoLeft >= -1 && photoRight <= viewportWidth + 1 && photoTop >= -1 && photoBottom <= viewportHeight + 1, JSON.stringify(geometry));
  assert.ok(photoTop >= curtain.top - 1 && photoBottom <= curtain.bottom + 1, JSON.stringify(geometry));
  for (const box of controls.filter((control) => control.width > 0 && control.height > 0)) {
    assert.ok(photoRight <= box.left + 1 || photoLeft >= box.right - 1 || photoBottom <= box.top + 1 || photoTop >= box.bottom - 1, JSON.stringify(geometry));
  }
  assert.ok(curtain.left >= -1 && curtain.right <= viewportWidth + 1 && curtain.top >= -1 && curtain.bottom <= viewportHeight + 1, JSON.stringify(geometry));
  assert.equal(bodyOverflow, "hidden");
}

async function inspectProductGalleries(width, height) {
  await page.setViewportSize({ width, height });
  await page.goto(url);
  await page.getByRole("button", { name: "View all 16 styles" }).click();
  const cards = page.locator("#product-grid .style-card");
  let photos = 0;
  for (let p = 0; p < await cards.count(); p++) {
    const card = cards.nth(p);
    const name = (await card.getAttribute("aria-label")).replace("Quick view: ", "");
    await card.click();
    const detail = page.getByRole("dialog", { name, exact: true });
    await detail.waitFor();
    assert.equal(await detail.evaluate((node) => {
      const body = node.querySelector(".quick-view-body");
      return body.scrollWidth <= body.clientWidth + 1;
    }), true, `Modal horizontal overflow for ${name} at ${width}px`);
    const image = detail.locator(".gallery-photo img");
    await inspectPhoto(image);
    photos++;
    if (width === 1440 && name === "Weekend Nightdress") {
      await screenshot("desktop-quick-view.png");
    }
    if (width === 390 && name === "Piped Pyjama Set") {
      await screenshot("mobile-quick-view.png");
    }
    const thumbnails = detail.locator(".gallery-thumbnail");
    const initial = await thumbnails.evaluateAll((nodes) => nodes.findIndex((node) => node.getAttribute("aria-pressed") === "true"));
    for (let i = 0; i < await thumbnails.count(); i++) {
      if (i === initial) continue;
      await thumbnails.nth(i).click();
      assert.equal(await thumbnails.nth(i).getAttribute("aria-pressed"), "true");
      await inspectPhoto(image);
      photos++;
    }
    if (width === 1440) {
      const imageCount = Math.max(1, await thumbnails.count());
      await detail.getByRole("button", { name: "View full image" }).click();
      const gallery = page.getByRole("dialog", { name: `Full image · ${name}` });
      await gallery.waitFor();
      for (let i = 0; i < imageCount; i++) {
        await inspectPhoto(gallery.locator(".image-preview-canvas img"));
        if (await gallery.getByRole("button", { name: "Next photo" }).count()) {
          await gallery.getByRole("button", { name: "Next photo" }).click();
        }
      }
      await page.keyboard.press("Escape");
      await detail.waitFor();
    }
    await page.keyboard.press("Escape");
    await detail.waitFor({ state: "hidden" });
    assert.ok(await card.evaluate((element) => element === document.activeElement));
  }
  assert.equal(await cards.count(), 16);
  assert.equal(photos, 36);
  console.log(`All 16 quick views and 36 photos passed containment at ${width} × ${height}${width === 1440 ? ", including all full-screen images" : ""}.`);
}

async function expectRows(target, expected) {
  const rows = await target.locator("#product-grid > li").evaluateAll((cards) => {
    const counts = new Map();
    for (const card of cards) {
      const top = Math.round(card.getBoundingClientRect().top);
      counts.set(top, (counts.get(top) ?? 0) + 1);
    }
    return [...counts.values()];
  });
  assert.deepEqual(rows, expected);
}

async function inspectCardGrid(target, selector, expectedCount) {
  const cards = await target.locator(selector).evaluateAll(async (items) => {
    return Promise.all(items.map(async (item) => {
      const frame = item.querySelector(".card-photo");
      const image = frame.querySelector("img");
      const title = item.querySelector(".style-name, .category-label");
      image.loading = "eager";
      await image.decode();
      const bounds = frame.getBoundingClientRect();
      const { objectFit: fit, objectPosition: position } = getComputedStyle(image);
      return {
        top: bounds.top,
        width: bounds.width,
        height: bounds.height,
        titleTop: title.getBoundingClientRect().top,
        fit,
        position,
        name: title.textContent,
        configuredFit: frame.dataset.fit,
      };
    }));
  });
  assert.equal(cards.length, expectedCount);
  const rows = new Map();
  for (const card of cards) {
    assert.ok(Math.abs(card.width - card.height * 0.75) <= 1, JSON.stringify(card));
    assert.ok(Math.abs(card.height - cards[0].height) <= 1, JSON.stringify(card));
    assert.equal(card.fit, card.configuredFit);
    const previous = rows.get(card.top);
    if (previous !== undefined) assert.ok(Math.abs(card.titleTop - previous) <= 1, JSON.stringify(card));
    else rows.set(card.top, card.titleTop);
  }
  if (expectedCount === 16) {
    assert.equal(cards.filter((card) => card.fit === "contain").length, 4);
    assert.ok(new Set(cards.filter((card) => card.fit === "cover").map((card) => card.position)).size > 3);
  }
}

async function expectCollectionHeading(target) {
  await target.waitForFunction(() => {
    const header = document.querySelector(".site-header").getBoundingClientRect();
    const section = document.querySelector("#collection").getBoundingClientRect();
    const heading = document.querySelector("#collection-title").getBoundingClientRect();
    return location.hash === "#collection" && section.top >= header.bottom
      && heading.top > header.bottom && heading.bottom <= window.innerHeight;
  }, undefined, { timeout: 4000 });
}

async function inspectCollections(target, device) {
  await inspectCardGrid(target, ".category-card", 4);
  const filters = target.locator(".filter-bar");
  for (const [name, slug, count] of [
    ["All Styles", "all-styles", 16],
    ["Pyjama Sets", "pyjama-sets", 5],
    ["Nightdresses", "nightdresses", 4],
    ["Loungewear", "loungewear", 4],
    ["Plus-Size Collection", "plus-size", 3],
  ]) {
    await filters.getByRole("button", { name, exact: true }).click();
    await inspectCardGrid(target, "#product-grid .style-card", count);
    await screenshot(`collections/${device}-${slug}.png`, false, target, "#product-grid");
  }
  console.log(`All five ${device} collection grids passed image ratio, fit, loading and title alignment checks.`);
}

async function expectTouchTarget(locator) {
  const rect = await locator.boundingBox();
  assert.ok(rect && rect.width >= 44 && rect.height >= 44, "Touch target is smaller than 44 × 44 CSS pixels.");
}

async function touchGesture(client, sequences) {
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: sequences[0] });
  for (const points of sequences.slice(1)) {
    await new Promise((resolve) => setTimeout(resolve, 35));
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points });
  }
  await new Promise((resolve) => setTimeout(resolve, 35));
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await new Promise((resolve) => setTimeout(resolve, 50));
}

async function scanBuildTree(directory) {
  const files = await readdir(directory, { withFileTypes: true });
  for (const file of files) {
    const path = join(directory, file.name);
    if (file.isDirectory()) {
      await scanBuildTree(path);
    } else {
      assert.doesNotMatch(file.name, /\.pdf$|catalogue-source\.json/i);
      if (/\.(html|json|js|css|rsc|txt)$/.test(file.name)) {
        assert.doesNotMatch(await readFile(path, "utf8"), forbiddenText, path);
      }
    }
  }
}

try {
  await mkdir(join(screenshots, "collections"), { recursive: true });
  for (const { width, height } of viewports) {
    await page.setViewportSize({ width, height });
    const response = await page.goto(url);
    assert.equal(response.status(), 200);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(() => {
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
      const productRows = [...document.querySelectorAll(".style-card .card-photo")].map((image) => image.getBoundingClientRect());
      return {
        width: document.documentElement.scrollWidth,
        title: rect("h1"),
        logo: rect(".header-logo"),
        heroPhoto: rect(".hero-main-photo"),
        heroAction: rect(".hero .button"),
        firstRowTop: productRows[0].top,
        secondCardTop: productRows[1].top,
      };
    });
    assert.equal(layout.width, width, `Horizontal overflow at ${width}px`);
    assert.equal(layout.firstRowTop, layout.secondCardTop, `Product images misaligned at ${width}px`);
    for (const bounds of [layout.title, layout.logo, layout.heroPhoto]) {
      assert.ok(bounds.left >= 0 && bounds.right <= width && bounds.width > 0, `Element clipped at ${width}px`);
    }
    assert.ok(layout.heroPhoto.bottom <= height && layout.heroAction.bottom <= height, `Hero clipped vertically at ${width} × ${height}`);
    const mobile = width <= 700;
    assert.equal(await page.getByRole("button", { name: "Open navigation" }).isVisible(), mobile);
    assert.equal(await page.getByRole("navigation", { name: "Main navigation", exact: true }).isVisible(), !mobile);
    if (mobile) {
      await expectTouchTarget(page.getByRole("button", { name: "Open navigation" }));
      await expectTouchTarget(page.getByRole("button", { name: "Search collection" }));
      await expectTouchTarget(page.getByRole("link", { name: "Explore Collection", exact: true }).first());
      const font = await page.locator(".style-name").first().evaluate((item) => parseFloat(getComputedStyle(item).fontSize));
      assert.ok(font >= 22);
    } else {
      const header = await page.locator(".site-header").boundingBox();
      const nav = await page.locator(".desktop-nav").boundingBox();
      assert.ok(header.height >= 72 && header.height <= 80);
      assert.ok(layout.logo.left < nav.x && Math.abs(nav.x + nav.width / 2 - width / 2) <= 1);
    }
    if (width === 1366) await screenshot("desktop-homepage.png");
    if (width === 1440) await screenshot("desktop-1440.png", true);
    if (width === 390) {
      await screenshot("mobile-homepage.png");
      await screenshot("mobile-390.png", true);
    }
    assert.equal(await page.locator("nextjs-portal").count(), 0);
    if (width !== 1440 && width !== 390) {
      await page.getByRole("button", { name: "Quick view: Piped Pyjama Set", exact: true }).click();
      const detail = page.getByRole("dialog", { name: "Piped Pyjama Set", exact: true });
      await detail.waitFor();
      await inspectPhoto(detail.locator(".gallery-photo img"));
      await page.keyboard.press("Escape");
      await detail.waitFor({ state: "hidden" });
    }
    console.log(`Responsive layout passed at ${width} × ${height}.`);
  }

  await inspectProductGalleries(1440, 900);
  await inspectProductGalleries(390, 844);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  await page.getByRole("link", { name: "Explore Collection", exact: true }).first().click();
  await expectCollectionHeading(page);
  await expectStyleCount(8);
  await page.getByRole("button", { name: "View all 16 styles" }).click();
  await expectStyleCount(16);
  assert.ok(await page.locator(".style-card").nth(8).evaluate((element) => element === document.activeElement));
  await expectRows(page, [4, 4, 4, 4]);
  await inspectCollections(page, "desktop");
  for (const [name, count, rows] of [
    ["Pyjama Sets", 5, [3, 2]],
    ["Nightdresses", 4, [4]],
    ["Loungewear", 4, [4]],
    ["Plus-Size Collection", 3, [3]],
  ]) {
    await page.locator(".category-grid").getByRole("link", { name, exact: true }).click();
    await expectStyleCount(count);
    await expectRows(page, rows);
    await expectCollectionHeading(page);
  }
  await page.locator(".filter-bar").getByRole("button", { name: "Pyjama Sets", exact: true }).click();
  await screenshot("desktop-product-grid.png", false, page, "#product-grid");

  await page.getByRole("button", { name: "Nightdresses", exact: true }).click();
  await expectStyleCount(4);
  assert.equal(await page.getByRole("button", { name: "Nightdresses", exact: true }).getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "Quick view: Weekend Nightdress", exact: true }).click();
  const featured = page.getByRole("dialog", { name: "Weekend Nightdress" });
  const sage = featured.getByRole("button", { name: "Sage Green", exact: true });
  await sage.click();
  assert.equal(await sage.getAttribute("aria-pressed"), "true");
  assert.match(await featured.locator(".gallery-photo img").getAttribute("alt"), /Sage green/i);
  const expand = featured.getByRole("button", { name: "View full image" });
  await expand.click();
  const preview = page.getByRole("dialog", { name: /Full image.*Weekend Nightdress/ });
  await preview.waitFor();
  const desktopCanvas = preview.locator(".image-preview-canvas");
  await inspectPhoto(desktopCanvas.locator("img"));
  assert.equal(await page.locator("dialog[open]").count(), 1);
  await preview.getByRole("button", { name: "Previous photo" }).click();
  await screenshot("desktop-lightbox.png");
  await preview.getByRole("button", { name: "Next photo" }).click();
  const desktopStage = await desktopCanvas.boundingBox();
  const x = desktopStage.x + desktopStage.width / 2;
  const y = desktopStage.y + desktopStage.height / 2;
  await page.mouse.click(x, y);
  assert.equal(await desktopCanvas.getAttribute("data-zoomed"), "true");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y + 65, { steps: 4 });
  await page.mouse.up();
  assert.ok(await desktopCanvas.evaluate((element) => parseFloat(element.style.getPropertyValue("--photo-y")) > 0));
  await page.keyboard.press("ArrowRight");
  assert.equal(await desktopCanvas.getAttribute("data-zoomed"), "false");
  assert.match(await desktopCanvas.locator("img").getAttribute("alt"), /Warm beige/i);
  await page.keyboard.press("Escape");
  await preview.waitFor({ state: "hidden" });
  assert.ok(await featured.isVisible());
  assert.ok(await expand.evaluate((element) => element === document.activeElement));
  assert.match(await featured.locator(".gallery-photo img").getAttribute("alt"), /Sage green/i);
  await inspectPhoto(featured.locator(".gallery-photo img"), { landscape: true });
  await page.keyboard.press("Escape");
  await featured.waitFor({ state: "hidden" });
  await page.locator(".category-grid").getByRole("link", { name: "Plus-Size Collection" }).click();
  await expectStyleCount(3);

  const card = page.locator(".style-card").filter({ hasText: "Garnet Pyjama Set" });
  await card.focus();
  await page.keyboard.press("Enter");
  const detail = page.getByRole("dialog", { name: "Garnet Pyjama Set" });
  await detail.waitFor();
  for (const size of ["3XL", "4XL", "5XL"]) {
    assert.ok(await detail.getByText(size, { exact: true }).isVisible());
  }
  await detail.getByRole("button", { name: "Next photo" }).click();
  assert.equal(await detail.getByRole("status").textContent(), "2 / 3");
  await detail.getByRole("button", { name: "Previous photo" }).click();
  await detail.getByRole("button", { name: "Previous photo" }).click();
  assert.equal(await detail.getByRole("status").textContent(), "3 / 3");
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });
  assert.ok(await card.evaluate((element) => element === document.activeElement));

  const menu = page.locator(".desktop-nav");
  for (const [name, count] of [["Pyjama Sets", 5], ["Nightdresses", 4], ["Loungewear", 4], ["Plus-Size Collection", 3]]) {
    await menu.locator("summary").click();
    await menu.getByRole("link", { name, exact: true }).click();
    await expectStyleCount(count);
    await expectCollectionHeading(page);
    assert.equal(await menu.locator("details").getAttribute("open"), null);
  }
  await menu.locator("summary").focus();
  await page.keyboard.press("Enter");
  assert.equal(await menu.locator("details").getAttribute("open"), "");
  await page.keyboard.press("Escape");
  assert.equal(await menu.locator("details").getAttribute("open"), null);
  await menu.getByRole("link", { name: "All Styles", exact: true }).click();
  await expectStyleCount(16);
  await expectCollectionHeading(page);
  await menu.getByRole("link", { name: "Home", exact: true }).click();
  assert.ok(page.url().endsWith("#home"));
  await menu.getByRole("link", { name: "About", exact: true }).click();
  assert.ok(page.url().endsWith("#about"));
  await page.locator("#about").getByRole("button", { name: "Quick view: Peach Morning Lounge Set" }).click();
  const highlight = page.getByRole("dialog", { name: "Peach Morning Lounge Set" });
  await highlight.waitFor();
  await highlight.getByRole("button", { name: "Close dialog" }).click();
  await highlight.waitFor({ state: "hidden" });
  const footer = page.getByRole("navigation", { name: "Footer collections" });
  for (const [name, count] of [["Pyjama Sets", 5], ["Nightdresses", 4], ["Loungewear", 4], ["Plus-Size Collection", 3]]) {
    await footer.getByRole("link", { name, exact: true }).click();
    await expectStyleCount(count);
    await expectCollectionHeading(page);
  }
  const footerNav = page.getByRole("navigation", { name: "Footer navigation" });
  await footerNav.getByRole("link", { name: "About" }).click();
  assert.ok(page.url().endsWith("#about"));
  await footerNav.getByRole("link", { name: "Home" }).click();
  assert.ok(page.url().endsWith("#home"));
  await page.locator(".header-logo").click();
  assert.ok(page.url().endsWith("#home"));

  await page.getByRole("button", { name: "Search collection" }).click();
  const search = page.getByRole("dialog", { name: "Find a style" });
  await search.waitFor();
  const query = search.getByRole("searchbox");
  assert.ok(await query.evaluate((element) => element === document.activeElement));
  await query.fill("xz-no-match");
  assert.ok(await search.getByText("0 styles found", { exact: true }).isVisible());
  await query.fill("40-1");
  assert.ok(await search.getByText("1 style found", { exact: true }).isVisible());
  await search.getByRole("button", { name: /Garnet Pyjama Set/ }).click();
  await detail.waitFor();
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });

  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  const mobile = await phone.newPage();
  trackPage(mobile);
  const touch = await phone.newCDPSession(mobile);
  await mobile.goto(url);
  const openMenu = mobile.getByRole("button", { name: "Open navigation" });
  await openMenu.tap();
  const drawer = mobile.getByRole("dialog", { name: "Main navigation" });
  await drawer.waitFor();
  await screenshot("mobile-navigation.png", false, mobile);
  await expectTouchTarget(drawer.getByRole("button", { name: "Close dialog" }));
  for (const name of ["Home", "All Styles", "About", "Pyjama Sets", "Nightdresses", "Loungewear", "Plus-Size Collection"]) {
    await expectTouchTarget(drawer.getByRole("link", { name, exact: true }));
  }
  await drawer.getByRole("link", { name: "All Styles", exact: true }).tap();
  await drawer.waitFor({ state: "hidden" });
  await expectCollectionHeading(mobile);
  assert.equal(await mobile.locator("#product-grid > li").count(), 16);
  await inspectCollections(mobile, "mobile");
  await openMenu.tap();
  await drawer.getByRole("link", { name: "Pyjama Sets", exact: true }).tap();
  await drawer.waitFor({ state: "hidden" });
  await expectCollectionHeading(mobile);
  await expectRows(mobile, [2, 2, 1]);
  const centered = await mobile.locator("#product-grid > li").last().boundingBox();
  assert.ok(Math.abs(centered.x + centered.width / 2 - 195) <= 1);
  await screenshot("mobile-product-grid.png", false, mobile, "#product-grid");

  await mobile.getByRole("button", { name: "Quick view: Piped Pyjama Set" }).tap();
  const mobileDetail = mobile.getByRole("dialog", { name: "Piped Pyjama Set" });
  await mobileDetail.waitFor();
  await expectTouchTarget(mobileDetail.getByRole("button", { name: "Close dialog" }));
  const quickCanvas = mobileDetail.locator(".gallery-photo");
  const stage = await quickCanvas.boundingBox();
  const quickPoint = (factor) => [{ x: Math.round(stage.x + stage.width * factor), y: Math.round(stage.y + stage.height / 2), id: 1 }];
  await touchGesture(touch, [quickPoint(0.86), quickPoint(0.55), quickPoint(0.16)]);
  assert.equal(await mobileDetail.getByRole("status").textContent(), "2 / 3");
  const originalScroll = await mobile.evaluate(() => window.scrollY);
  await mobileDetail.getByRole("button", { name: "View full image" }).tap();
  const mobilePreview = mobile.getByRole("dialog", { name: /Full image.*Piped Pyjama Set/ });
  await mobilePreview.waitFor();
  const touchCanvas = mobilePreview.locator(".image-preview-canvas");
  await inspectPhoto(touchCanvas.locator("img"));
  await screenshot("mobile-lightbox.png", false, mobile);
  await expectTouchTarget(mobilePreview.getByRole("button", { name: "Close full image" }));
  const phoneStage = await touchCanvas.boundingBox();
  const screenX = Math.round(phoneStage.x + phoneStage.width / 2);
  const screenY = Math.round(phoneStage.y + phoneStage.height / 2);
  const finger = (x, y, id = 1) => ({ x, y, id });
  await touchGesture(touch, [[finger(screenX + 100, screenY)], [finger(screenX + 30, screenY)], [finger(screenX - 100, screenY)]]);
  assert.equal(await mobilePreview.getByRole("status").textContent(), "3 / 3");
  await touchGesture(touch, [[finger(screenX, screenY)]]);
  await touchGesture(touch, [[finger(screenX, screenY)]]);
  assert.equal(await touchCanvas.getAttribute("data-zoomed"), "true");
  await mobilePreview.getByRole("button", { name: "Zoom out" }).tap();
  assert.equal(await touchCanvas.getAttribute("data-zoomed"), "false");
  await touchGesture(touch, [
    [finger(screenX - 24, screenY), finger(screenX + 24, screenY, 2)],
    [finger(screenX - 50, screenY), finger(screenX + 50, screenY, 2)],
    [finger(screenX - 82, screenY), finger(screenX + 82, screenY, 2)],
  ]);
  assert.equal(await touchCanvas.getAttribute("data-zoomed"), "true");
  await touchCanvas.locator("img").evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  await mobilePreview.getByRole("button", { name: "Close full image" }).tap();
  await mobilePreview.waitFor({ state: "hidden" });
  assert.equal(await mobileDetail.getByRole("status").textContent(), "2 / 3");
  assert.equal(await mobile.evaluate(() => window.scrollY), originalScroll);
  await mobileDetail.getByRole("button", { name: "Close dialog" }).tap();
  await mobileDetail.waitFor({ state: "hidden" });

  const openSearch = mobile.getByRole("button", { name: "Search collection" });
  await openSearch.tap();
  const mobileSearch = mobile.getByRole("dialog", { name: "Find a style" });
  const mobileInput = mobileSearch.getByRole("searchbox");
  assert.ok(await mobileSearch.getByText("Featured styles", { exact: true }).isVisible());
  assert.ok(await mobileInput.evaluate((element) => parseFloat(getComputedStyle(element).fontSize) >= 16));
  await expectTouchTarget(mobileInput);
  await mobileInput.fill("nightdress");
  await screenshot("mobile-search.png", false, mobile);
  const resultPhoto = await mobileSearch.locator(".search-photo").first().boundingBox();
  assert.ok(resultPhoto.width >= 65 && resultPhoto.height >= 75);
  await mobile.setViewportSize({ width: 390, height: 460 });
  const closeSearch = mobileSearch.getByRole("button", { name: "Close dialog" });
  await expectTouchTarget(closeSearch);
  assert.ok(await closeSearch.evaluate((element) => element.getBoundingClientRect().bottom <= window.visualViewport.height));
  await mobileInput.fill("xz-no-match");
  assert.ok(await mobileSearch.getByText("0 styles found", { exact: true }).isVisible());
  await mobileSearch.getByRole("button", { name: "Clear search" }).tap();
  assert.equal(await mobileInput.inputValue(), "");
  await closeSearch.tap();
  await mobileSearch.waitFor({ state: "hidden" });

  await mobile.setViewportSize({ width: 375, height: 660 });
  await mobile.goto(url);
  await mobile.locator(".filter-bar").getByRole("button", { name: "Nightdresses", exact: true }).tap();
  await mobile.getByRole("button", { name: "Quick view: Weekend Nightdress", exact: true }).tap();
  const compact = mobile.getByRole("dialog", { name: "Weekend Nightdress" });
  const quickBody = compact.locator(".quick-view-body");
  const scrollBefore = await quickBody.evaluate((element) => { element.scrollTop = 42; return element.scrollTop; });
  assert.ok(scrollBefore > 0, "The compact quick-view scenario must have internal scroll.");
  const compactExpand = compact.getByRole("button", { name: "View full image" });
  await compactExpand.tap();
  await mobile.getByRole("button", { name: "Close full image" }).tap();
  await compact.waitFor();
  assert.equal(await quickBody.evaluate((element) => element.scrollTop), scrollBefore);
  assert.ok(await compactExpand.evaluate((element) => element === document.activeElement));
  await compact.getByRole("button", { name: "Close dialog" }).tap();
  await compact.waitFor({ state: "hidden" });
  assert.equal(await mobile.evaluate(() => getComputedStyle(document.body).overflowY), "visible");
  console.log("Navigation, filters, search, card layouts, focus restoration, scroll restoration, keyboard, mouse pan, touch swipe, double-tap and pinch passed.");

  assert.doesNotMatch(await (await page.request.get(url)).text(), forbiddenText);
  for (const route of [
    "/catalogue-source.json",
    "/private/catalogue-source.json",
    "/DOC-20261111-WA0002_261130_200936.pdf",
    "/_next/image?url=%2Fprivate%2Fcatalogue-source.json&w=640&q=75",
  ]) {
    const response = await page.request.get(new URL(route, url).href);
    assert.ok([400, 404].includes(response.status()), `Unexpected public response for ${route}`);
  }
  await scanBuildTree("public");
  await scanBuildTree(".next/static");
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(failedAssets, []);
  console.log("Public routes and browser assets passed the catalogue privacy check.");
} finally {
  await browser.close();
}
