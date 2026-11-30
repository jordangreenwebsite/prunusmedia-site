/**
 * Preserve the original Simply Static assets and redirects in the Astro
 * output. Do not copy old HTML documents over Astro's generated routes.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
if (!existsSync(dist)) throw new Error('Run astro build before postbuild');

// Only actual brand/media assets are retained; do not deploy old plugin
// implementations, WordPress core files or Breakdance generated CSS.
for (const year of ['2024', '2025', '2026']) {
  const source = path.join(root, 'wp-content', 'uploads', year);
  if (existsSync(source)) cpSync(source, path.join(dist, 'wp-content', 'uploads', year), { recursive: true });
}
for (const filename of ['_redirects', 'main-sitemap.xsl', 'CNAME', 'wp-sitemap.xml']) {
  const source = path.join(root, filename);
  if (existsSync(source)) cpSync(source, path.join(dist, filename));
}

// A production sitemap generated from the actual Astro output avoids Local WP
// URLs and includes new blog/work pages as soon as they are built.
const urls = [];
function collect(folder, segments = []) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (['wp-content', 'wp-includes', '_astro'].includes(entry.name)) continue;
    const next = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      collect(next, [...segments, entry.name]);
    } else if (entry.isFile() && entry.name === 'index.html') {
      if (segments.some((s) => ['author','qs','page','client-login','buy-now','concept-websites'].includes(s))) continue;
      urls.push('/' + (segments.length ? segments.join('/') + '/' : ''));
    }
  }
}
collect(dist);
urls.sort((a, b) => a.localeCompare(b));
const escapeXml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const body = urls.map((url) => '  <url><loc>' + escapeXml('https://prunusmedia.com' + url) + '</loc></url>').join('\n');
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '\n</urlset>\n';
writeFileSync(path.join(dist, 'page-sitemap.xml'), xml);
writeFileSync(path.join(dist, 'sitemap_index.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  '  <sitemap><loc>https://prunusmedia.com/page-sitemap.xml</loc></sitemap>\n</sitemapindex>\n');
writeFileSync(path.join(dist, 'robots.txt'),
  'User-agent: *\nDisallow: /wp-admin/\n\nSitemap: https://prunusmedia.com/sitemap_index.xml\n');
// Visual policy: never publish decorative emoji characters, including older
// exported WordPress content, diagonal external-link arrows (which become
// blue emoji icons on iOS), and audit-check icons. Link text remains intact.
const decorativeEmoji = /(?:[\u{1F300}-\u{1FAFF}\u2600-\u26FF\u2700-\u27BF\u2197\u2196\u2198\u2199\u2934\u2935\u2B05\u2B06\u2B07]\uFE0F?|&#(?:x2197|8599);)/giu;
let strippedEmoji = 0;
function cleanRenderedTypography(folder) {
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    if (['wp-content', 'wp-includes'].includes(item.name)) continue;
    const p = path.join(folder, item.name);
    if (item.isDirectory()) cleanRenderedTypography(p);
    else if (item.isFile() && /\.(?:html|css)$/.test(item.name)) {
      const original = readFileSync(p, 'utf8');
      const cleaned = original.replace(decorativeEmoji, () => { strippedEmoji++; return ''; });
      if (cleaned !== original) writeFileSync(p, cleaned);
    }
  }
}
cleanRenderedTypography(dist);
console.log('Preserved exported assets and generated sitemap for ' + urls.length + ' public routes; removed ' + strippedEmoji + ' decorative symbols.');


// Install the one shared analytics consent loader across public marketing
// pages after Astro has rendered both legacy exports and native routes.
// Checkout and client-login pages are excluded from marketing analytics.
let analyticsPages = 0;
function installAnalyticsConsent(folder, segments = []) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (['wp-content', 'wp-includes', '_astro', 'assets'].includes(entry.name)) continue;
    const next = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      installAnalyticsConsent(next, [...segments, entry.name]);
    } else if (entry.isFile() && entry.name === 'index.html' &&
      !['buy-now', 'client-login', 'concept-websites'].includes(segments[0])) {
      const original = readFileSync(next, 'utf8');
      if (!/<\/head>/i.test(original)) throw new Error('Missing head in ' + next);
      if (original.includes('/assets/prunus-scripts/analytics-consent.js')) {
        throw new Error('Analytics consent loader already present in ' + next);
      }
      const updated = original.replace(/<\/head>/i,
        '<script defer src="/assets/prunus-scripts/analytics-consent.js"></script>\n</head>');
      writeFileSync(next, updated);
      analyticsPages++;
    }
  }
}
installAnalyticsConsent(dist);
console.log('Installed consent-first Google Tag Manager loader on ' + analyticsPages +
  ' public marketing pages; excluded checkout, client login and concepts.');

// Optional self-hosted, licensed illustrative stock photo; deterministic local artwork fallback.
if(existsSync(path.join(dist,'concept-websites','enigma-electrical'))){const dir=path.join(dist,'concept-websites','enigma-electrical');try{const res=await fetch('https://images.pexels.com/photos/12171800/pexels-photo-12171800.jpeg?auto=compress&cs=tinysrgb&w=1400',{signal:AbortSignal.timeout(10000)});if(!res.ok||!res.headers.get('content-type')?.startsWith('image/jpeg'))throw Error('Photo unavailable');const bytes=Buffer.from(await res.arrayBuffer());if(bytes.length<1000||bytes.length>2000000||bytes[0]!==255||bytes[1]!==216)throw Error('Unexpected photo payload');writeFileSync(path.join(dir,'warehouse-stock.jpg'),bytes);for(const rel of ['index.html','about/index.html']){const file=path.join(dir,rel);writeFileSync(file,readFileSync(file,'utf8').replace('warehouse-illustration.svg','warehouse-stock.jpg').replace('Illustrative warehouse artwork','Illustrative stock photograph'));}console.log('Enigma illustrative Pexels warehouse photo downloaded: '+bytes.length+' bytes');}catch(err){console.log('Enigma photo unavailable; local vector fallback retained: '+err.message);}}
