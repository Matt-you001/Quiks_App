import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());
const publicRoot = join(root, "web-hosting", "parent");
const canonicalRoot = "https://quiks.site";
const socialImage = `${canonicalRoot}/quiks-social-preview.png`;
const today = "2026-11-18";

const organization = {
  "@type": "Organization",
  "@id": `${canonicalRoot}/#organization`,
  name: "Quiks",
  legalName: "Tech Solution Providers Ltd",
  url: `${canonicalRoot}/`,
  logo: `${canonicalRoot}/logo.svg`,
  email: "quiks@techsolutionproviders.net",
  telephone: "+2349043980140",
  sameAs: [
    "https://play.google.com/store/apps/details?id=com.quiks.mobile",
    "https://play.google.com/store/apps/details?id=com.quiks.teens",
    "https://play.google.com/store/apps/details?id=com.quiks.uni",
  ],
};

const pageMetadata = {
  "index.html": {
    title: "Quiks | AI Learning, Classroom and School Management",
    description: "Quiks combines AI-supported learning, quizzes, past questions, classroom activities, CBT and school administration for students and schools.",
    canonical: `${canonicalRoot}/`,
    robots: "index, follow",
    schema: [
      organization,
      { "@type": "WebSite", "@id": `${canonicalRoot}/#website`, name: "Quiks", url: `${canonicalRoot}/`, publisher: { "@id": `${canonicalRoot}/#organization` } },
    ],
  },
  "pricing.html": {
    title: "Quiks Pricing | Student and School Packages",
    description: "Compare Quiks learning subscriptions and school packages for classroom, academic and administrative tools.",
    canonical: `${canonicalRoot}/pricing.html`,
    robots: "index, follow",
  },
  "contact.html": {
    title: "Contact Quiks | Product and School Support",
    description: "Contact Quiks for learner support, school onboarding, subscriptions, billing questions and technical assistance.",
    canonical: `${canonicalRoot}/contact.html`,
    robots: "index, follow",
  },
  "children.html": {
    title: "Quiks Children | AI Learning and Practice for Children",
    description: "Quiks Children offers guided subject practice, quizzes, lessons, past questions and progress tracking for younger learners.",
    canonical: `${canonicalRoot}/children.html`,
    robots: "index, follow",
  },
  "teens.html": {
    title: "Quiks Teens | Exam Practice, Learning and Competitions",
    description: "Quiks Teens helps secondary-school learners practise subjects, study topics, use past questions and join academic competitions.",
    canonical: `${canonicalRoot}/teens.html`,
    robots: "index, follow",
  },
  "advance.html": {
    title: "Quiks Advance | Academic Learning for Tertiary Students",
    description: "Quiks Advance provides focused study, lesson generation, practice questions and academic tools for tertiary learners.",
    canonical: `${canonicalRoot}/advance.html`,
    robots: "index, follow",
  },
  "schools.html": {
    title: "Quiks for Schools | Classroom, CBT and School Administration",
    description: "Manage classroom activities, CBT, results, reports, timetables, records and school administration with Quiks for Schools.",
    canonical: `${canonicalRoot}/schools.html`,
    robots: "index, follow",
  },
  "checkout.html": { title: "Quiks Checkout", description: "Complete a Quiks subscription purchase securely.", canonical: `${canonicalRoot}/checkout.html`, robots: "noindex, follow" },
  "school-enrol.html": { title: "Quiks School Enrolment", description: "Complete a Quiks school enrolment invitation.", canonical: `${canonicalRoot}/school-enrol.html`, robots: "noindex, follow" },
  "privacy.html": { title: "Quiks Privacy Policy", description: "Read the Quiks privacy policy.", canonical: `${canonicalRoot}/privacy.html`, robots: "noindex, follow" },
  "terms.html": { title: "Quiks Terms of Service", description: "Read the Quiks terms of service.", canonical: `${canonicalRoot}/terms.html`, robots: "noindex, follow" },
  "refund.html": { title: "Quiks Refund Policy", description: "Read the Quiks subscription and refund policy.", canonical: `${canonicalRoot}/refund.html`, robots: "noindex, follow" },
};

const appPages = {
  "children.html": {
    eyebrow: "Quiks Children",
    heading: "Guided learning that helps children grow in confidence.",
    intro: "Quiks Children gives younger learners a friendly place to practise subjects, learn from feedback and build steady study habits on web and Android.",
    appName: "Quiks Children",
    appUrl: "https://children.quiks.site",
    playUrl: "https://play.google.com/store/apps/details?id=com.quiks.mobile",
    audience: "Children and primary-school learners",
    features: [
      ["Practice and quizzes", "Age-appropriate subject practice with topic focus, levels and feedback."],
      ["Learning Hub", "Generate lessons and work with past questions when learners need more explanation or revision."],
      ["Progress and motivation", "Separate profiles, progress tracking, study guidance and encouraging learning experiences."],
    ],
  },
  "teens.html": {
    eyebrow: "Quiks Teens",
    heading: "Focused study, exam practice and academic competition.",
    intro: "Quiks Teens supports secondary-school learners with topic practice, past questions, classroom activities, progress tracking and competitive learning.",
    appName: "Quiks Teens",
    appUrl: "https://teens.quiks.site",
    playUrl: "https://play.google.com/store/apps/details?id=com.quiks.teens",
    audience: "Secondary-school and college learners",
    features: [
      ["Exam-ready practice", "General and topic-focused questions across subjects, grades and difficulty levels."],
      ["Learning and past questions", "Generate lesson support and revise with Past Q&A tools."],
      ["Competition Arena", "Join challenges, group competitions and progressive championships."],
    ],
  },
  "advance.html": {
    eyebrow: "Quiks Advance",
    heading: "A mature academic workspace for higher-level learning.",
    intro: "Quiks Advance gives tertiary learners focused practice, lesson support and academic workflows designed for more advanced study.",
    appName: "Quiks Advance",
    appUrl: "https://advance.quiks.site",
    playUrl: "https://play.google.com/store/apps/details?id=com.quiks.uni",
    audience: "Tertiary and university learners",
    features: [
      ["Course-focused practice", "Study by subject and topic with adaptable difficulty and feedback."],
      ["Lesson generation", "Use AI-supported lesson preparation to understand and revise course material."],
      ["Flexible access", "Continue learning through the web application or Android app."],
    ],
  },
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]);
}

function schemaForApp(page, config) {
  return {
    "@type": "SoftwareApplication",
    name: config.appName,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web, Android",
    url: pageMetadata[page].canonical,
    installUrl: config.playUrl,
    description: pageMetadata[page].description,
    audience: { "@type": "Audience", audienceType: config.audience },
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Free download with optional paid subscriptions." },
    publisher: { "@id": `${canonicalRoot}/#organization` },
  };
}

function seoMarkup(metadata) {
  const schemas = metadata.schema ?? [];
  const graph = schemas.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": schemas }).replaceAll("<", "\\u003c")}</script>` : "";
  return `<!-- quiks-seo:start -->
  <meta name="robots" content="${metadata.robots}" />
  <link rel="canonical" href="${metadata.canonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Quiks" />
  <meta property="og:title" content="${escapeHtml(metadata.title)}" />
  <meta property="og:description" content="${escapeHtml(metadata.description)}" />
  <meta property="og:url" content="${metadata.canonical}" />
  <meta property="og:image" content="${socialImage}" />
  <meta property="og:image:width" content="1024" />
  <meta property="og:image:height" content="500" />
  <meta property="og:image:alt" content="Quiks learning platform" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(metadata.title)}" />
  <meta name="twitter:description" content="${escapeHtml(metadata.description)}" />
  <meta name="twitter:image" content="${socialImage}" />
${graph ? `  ${graph}\n` : ""}
  <!-- quiks-seo:end -->`;
}

function updateExistingPage(filename, metadata) {
  const file = join(publicRoot, filename);
  if (!existsSync(file)) return;
  let html = readFileSync(file, "utf8");
  html = html.replace(/\s*<!-- quiks-seo:start -->[\s\S]*?<!-- quiks-seo:end -->\s*/i, "\n");
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(metadata.title)}</title>`);
  html = html.replace(/<meta name="description"[^>]*>/i, `<meta name="description" content="${escapeHtml(metadata.description)}" />`);
  html = html.replace("</head>", `  ${seoMarkup(metadata)}\n</head>`);
  html = html.replaceAll('href="./index.html#', 'href="./#').replaceAll('href="./index.html"', 'href="./"');
  if (filename === "index.html") {
    html = html.replace(/<a href="\.\/(?:schools\.html|pricing\.html\?audience=schools)">(?:Schools|School|School Subscription)<\/a>/, '<a href="./pricing.html?audience=schools">School Subscription</a>');
  } else if (!html.includes('href="./schools.html"')) {
    html = html.replace('<a href="./pricing.html">Pricing</a>', '<a href="./schools.html">Schools</a>\n        <a href="./pricing.html">Pricing</a>');
  }
  writeFileSync(file, html, "utf8");
}

function pageShell(metadata, body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(metadata.title)}</title>
  <meta name="description" content="${escapeHtml(metadata.description)}" />
  <link rel="icon" href="./logo.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="./logo.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="./styles.css" />
  ${seoMarkup(metadata)}
</head>
<body><div class="page-shell">
  <header class="site-header"><div class="header-top"><a class="brand" href="./" aria-label="Quiks home"><img src="./logo.svg" alt="Quiks logo" class="brand-logo" /><div><p class="brand-name">Quiks</p><p class="brand-tag">Learn fast. Grow steady.</p></div></a><button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open navigation menu" data-menu-toggle="site-nav"><span class="menu-icon" aria-hidden="true"></span></button></div><nav class="site-nav" id="site-nav" data-open="false"><a href="./">Home</a><a href="./children.html">Children</a><a href="./teens.html">Teens</a><a href="./advance.html">Advance</a><a href="./schools.html">Schools</a><a href="./pricing.html">Pricing</a><a href="./contact.html">Support</a></nav></header>
  <main>${body}</main>
  <footer class="site-footer"><p>Quiks is operated by Tech Solution Providers Ltd.</p><div class="footer-links"><a href="./children.html">Children</a><a href="./teens.html">Teens</a><a href="./advance.html">Advance</a><a href="./schools.html">Schools</a><a href="./pricing.html">Pricing</a><a href="./privacy.html">Privacy</a><a href="./terms.html">Terms</a><a href="./contact.html">Contact</a></div></footer>
</div><script src="./menu.js"></script></body></html>\n`;
}

function appLanding(page, config) {
  const metadata = pageMetadata[page];
  metadata.schema = [organization, schemaForApp(page, config)];
  const cards = config.features.map(([title, copy]) => `<article class="variant-card"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(copy)}</p></article>`).join("");
  const body = `<section class="inner-hero"><span class="eyebrow">${escapeHtml(config.eyebrow)}</span><h1>${escapeHtml(config.heading)}</h1><p>${escapeHtml(config.intro)}</p><div class="hero-actions"><a class="primary-link" href="${config.appUrl}">Use the web app</a><a class="secondary-link" href="${config.playUrl}">Download on Google Play</a></div></section><section class="content-panel"><div class="section-heading"><span class="eyebrow pricing-eyebrow">Learning features</span><h2>Tools for purposeful, consistent study</h2></div><div class="variant-grid">${cards}</div></section><section class="support-strip"><div><span class="eyebrow">For schools and teachers</span><h2>Connect learning with classroom and school workflows.</h2></div><div class="support-actions"><a class="secondary-link" href="./schools.html">Explore Quiks for Schools</a><a class="primary-link" href="./pricing.html">View packages</a></div></section>`;
  writeFileSync(join(publicRoot, page), pageShell(metadata, body), "utf8");
}

function schoolLanding() {
  const metadata = pageMetadata["schools.html"];
  metadata.schema = [organization, { "@type": "Service", name: "Quiks for Schools", serviceType: "School learning and administration platform", provider: { "@id": `${canonicalRoot}/#organization` }, areaServed: "Worldwide", url: metadata.canonical, description: metadata.description }];
  const body = `<section class="inner-hero"><span class="eyebrow">Quiks for Schools</span><h1>Connect classroom learning, assessment and school operations.</h1><p>Schools can select academic and administrative packages independently, giving learners, teachers and administrators the tools that match the institution's needs.</p><div class="hero-actions"><a class="primary-link" href="./pricing.html">View school packages</a><a class="secondary-link" href="mailto:quiks@techsolutionproviders.net">Request school onboarding</a></div></section><section class="content-panel"><div class="section-heading"><span class="eyebrow pricing-eyebrow">Academic and classroom tools</span><h2>Plan, teach, assess and report</h2></div><div class="variant-grid"><article class="variant-card"><h3>Classroom activities</h3><p>Create assignments and tests, use objective or written questions, collect submissions and send results to the school portal.</p></article><article class="variant-card"><h3>CBT and offline exams</h3><p>Prepare assessments online and support controlled offline deployment through Quiks exam packages and the Exam Hub.</p></article><article class="variant-card"><h3>Results and reports</h3><p>Compile results, enter external marks, customise report templates, add school branding and share individual reports.</p></article></div></section><section class="content-panel"><div class="section-heading"><span class="eyebrow pricing-eyebrow">School administration</span><h2>Flexible operational modules</h2><p>Enable the administrative functions each school needs, including enrolment, attendance, staff records, planning, transport and data export controls.</p></div><div class="checkout-layout"><div class="checkout-benefits"><article class="checkout-benefit"><h3>Planning</h3><p>Create editable lesson and examination timetables with subjects, durations, venues and scheduling constraints.</p></article><article class="checkout-benefit"><h3>Role-based access</h3><p>Control what school owners, administrators, teachers and students may view or change.</p></article><article class="checkout-benefit"><h3>School-controlled data collection</h3><p>Choose which profile information, photographs and supporting documents the school collects.</p></article></div><aside class="checkout-callout"><span class="variant-badge">School enquiries</span><h3>Discuss your school's requirements</h3><p>Email quiks@techsolutionproviders.net or call 09043980140.</p><a class="primary-link" href="./contact.html">Contact Quiks</a></aside></div></section>`;
  writeFileSync(join(publicRoot, "schools.html"), pageShell(metadata, body), "utf8");
}

for (const [page, config] of Object.entries(appPages)) appLanding(page, config);
schoolLanding();

let home = readFileSync(join(publicRoot, "index.html"), "utf8");
home = home
  .replace(/href="(?:\.\/children\.html|https:\/\/children\.quiks\.site)">(?:Explore Quiks Children|Open Children|Open Quiks Children)<\/a>/, 'href="https://children.quiks.site">Open Quiks Children</a>')
  .replace(/href="(?:\.\/teens\.html|https:\/\/teens\.quiks\.site)">(?:Explore Quiks Teens|Open Teens|Open Quiks Teens)<\/a>/, 'href="https://teens.quiks.site">Open Quiks Teens</a>')
  .replace(/href="(?:\.\/advance\.html|https:\/\/advance\.quiks\.site)">(?:Explore Quiks Advance|Open Advance|Open Quiks Advance)<\/a>/, 'href="https://advance.quiks.site">Open Quiks Advance</a>')
  .replace('href="https://children.quiks.site">Children</a>', 'href="./children.html">Children</a>')
  .replace('href="https://teens.quiks.site">Teens</a>', 'href="./teens.html">Teens</a>')
  .replace('href="https://advance.quiks.site">Advance</a>', 'href="./advance.html">Advance</a>');
writeFileSync(join(publicRoot, "index.html"), home, "utf8");

for (const [filename, metadata] of Object.entries(pageMetadata)) updateExistingPage(filename, metadata);

copyFileSync(join(root, "assets", "images", "quiks-feature-graphic-1024x500.png"), join(publicRoot, "quiks-social-preview.png"));

writeFileSync(join(publicRoot, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${canonicalRoot}/sitemap.xml\n`, "utf8");
const sitemapPages = ["", "children.html", "teens.html", "advance.html", "schools.html", "pricing.html", "contact.html"];
writeFileSync(join(publicRoot, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapPages.map((page) => `  <url><loc>${canonicalRoot}/${page}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`, "utf8");
writeFileSync(join(publicRoot, ".htaccess"), `<IfModule mod_rewrite.c>\n  RewriteEngine On\n  # Retire duplicate app copies previously exposed below the parent domain.\n  # Preserve nested app routes while consolidating each variant on its own canonical host.\n  RewriteRule ^children(?:/(.*))?$ https://children.quiks.site/$1 [R=301,L,NE]\n  RewriteRule ^teens(?:/(.*))?$ https://teens.quiks.site/$1 [R=301,L,NE]\n  RewriteRule ^advance(?:/(.*))?$ https://advance.quiks.site/$1 [R=301,L,NE]\n  RewriteCond %{HTTP_HOST} ^www\\.quiks\\.site$ [NC]\n  RewriteRule ^ https://quiks.site%{REQUEST_URI} [R=301,L,NE]\n  RewriteCond %{THE_REQUEST} \\s/+index\\.html[?\\s] [NC]\n  RewriteRule ^index\\.html$ https://quiks.site/ [R=301,L]\n</IfModule>\n<IfModule mod_mime.c>\n  AddType application/xml .xml\n  AddType text/plain .txt\n</IfModule>\n<IfModule mod_deflate.c>\n  AddOutputFilterByType DEFLATE text/html text/plain text/css application/javascript application/json application/xml image/svg+xml\n</IfModule>\n`, "utf8");

console.log("Prepared Quiks public SEO pages, metadata, crawl files and redirect rules.");
