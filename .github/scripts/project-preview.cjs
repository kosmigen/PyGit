const { chromium } = require("playwright-core");
const { setTimeout: delay } = require("node:timers/promises");

const homepage = "https://kosmigen.github.io/PyGit/";

async function capture(page, expected, output) {
  // Branch-based Pages builds run independently of this workflow.
  const deadline = Date.now() + 8 * 60_000;
  while (true) {
    const url = homepage + "?preview=" + Date.now();
    const response = await page.goto(url, { waitUntil: "domcontentloaded" });
    const revision = await page.locator('meta[name="pygit-revision"]').evaluateAll(
      tags => tags[0]?.content
    );
    if (response.ok() && revision && (!expected || revision === expected)) {
      console.log("Published revision:", revision);
      break;
    }
    if (Date.now() >= deadline) throw new Error("Timed out waiting for the Pages deployment");
    console.log("Waiting for Pages, currently serving", revision || response.status());
    await delay(10_000);
  }

  await page.waitForLoadState("load");
  await page.locator("body.home #content h1").waitFor({ state: "visible" });
  // Playwright locators also reach the series card's open shadow root.
  await page.locator("img").evaluateAll(images => Promise.all(images.map(image => {
    image.loading = "eager";
    return image.decode();
  })));
  await page.evaluate(async () => {
    await document.fonts.ready;
    if ([...document.fonts].some(font => font.status === "error")) throw new Error("Font failed to load");
  });
  const styled = await page.locator('link[rel="stylesheet"]').evaluateAll(
    links => links.length > 0 && links.every(link => link.sheet)
  );
  if (!styled) throw new Error("Incomplete homepage styles");
  await page.screenshot({ path: output, type: "jpeg", quality: 90, animations: "disabled" });
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 750 },
      reducedMotion: "reduce",
      colorScheme: "light",
    });
    // Give unchanged asset paths a fresh cache key, including CSS-only releases.
    await page.route(homepage + "assets/**", route => {
      const url = new URL(route.request().url());
      url.searchParams.set("preview", String(Date.now()));
      return route.continue({ url: url.href });
    });
    await capture(page, process.env.EXPECTED_REVISION, process.argv[2]);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
