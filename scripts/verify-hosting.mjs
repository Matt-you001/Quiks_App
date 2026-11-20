import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "web-hosting");
const appLinks = {
  children: {
    packageName: "com.quiks.mobile",
    fingerprints: ["7C:D4:83:7F:6D:DC:94:C9:B4:97:F2:33:6A:86:8B:04:6A:5E:A7:CD:10:AA:4F:4B:FD:B4:B1:9D:60:54:44:96"],
  },
  teens: {
    packageName: "com.quiks.teens",
    fingerprints: ["F1:99:EE:49:6C:A0:F8:EA:45:8C:F4:F7:E8:ED:2E:6E:ED:EB:D5:84:0F:42:77:7F:74:FB:66:B4:E4:36:CF:E2"],
  },
  uni: {
    packageName: "com.quiks.uni",
    fingerprints: [
      "D7:65:7F:3F:9A:7F:E8:6D:36:F6:7F:A0:5F:94:09:97:E0:74:AF:7A:6F:FD:14:2E:B4:8A:19:D6:F2:B8:11:76",
      "AA:A0:FA:E9:03:3E:42:5B:3E:BB:86:BF:4E:8B:91:BF:C1:F9:C7:AF:F8:F3:6F:EB:CA:E8:11:D6:3A:8E:0B:F1",
    ],
  },
};
const pages = ["", "login", "signup", "classroom", "classroom-activity", "classroom-result", "school", "school-enrol", "school-admin", "school-owner", "practice"];
for (const variant of ["children", "teens", "uni"]) {
  const base = join(root, variant);
  const jsDir = join(base, "expo", "static", "js", "web");
  const files = readdirSync(jsDir).filter(f => f.endsWith(".js"));
  const stableEntry = join(jsDir, "entry.js");
  assert.ok(existsSync(stableEntry), `${variant}: stable deep-link entry bundle`);
  assert.deepEqual(files, ["entry.js"], `${variant}: exactly one stable entry bundle`);
  const bundle = readFileSync(stableEntry, "utf8");
  assert.ok(bundle.replaceAll("\\", "").includes(`"APP_VARIANT":"${variant}"`), `${variant}: compiled variant configuration`);
  for (const marker of ["https://quiks-app.onrender.com", "/school/admin/classes/create", "/school/admin/results/list", "/school/owner/individual-licence", "Classes & records", "Open school class", "Issue individual licence", "Individual licences", "Toggle school menu", "subscriptionProfileLimit"]) {
    assert.ok(bundle.includes(marker), `${variant}: missing ${marker}`);
  }
  assert.ok(!bundle.includes("Collapse Menu") && !bundle.includes("Collapse menu"), `${variant}: obsolete labelled menu control`);
  assert.ok(!bundle.includes("https://quiks-openai-proxy.onrender.com"), `${variant}: obsolete backend URL`);
  if (appLinks[variant]) {
    const assetLinksFile = join(base, ".well-known", "assetlinks.json");
    const statements = JSON.parse(readFileSync(assetLinksFile, "utf8"));
    assert.equal(statements[0]?.target?.package_name, appLinks[variant].packageName, `${variant}: app-links package`);
    for (const fingerprint of appLinks[variant].fingerprints) {
      assert.ok(
        statements[0]?.target?.sha256_cert_fingerprints?.includes(fingerprint),
        `${variant}: Play signing fingerprint ${fingerprint}`
      );
    }
    assert.ok(readFileSync(join(base, ".htaccess"), "utf8").includes("application/json"), `${variant}: JSON MIME type`);
    assert.ok(readFileSync(join(base, ".htaccess"), "utf8").includes("X-Robots-Tag"), `${variant}: app routes excluded from search indexing`);
    assert.ok(existsSync(join(base, "robots.txt")), `${variant}: robots file`);
  }
  for (const route of pages) {
    const page = join(base, route, "index.html");
    const html = readFileSync(page, "utf8");
    assert.ok(html.includes(`name="quiks-variant" content="${variant}"`), `${page}: variant metadata`);
    assert.ok(html.includes('name="robots" content="noindex, follow"'), `${page}: private app route noindex`);
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
    assert.equal(scripts.filter(s => /(?:^|\/)entry\.js\?v=[a-f0-9]+$/i.test(s)).length, 1, `${page}: versioned current bundle`);
    assert.equal(scripts.filter(s => /entry-[^/]+\.js$/.test(s)).length, 0, `${page}: no stale hashed bundle reference`);
    const assets = [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g)].map(m => m[1]);
    for (const asset of assets) {
      if (/^(https?:|data:|\/\/)/.test(asset)) continue;
      const target = asset.startsWith("/") ? join(base, asset) : resolve(dirname(page), asset.split("?")[0]);
      assert.ok(existsSync(target) && statSync(target).isFile(), `${page}: missing ${asset}`);
    }
  }
  console.log(`${variant}: ${pages.length} pages checked; ${files.length} JS file; entry.js; backend correct; new classroom/results features present.`);
}

const parent = join(root, "parent");
const publicPages = ["index.html", "children.html", "teens.html", "advance.html", "schools.html", "pricing.html", "contact.html"];
for (const pageName of publicPages) {
  const html = readFileSync(join(parent, pageName), "utf8");
  assert.ok(html.includes('name="robots" content="index, follow"'), `${pageName}: indexable robots directive`);
  assert.ok(html.includes('rel="canonical"'), `${pageName}: canonical URL`);
  assert.ok(html.includes('property="og:title"'), `${pageName}: Open Graph title`);
  assert.ok(html.includes('name="twitter:card"'), `${pageName}: social card metadata`);
  assert.equal((html.match(/<!-- quiks-seo:start -->/g) ?? []).length, 1, `${pageName}: one managed SEO block`);
}
for (const pageName of ["index.html", "children.html", "teens.html", "advance.html", "schools.html"]) {
  const html = readFileSync(join(parent, pageName), "utf8");
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length, 1, `${pageName}: structured data block`);
  assert.doesNotThrow(() => JSON.parse(blocks[0][1]), `${pageName}: valid structured data JSON`);
}
const robots = readFileSync(join(parent, "robots.txt"), "utf8");
assert.ok(robots.includes("Sitemap: https://quiks.site/sitemap.xml"), "parent: sitemap advertised in robots.txt");
const parentHome = readFileSync(join(parent, "index.html"), "utf8");
assert.ok(parentHome.includes('<a href="./pricing.html?audience=schools">School Subscription</a>'), "parent: direct School subscription navigation");
for (const hostname of ["children", "teens", "advance"]) {
  assert.ok(parentHome.includes(`href="https://${hostname}.quiks.site"`), `parent: direct ${hostname} app navigation`);
}
const sitemap = readFileSync(join(parent, "sitemap.xml"), "utf8");
for (const pageName of publicPages) {
  const suffix = pageName === "index.html" ? "" : pageName;
  assert.ok(sitemap.includes(`<loc>https://quiks.site/${suffix}</loc>`), `${pageName}: included in sitemap`);
}
assert.ok(existsSync(join(parent, "quiks-social-preview.png")), "parent: social preview image");
const parentHtaccess = readFileSync(join(parent, ".htaccess"), "utf8");
assert.ok(parentHtaccess.includes("^www\\.quiks\\.site$"), "parent: www redirect rule");
assert.ok(parentHtaccess.includes("^index\\.html$"), "parent: index.html redirect rule");
for (const hostname of ["children", "teens", "advance"]) {
  assert.ok(
    parentHtaccess.includes(`RewriteRule ^${hostname}(?:/(.*))?$ https://${hostname}.quiks.site/$1 [R=301,L,NE]`),
    `parent: legacy /${hostname}/ app copy redirects to its canonical subdomain`
  );
}
console.log(`${publicPages.length} public SEO pages checked; crawl files, canonicals, structured data and redirects present.`);
