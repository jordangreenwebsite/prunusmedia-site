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


// Generate genuine prospect photos and versioned favicon only for Enigma.
if(existsSync(path.join(dist,'concept-websites','enigma-electrical'))){
 const sharp=(await import('sharp')).default; const dir=path.join(dist,'concept-websites','enigma-electrical');
 for(const [i,name] of ["exterior","staff-aisle","central-aisle","shelving"].entries()){const input=path.join(root,'concept-source','enigma-electrical',name+'.png');await sharp(input).extract([{"left":75,"top":92,"width":1120,"height":601},{"left":1,"top":70,"width":1271,"height":615},{"left":1,"top":70,"width":1271,"height":615},{"left":70,"top":72,"width":1190,"height":615}][i]).resize({width:1200,withoutEnlargement:true}).webp({quality:82}).toFile(path.join(dir,'warehouse-'+name+'.webp'));}
 const logo=path.join(dir,'mark.svg'); await sharp(logo).resize(64,64).png().toFile(path.join(dir,'enigma-icon-v4.png'));await sharp(logo).resize(180,180).png().toFile(path.join(dir,'enigma-touch-v4.png'));const png=await sharp(logo).resize(32,32).png().toBuffer();const header=Buffer.alloc(22);header.writeUInt16LE(1,2);header.writeUInt16LE(1,4);header[6]=32;header[7]=32;header.writeUInt16LE(1,10);header.writeUInt16LE(32,12);header.writeUInt32LE(png.length,14);header.writeUInt32LE(22,18);writeFileSync(path.join(dir,'enigma-icon-v4.ico'),Buffer.concat([header,png]));
 function icons(folder){for(const e of readdirSync(folder,{withFileTypes:true})){const p=path.join(folder,e.name);if(e.isDirectory())icons(p);else if(e.name==='index.html'){const prefix=path.relative(folder,dir).split(path.sep).join('/')||'.';let html=readFileSync(p,'utf8');html=html.replace(/<link rel="(?:icon|shortcut icon|alternate icon|apple-touch-icon)"[^>]*>/g,'');html=html.replace('</head>', '<link rel="icon" type="image/png" sizes="64x64" href="'+prefix+'/enigma-icon-v4.png"><link rel="shortcut icon" href="'+prefix+'/enigma-icon-v4.ico"><link rel="apple-touch-icon" sizes="180x180" href="'+prefix+'/enigma-touch-v4.png"></head>');html=html.replace('Warehouse and product imagery is illustrative.','Warehouse photographs are supplied originals; product artwork is illustrative.');writeFileSync(p,html);}}}icons(dir);console.log('Enigma: four cropped original warehouse photos and versioned favicon generated.');}
