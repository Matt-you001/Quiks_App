import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const variants = ["children", "teens", "uni"];
const root = process.cwd();
const sourceRoot = join(root, "web-builds");
const targetRoot = join(root, "web-hosting");
const assetRoot = join(root, "assets", "images");
const variantWebAssets = {
  children: {
    title: "Quiks Children",
    svgLogo: "quiks-children-logo.svg",
    faviconPng: "quiks-children-playstore-icon-512.png",
  },
  teens: {
    title: "Quiks Teens",
    svgLogo: "quiks-teens-logo.svg",
    faviconPng: "quiks-teens-playstore-icon-512.png",
  },
  uni: {
    title: "Quiks Advance",
    svgLogo: "quiks-uni-logo.svg",
    faviconPng: "quiks-uni-playstore-icon-512.png",
  },
};

const variantSeo = {
  children: {
    description: "Quiks Children is a guided learning app for younger learners, with subject practice, progress tracking and AI-supported study tools.",
  },
  teens: {
    description: "Quiks Teens supports secondary-school study with quizzes, topic practice, competitions, classroom activities and progress tracking.",
  },
  uni: {
    description: "Quiks Advance provides focused practice, lesson support and academic tools for tertiary and university learners.",
  },
};

const androidAppLinks = {
  children: {
    packageName: "com.quiks.mobile",
    sha256CertFingerprints: [
      "7C:D4:83:7F:6D:DC:94:C9:B4:97:F2:33:6A:86:8B:04:6A:5E:A7:CD:10:AA:4F:4B:FD:B4:B1:9D:60:54:44:96",
    ],
  },
  teens: {
    packageName: "com.quiks.teens",
    sha256CertFingerprints: [
      "F1:99:EE:49:6C:A0:F8:EA:45:8C:F4:F7:E8:ED:2E:6E:ED:EB:D5:84:0F:42:77:7F:74:FB:66:B4:E4:36:CF:E2",
    ],
  },
  uni: {
    packageName: "com.quiks.uni",
    sha256CertFingerprints: [
      "D7:65:7F:3F:9A:7F:E8:6D:36:F6:7F:A0:5F:94:09:97:E0:74:AF:7A:6F:FD:14:2E:B4:8A:19:D6:F2:B8:11:76",
      "AA:A0:FA:E9:03:3E:42:5B:3E:BB:86:BF:4E:8B:91:BF:C1:F9:C7:AF:F8:F3:6F:EB:CA:E8:11:D6:3A:8E:0B:F1",
    ],
  },
};

const jsonMimeHtaccess = `<IfModule mod_mime.c>
  AddType application/json .json
</IfModule>
<IfModule mod_headers.c>
  Header set X-Robots-Tag "noindex, follow"
  <Files "entry.js">
    Header set Cache-Control "no-store, no-cache, must-revalidate, max-age=0"
    Header set Pragma "no-cache"
    Header set Expires "0"
  </Files>
</IfModule>
`;

const variantRouteTitles = {
  children: "Quiks Children",
  teens: "Quiks Teens",
  uni: "Quiks Advance",
};

// Route wrapper pages must not reference Expo's content-hashed filename. Those
// wrappers normally stay deployed while only the root index and expo folder are
// refreshed, so a hash change would otherwise leave deep-link refreshes pointing
// at a deleted bundle and render a blank page.
const stableEntryScriptName = "entry.js";

const hostedRouteWrappers = {
  children: [
    { route: "login", title: "Login" },
    { route: "signup", title: "Sign up" },
    { route: "verify-email", title: "Verify email" },
    { route: "select-profile", title: "Choose learner" },
    { route: "profile", title: "Profile" },
    { route: "profile-editor", title: "Create profile" },
    { route: "subscription", title: "Subscription" },
    { route: "classroom", title: "Classroom" },
    { route: "classroom-activity", title: "Classroom activity" },
    { route: "classroom-result", title: "Classroom results" },
    { route: "offline-exam", title: "Offline exam" },
    { route: "competition", title: "Competition" },
    { route: "session", title: "Session" },
    { route: "results", title: "Results" },
    { route: "breather", title: "Breather" },
    { route: "learning-hub", title: "Learning Hub" },
    { route: "practice", title: "Practice and Quiz" },
    { route: "certificate", title: "Certificate" },
    { route: "school", title: "Quiks School" },
    { route: "school-enrol", title: "School enrolment" },
    { route: "school-admin", title: "School administration" },
    { route: "school-owner", title: "School owner dashboard" },
  ],
  teens: [
    { route: "login", title: "Login" },
    { route: "signup", title: "Sign up" },
    { route: "verify-email", title: "Verify email" },
    { route: "select-profile", title: "Choose learner" },
    { route: "profile", title: "Profile" },
    { route: "profile-editor", title: "Create profile" },
    { route: "subscription", title: "Subscription" },
    { route: "classroom", title: "Classroom" },
    { route: "classroom-activity", title: "Classroom activity" },
    { route: "classroom-result", title: "Classroom results" },
    { route: "offline-exam", title: "Offline exam" },
    { route: "competition", title: "Competition" },
    { route: "session", title: "Session" },
    { route: "results", title: "Results" },
    { route: "breather", title: "Breather" },
    { route: "learning-hub", title: "Learning Hub" },
    { route: "practice", title: "Practice and Quiz" },
    { route: "certificate", title: "Certificate" },
    { route: "school", title: "Quiks School" },
    { route: "school-enrol", title: "School enrolment" },
    { route: "school-admin", title: "School administration" },
    { route: "school-owner", title: "School owner dashboard" },
  ],
  uni: [
    { route: "login", title: "Login" },
    { route: "signup", title: "Sign up" },
    { route: "verify-email", title: "Verify email" },
    { route: "select-profile", title: "Choose learner" },
    { route: "profile", title: "Profile" },
    { route: "profile-editor", title: "Create profile" },
    { route: "subscription", title: "Subscription" },
    { route: "classroom", title: "Classroom" },
    { route: "classroom-activity", title: "Classroom activity" },
    { route: "classroom-result", title: "Classroom results" },
    { route: "offline-exam", title: "Offline exam" },
    { route: "competition", title: "Competition" },
    { route: "session", title: "Session" },
    { route: "results", title: "Results" },
    { route: "breather", title: "Breather" },
    { route: "learning-hub", title: "Learning Hub" },
    { route: "practice", title: "Practice and Quiz" },
    { route: "certificate", title: "Certificate" },
    { route: "school", title: "Quiks School" },
    { route: "school-enrol", title: "School enrolment" },
    { route: "school-admin", title: "School administration" },
    { route: "school-owner", title: "School owner dashboard" },
  ],
};

function getEntryScriptName(expoDir) {
  const webDir = join(expoDir, "static", "js", "web");
  if (!existsSync(webDir)) {
    return null;
  }

  return readdirSync(webDir).find((file) => /^entry-.*\.js$/.test(file)) ?? null;
}

function entryVersion(entryScriptName) {
  return entryScriptName?.match(/^entry-(.+)\.js$/)?.[1] ?? "current";
}

function createRouteWrapperHtml(variant, title, version) {
  const appTitle = variantRouteTitles[variant];
  const description = variantSeo[variant]?.description ?? `${appTitle} learning application.`;
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="quiks-variant" content="${variant}" />
    <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
    <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
    <meta name="robots" content="noindex, follow" />
    <meta name="description" content="${description}" />
    <title>${appTitle} | ${title}</title>
    <link rel="icon" type="image/png" sizes="512x512" href="../favicon.png" />
    <link rel="apple-touch-icon" href="../favicon.png" />
    <style id="expo-reset">html,body{height:100%;}body{margin:0;}#root{display:flex;flex:1;min-height:100%;}</style>
  </head>
  <body>
    <noscript>You need to enable JavaScript to run this app.</noscript>
    <div id="root"></div>
    <script src="../expo/static/js/web/${stableEntryScriptName}?v=${version}" defer></script>
  </body>
</html>
`;
}

function writeHostedRouteWrappers(targetDir, variant, version) {
  const routes = hostedRouteWrappers[variant] ?? [];
  for (const route of routes) {
    const routeDir = join(targetDir, route.route);
    mkdirSync(routeDir, { recursive: true });
    writeFileSync(join(routeDir, "index.html"), createRouteWrapperHtml(variant, route.title, version), "utf8");
  }
}

function writeAndroidAppLinks(targetDir, variant) {
  const appLink = androidAppLinks[variant];
  if (!appLink) {
    return;
  }

  const wellKnownDir = join(targetDir, ".well-known");
  const statements = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: appLink.packageName,
        sha256_cert_fingerprints: appLink.sha256CertFingerprints,
      },
    },
  ];

  mkdirSync(wellKnownDir, { recursive: true });
  writeFileSync(join(wellKnownDir, "assetlinks.json"), `${JSON.stringify(statements, null, 2)}\n`, "utf8");
  writeFileSync(join(targetDir, "robots.txt"), "User-agent: *\nAllow: /\n", "utf8");
  writeFileSync(join(targetDir, ".htaccess"), jsonMimeHtaccess, "utf8");
}

function injectHeadMarkup(html, variant) {
  const assets = variantWebAssets[variant];
  const description = variantSeo[variant]?.description ?? `${assets.title} learning application.`;
  const faviconMarkup = [
    `<meta name="quiks-variant" content="${variant}" />`,
    '<meta name="robots" content="noindex, follow" />',
    `<meta name="description" content="${description}" />`,
    `<title>${assets.title}</title>`,
    '<link rel="icon" type="image/svg+xml" href="./logo.svg" />',
    '<link rel="icon" type="image/png" sizes="512x512" href="./favicon.png" />',
    '<link rel="apple-touch-icon" href="./favicon.png" />',
  ].join("");

  const withoutVariantMeta = html.replace(/\s*<meta name="quiks-variant" content="[^"]*"\s*\/?>/i, "");
  let updated = withoutVariantMeta.replace(/<title>.*?<\/title>/i, faviconMarkup);
  if (!/<link rel="icon"/i.test(updated)) {
    updated = updated.replace("</head>", `${faviconMarkup}</head>`);
  }

  return updated;
}

function stripHostedHeaderShell(html) {
  let updated = html.replace(/\s*<div class="variant-header-shell">[\s\S]*?<\/div>\s*/i, "\n");

  updated = updated.replace(
    /\s*<script>\s*\(function \(\) \{\s*var path = window\.location\.pathname \|\| "\/";[\s\S]*?\}\)\(\);\s*<\/script>\s*/i,
    "\n"
  );

  return updated;
}

function injectLocalFileGuard(html, variant) {
  const liveUrl = `https://${variant === "uni" ? "advance" : variant}.quiks.site`;
  const guardScript = `
    <script>
      (function () {
        if (window.location.protocol !== "file:") {
          return;
        }

        document.addEventListener("DOMContentLoaded", function () {
          document.body.innerHTML =
            '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#11444A 0%,#2BBFB5 55%,#EEF8F7 100%);font-family:Arial,sans-serif;padding:24px;">' +
              '<div style="max-width:720px;background:rgba(255,255,255,0.96);border-radius:28px;padding:32px;box-shadow:0 18px 50px rgba(8,17,31,0.14);color:#13202A;">' +
                '<h1 style="margin:0 0 14px;font-size:40px;line-height:1.08;">Local file preview is not supported</h1>' +
                '<p style="margin:0 0 16px;line-height:1.7;font-size:18px;">This exported Quiks variant app should be opened through a web server or its live domain, not directly with <strong>file://</strong>.</p>' +
                '<p style="margin:0 0 20px;line-height:1.7;">Use the live site below, or run a local server for this folder before testing.</p>' +
                '<div style="display:flex;flex-wrap:wrap;gap:12px;">' +
                  '<a href="${liveUrl}" style="display:inline-block;padding:14px 18px;border-radius:999px;background:#0A3F44;color:#fff;text-decoration:none;font-weight:700;">Open live site</a>' +
                '</div>' +
                '<p style="margin:20px 0 0;line-height:1.7;color:#48626B;">Example local test: serve this folder with a local web server, then open it over <strong>http://</strong>.</p>' +
              '</div>' +
            '</div>';
        });
      })();
    </script>
  `;

  return html.replace("</body>", `${guardScript}</body>`);
}

mkdirSync(targetRoot, { recursive: true });

for (const variant of variants) {
  const sourceDir = join(sourceRoot, variant);
  const targetDir = join(targetRoot, variant);
  const sourceExpoDir = join(sourceDir, "_expo");
  const targetExpoDir = join(targetDir, "expo");
  const indexFile = join(targetDir, "index.html");
  const classroomInviteFile = join(targetDir, "classroom-invite.html");
  const classroomInviteLauncher = existsSync(classroomInviteFile)
    ? readFileSync(classroomInviteFile, "utf8")
    : null;
  const assets = variantWebAssets[variant];

  if (!existsSync(sourceDir)) {
    continue;
  }

  rmSync(targetDir, { recursive: true, force: true });
  cpSync(sourceDir, targetDir, { recursive: true });

  if (existsSync(sourceExpoDir)) {
    rmSync(targetExpoDir, { recursive: true, force: true });
    cpSync(sourceExpoDir, targetExpoDir, { recursive: true });
    rmSync(join(targetDir, "_expo"), { recursive: true, force: true });
  }

  const entryScriptName = getEntryScriptName(targetExpoDir);
  const version = entryVersion(entryScriptName);

  if (entryScriptName) {
    const hashedEntryFile = join(targetExpoDir, "static", "js", "web", entryScriptName);
    cpSync(
      hashedEntryFile,
      join(targetExpoDir, "static", "js", "web", stableEntryScriptName)
    );
    rmSync(hashedEntryFile);
  }

  if (existsSync(indexFile)) {
    const original = readFileSync(indexFile, "utf8");
    const rewiredExpoPath = original
      .replace(/src="\/?_expo\/static\/js\/web\//g, 'src="./expo/static/js/web/')
      .replace(/src="\.\/expo\/static\/js\/web\/entry-.*?\.js"/, `src="./expo/static/js/web/${stableEntryScriptName}?v=${version}"`);
    const cleaned = stripHostedHeaderShell(rewiredExpoPath);
    const updated = injectLocalFileGuard(injectHeadMarkup(cleaned, variant), variant);
    writeFileSync(indexFile, updated, "utf8");
  }

  cpSync(join(assetRoot, assets.svgLogo), join(targetDir, "logo.svg"));
  cpSync(join(assetRoot, assets.faviconPng), join(targetDir, "favicon.png"));
  if (classroomInviteLauncher) {
    writeFileSync(classroomInviteFile, classroomInviteLauncher, "utf8");
  }
  if (entryScriptName) {
    writeHostedRouteWrappers(targetDir, variant, version);
  }
  writeAndroidAppLinks(targetDir, variant);
}

console.log("Prepared hostable web builds in web-hosting.");
