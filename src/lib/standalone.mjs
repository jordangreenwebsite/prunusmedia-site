
/**
 * Standalone export adapter: serves all existing page designs without loading
 * WordPress/Breakdance front-end CSS/JS from their original URLs.
 *
 * This is a transitional visual-compatibility adapter. CSS rules are sourced
 * from the committed design export. They still need human-authored component
 * replacement before the project can be called fully dependency-free source.
 */
import path from 'node:path';
import { siteHeader } from './site-header.mjs';
import { footerMarkup } from './footer.mjs';
import { improveLegacySeo } from './seo-enhancements.mjs';
import { rebuildLegacyFaqs } from './faq.mjs';
import { industrySlugByName, additionalIndustryPages, industryPages } from '../data/industry-pages.mjs';
export function routeAssetName(filename) {
  if (filename === 'index.html') return 'home';
  if (filename === '404.html') return 'not-found';
  return filename.replace(/\/index\.html$/, '').replace(/[^a-z0-9_-]+/gi, '-');
}
export function extractCssPaths(html) {
  return [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
    .map((m) => (m[0].match(/href=["']([^"']+)["']/i) || [])[1])
    .filter((href) => href && (
      href.startsWith('/wp-content/plugins/breakdance/') ||
      href.startsWith('/wp-content/uploads/breakdance/')
    ))
    .map((href) => decodeURI(href.split('?')[0]).replace(/^\/+/, ''));
}
export function cssWithAbsoluteUrls(css, sourcePath) {
  const baseDir = path.posix.dirname('/' + sourcePath);
  return css.replace(/url\(\s*(["']?)([^)"']+)\1\s*\)/gi, (whole, quote, target) => {
    if (/^(?:data:|https?:|\/\/|\/|#)/i.test(target)) return whole;
    const normalized = path.posix.normalize(baseDir + '/' + target);
    return 'url(' + (quote || '') + normalized + (quote || '') + ')';
  });
}
// Replace each exported navigation with one shared, server-rendered header.
const headerPattern = /<header\b[^>]*class="[^"]*bde-header-builder-27-100[^"]*"[^>]*>[\s\S]*?<\/header>/i;

export function cleanPageHtml(originalHtml, filename) {
  let html = originalHtml;
  if (!headerPattern.test(html)) {
    throw new Error('Expected shared website header on '+filename);
  }
  html = html.replace(headerPattern, () => siteHeader);
  // Replace the obsolete builder FAQ widgets with native, self-contained
  // details and summaries. Retain all source questions and answers.
  html = rebuildLegacyFaqs(html, filename);
  const styles = extractCssPaths(originalHtml);

  // The original exported DOM already records the exact per-section effect.
  // Breakdance's entrance.css hides [data-entrance] until its removed runtime
  // fires; transfer the marker rather than relying on a fragile class regex.
  // Browser-native IntersectionObserver handles the animation independently.
  html = html.replace(/\sdata-entrance=(["'])([a-zA-Z]+)\1/g,
    (_, quote, effect) => ' data-prunus-reveal="' + effect + '"');

  // Preserve explicitly configured sticky elements without the old script.
  for (const [, className] of originalHtml.matchAll(
    /new BreakdanceSticky\(\s*['"]\.([^'"]+)['"]/g
  )) {
    if (!/^[a-zA-Z0-9_-]+$/.test(className)) continue;
    const pattern = new RegExp('(class="[^"]*\\b' + className + '\\b[^"]*")');
    html = html.replace(pattern, '$1 data-prunus-sticky');
  }


  // Preserve each page's original animated heading phrase (not just the
  // homepage phrase). Both the homepage and SEO page have distinct copy.
  for (const [, className, changingText] of originalHtml.matchAll(
    /new BreakdanceAnimatedHeading\(\s*['"]\.([\w-]+)['"]\s*,[\s\S]*?"changing_text":\s*\[\s*\{\s*"text":\s*"([^"]+)"/g
  )) {
    const label = changingText.replace(/&/g,'&amp;').replace(/</g,'&lt;')
      .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const pattern = new RegExp('(<div class="' + className +
      '[^"]*bde-animated-heading")', 'i');
    html = html.replace(pattern, '$1 data-prunus-changing-text="' + label + '"');
  }

  if (styles.length) {
    let inserted = false;
    const link = '<link rel="stylesheet" href="/assets/prunus-styles/' + routeAssetName(filename) + '.css">';
    html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, (match) => {
      if (!/href=["']\/wp-content\/(?:plugins\/breakdance|uploads\/breakdance)\//i.test(match)) return match;
      if (!inserted) { inserted = true; return link; }
      return '';
    });
  }
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (script) => {
    if (/<script\b[^>]*\bsrc=["'](?:\/wp-content\/plugins\/breakdance\/|\/wp-includes\/|https:\/\/unpkg\.com\/gsap)/i.test(script)) return '';
    if (/id=["']wp-emoji-settings["']/i.test(script)) return '';
    if (/wp-emoji-settings|BreakdanceFrontend\.data|new\s+(?:Breakdance[A-Za-z]+|AwesomeMenu)\s*\(|window\._wpemojiSettings/i.test(script)) return '';
    if (/window\.PrunusCursorFX/.test(script)) return '';
    if (/\blozad\s*\(\s*\)/.test(script)) return '';
    if (/const\s+WORKER\s*=\s*['\"]https:\/\/prunus-seo-audit\.jordanjpiper\.workers\.dev\//.test(script)) {
      return '<script defer src="/assets/prunus-scripts/prunus-auditor.js"></script>';
    }
    return script;
  });
  html = html.replace(/<meta[^>]*(?:name=["']generator["']|name=["']ssp-config-path["'])[^>]*>/gi, '');
  html = html.replace(/<link[^>]*href=["']\/xmlrpc\.php[^>]*>/gi, '');
  html = html.replaceAll('http://prunus-media.local', 'https://prunusmedia.com');
  // Point the established header navigation and every legacy internal link to
  // one canonical, native Astro pricing page (the former URL redirects).
  html = html.replaceAll('/website-design/packages/', '/pricing/');
  html = html.replace(/(<span class="breakdance-dropdown-link__text">)\s*Packages(?=\s*<\/span>)/gi,'$1Pricing');

  // Sitewide presentation rule: no visible breadcrumb trails.
  // Keep normal navigation, links, search metadata and headings unchanged.
  const noBreadcrumbCss = '<style id="pm-no-breadcrumbs">' +
    'nav[aria-label="Breadcrumb"],nav[aria-label="Breadcrumbs"],' +
    '.rank-math-breadcrumb,.breadcrumbs,.breadcrumb,.breadcrumb-trail,' +
    '.woocommerce-breadcrumb,.pm-sector__crumb{display:none!important}' +
    '</style>';
  html = html.replace('</head>', noBreadcrumbCss + '</head>');

  // The live Astro site does not need WordPress's exported editor metadata,
  // emoji/plugin styles, or its obsolete XML-RPC/RSD discovery links.
  html = html.replace(/<style\b[^>]*id=["'](?:wp-img-auto-sizes-contain-inline-css|wp-emoji-styles-inline-css|wp-block-library-inline-css|classic-theme-styles-inline-css)["'][^>]*>[\s\S]*?<\/style>/gi, '');
  html = html.replace(/<link\b[^>]*rel=["'](?:EditURI|shortlink)["'][^>]*>/gi, '');
  html = html.replace(/<meta\b[^>]*name=["'](?:ssp-config-version|ssp-origin-url)["'][^>]*>/gi, '');

  // Three legacy industry exports contain a broken single-quote escape in
  // the SEO auditor's escapeHtml helper. Correct the syntax, not the UI.
  html = html.replaceAll(".replace(/'/g,''')", ".replace(/'/g,'&#39;')");



  // The original three industry pages are retained for their content and
  // artwork, but their exported Breakdance hero column markup cannot be mixed
  // safely with a new preview card. Replace that hero in one atomic operation.
  // Keeping the original section class retains its industry background asset.
  const heroExamples = {
    'industries/accountants/index.html': {
      id:'565', slug:'accountants', label:'Easy Cloud Accounting',
      url:'https://easycloudaccounting.pages.dev/',
      image:'/images/website-previews/easy-cloud-accounting.jpg',
      badge:'Website concept',
      note:'A Prunus Media website concept, not a commissioned client website.',
      tone:'#233947'
    },
    'industries/private-clinics/index.html': {
      id:'576', slug:'private-clinics', label:'Private GP practice website concept',
      url:'https://uktradewebsites.co.uk/concept-websites/three-bridges-private-practice/',
      image:'/images/website-previews/concepts/three-bridges-private-practice.webp',
      badge:'Website concept',
      note:'An independent Prunus Media concept, not a commissioned client website.',
      tone:'#605969'
    },
    'industries/physiotherapists/index.html': {
      id:'587', slug:'physiotherapists', label:'Physiotherapy and chiropractic website concept',
      url:'https://uktradewebsites.co.uk/concept-websites/cheltenham-chiro-and-physio/',
      image:'/images/website-previews/concepts/cheltenham-chiro-and-physio.webp',
      badge:'Website concept',
      note:'An independent Prunus Media concept, not a commissioned client website.',
      tone:'#2c6163'
    }
  };
  const example=heroExamples[filename];
  if(example){
    const {id,slug,label,url,image,badge,note,tone}=example;
    const start=html.indexOf('<section class="bde-section-'+id+'-100 bde-section">');
    const end=start>=0?html.indexOf('</section>',start):-1;
    if(start<0||end<0) throw new Error('Industry hero missing on '+filename);
    const originalHero=html.slice(start,end+10);
    const h1=originalHero.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.trim();
    const text=originalHero.match(new RegExp('<div class="bde-text-'+id+'-105\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/div>','i'))?.[1]?.trim();
    const proof=originalHero.match(new RegExp('<div class="bde-text-'+id+'-106\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/div>','i'))?.[1]?.trim();
    if(!h1||!text||!proof)throw new Error('Industry hero content missing on '+filename);
    const cleanHero='<section class="bde-section-'+id+'-100 bde-section pm-legacy-industry-hero pm-legacy-industry-hero--'+slug+'" style="--pm-hero-ink:'+tone+'">' +
      '<div class="section-background-overlay bde-section-background-overlay" aria-hidden="true"></div>' +
      '<div class="pm-legacy-industry-hero__inner">' +
      '<div class="pm-legacy-industry-hero__copy">' +
      '<p class="pm-legacy-industry-hero__eyebrow">Website design · SEO · Content</p>' +
      '<h1>'+h1+'</h1>' +
      '<p class="pm-legacy-industry-hero__intro">'+text+'</p>' +
      '<p class="pm-legacy-industry-hero__proof">'+proof+'</p>' +
      '<div class="pm-legacy-industry-hero__actions"><a class="pm-legacy-industry-hero__primary" href="/contact/">Talk about your website</a>' +
      '<a class="pm-legacy-industry-hero__secondary" href="/our-work/">See our work</a></div>' +
      '</div>' +
      '<aside class="pm-legacy-industry-hero__example" aria-label="'+badge+': '+label+'">' +
      '<div class="pm-legacy-industry-hero__example-head"><span>'+badge+'</span><strong>'+label+'</strong></div>' +
      '<a class="pm-legacy-industry-hero__image-link" href="'+url+'" target="_blank" rel="noopener noreferrer" aria-label="View '+label+' website">' +
      '<img src="'+image+'" alt="Screenshot of the '+label+' website" loading="eager" decoding="async"></a>' +
      '<a class="pm-legacy-industry-hero__view" href="'+url+'" target="_blank" rel="noopener noreferrer">View the full website</a>' +
      '<p class="pm-legacy-industry-hero__note">'+note+'</p>' +
      '</aside>' +
      '</div></section>';
    html=html.slice(0,start)+cleanHero+html.slice(end+10);
    const heroCss = '<style id="pm-legacy-industry-hero-styles">' +
      '.pm-legacy-industry-hero{position:relative!important;isolation:isolate!important;box-sizing:border-box!important;height:auto!important;min-height:0!important;max-height:none!important;overflow:hidden!important;padding:152px 0 76px!important;margin:0!important}' +
      '.pm-legacy-industry-hero *{box-sizing:border-box}' +
      '.pm-legacy-industry-hero>.section-background-overlay{position:absolute!important;inset:0!important;pointer-events:none!important;z-index:0!important}' +
      '.pm-legacy-industry-hero__inner{position:relative!important;z-index:1!important;display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;align-items:center!important;gap:clamp(28px,4vw,58px)!important;width:min(1320px,calc(100% - 64px))!important;margin:0 auto!important;padding:0!important;height:auto!important;min-height:0!important}' +
      '.pm-legacy-industry-hero__copy{position:relative!important;display:flex!important;flex-direction:column!important;align-items:stretch!important;min-width:0!important;max-width:100%!important;width:100%!important;margin:0!important;padding:0!important;gap:0!important;transform:none!important;overflow:visible!important}' +
      '.pm-legacy-industry-hero__eyebrow{font:600 12px/1.4 "Space Grotesk",Arial,sans-serif!important;text-transform:uppercase;letter-spacing:.07em;color:var(--pm-hero-ink);margin:0 0 19px!important}' +
      '.pm-legacy-industry-hero__copy h1{display:block!important;position:static!important;transform:none!important;font:400 clamp(2.05rem,3.3vw,3.6rem)/1.18 "Space Grotesk",Arial,sans-serif!important;letter-spacing:-.022em!important;word-spacing:normal!important;text-transform:none!important;font-variant:normal!important;text-align:center!important;color:#fff!important;background:var(--pm-hero-ink)!important;border-radius:5px!important;padding:24px clamp(15px,2vw,30px)!important;max-width:100%!important;width:100%!important;height:auto!important;margin:0 0 25px!important;word-break:normal!important;overflow-wrap:break-word!important;white-space:normal!important}' +
      '.pm-legacy-industry-hero__intro{font:400 clamp(1.2rem,1.85vw,1.7rem)/1.5 "Playfair Display",Georgia,serif!important;text-align:center!important;color:#242b2b!important;margin:0 0 24px!important;max-width:100%!important;word-break:normal!important;overflow-wrap:break-word!important;white-space:normal!important}' +
      '.pm-legacy-industry-hero__proof{font:500 13px/1.55 "Space Grotesk",Arial,sans-serif!important;text-align:center!important;color:#263d3b!important;margin:0 0 30px!important;padding:7px 10px!important;background:#fff9f0dd!important;border:1px solid #e0d3b3!important;max-width:100%!important}' +
      '.pm-legacy-industry-hero__actions{display:flex!important;align-items:center!important;justify-content:center!important;flex-wrap:wrap!important;gap:12px!important;min-width:0!important;width:100%!important}' +
      '.pm-legacy-industry-hero__actions a{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-width:0!important;max-width:100%!important;min-height:48px!important;padding:12px 19px!important;font:600 14px/1.3 "Space Grotesk",Arial,sans-serif!important;border-radius:5px!important;text-decoration:none!important;text-align:center!important;white-space:normal!important}' +
      '.pm-legacy-industry-hero__primary{background:#f8dcdc!important;color:#262626!important}' +
      '.pm-legacy-industry-hero__secondary{background:var(--pm-hero-ink)!important;color:#fff!important}' +
      '.pm-legacy-industry-hero__example{position:relative!important;min-width:0!important;max-width:100%!important;width:100%!important;align-self:center!important;padding:13px!important;border:1px solid #d7dfd9!important;border-radius:12px!important;background:#f7faf7!important;color:#253d35!important;box-shadow:0 16px 46px #1a332a22!important;overflow:hidden!important;transform:none!important}' +
      '.pm-legacy-industry-hero__example-head{display:flex!important;justify-content:space-between!important;align-items:center!important;flex-wrap:wrap!important;gap:8px!important;padding:8px 6px 14px!important;color:#254537!important;font:600 12px/1.4 "Space Grotesk",Arial,sans-serif!important}' +
      '.pm-legacy-industry-hero__example-head span{font-size:10px!important;letter-spacing:.1em!important;text-transform:uppercase!important;color:#527d68!important}' +
      '.pm-legacy-industry-hero__image-link{display:block!important;position:relative!important;width:100%!important;max-width:100%!important;aspect-ratio:1.46!important;overflow:hidden!important;border:1px solid #d9e2db!important;border-radius:5px!important;background:#e8efea!important}' +
      '.pm-legacy-industry-hero__image-link img{position:absolute!important;inset:0!important;display:block!important;width:100%!important;height:100%!important;object-fit:cover!important;object-position:top center!important}' +
      '.pm-legacy-industry-hero__view{display:inline-block!important;margin:15px 6px 3px!important;color:#254b3b!important;font:700 14px/1.4 "Space Grotesk",Arial,sans-serif!important;text-underline-offset:4px!important;overflow-wrap:break-word!important}' +
      '.pm-legacy-industry-hero__note{font:400 13px/1.5 "Space Grotesk",Arial,sans-serif!important;color:#607669!important;margin:9px 6px 5px!important}' +
      '@media(max-width:900px){.pm-legacy-industry-hero{padding:146px 0 56px!important}.pm-legacy-industry-hero__inner{grid-template-columns:minmax(0,1fr)!important;width:min(680px,calc(100% - 42px))!important;gap:30px!important}.pm-legacy-industry-hero__example{margin:0 auto!important}.pm-legacy-industry-hero__copy h1{font-size:clamp(2rem,6vw,2.75rem)!important}}' +
      '@media(max-width:560px){.pm-legacy-industry-hero{padding:180px 0 48px!important}.pm-legacy-industry-hero__inner{width:calc(100% - 30px)!important;gap:25px!important}.pm-legacy-industry-hero__copy h1{font-size:clamp(1.9rem,7.5vw,2.35rem)!important;padding:21px 15px!important}.pm-legacy-industry-hero__intro{font-size:1.17rem!important;line-height:1.5!important}.pm-legacy-industry-hero__actions{flex-direction:column!important;gap:10px!important}.pm-legacy-industry-hero__actions a{width:100%!important}.pm-legacy-industry-hero__image-link{aspect-ratio:1.35!important}.pm-legacy-industry-hero__example{padding:10px!important}.pm-legacy-industry-hero__note{font-size:12px!important}}' +
      '</style>';
    html=html.replace('</head>',heroCss+'</head>');
  }

  // Replace the original exported footer on every existing route with a
  // semantic, consistent footer shared with Blog and Our Work. Never remove
  // adjacent scripts or content.
  const oldFooter = /<section class="bde-section-26-100\b[\s\S]*?<\/section>/i;
  if (oldFooter.test(html)) html = html.replace(oldFooter, footerMarkup);
  else if (html.includes('</body>')) html = html.replace('</body>', footerMarkup + '\n</body>');

  // The homepage gallery is generated from exactly the same Markdown
  // collection as /our-work/, not the unmaintainable builder tabs.
  if (filename === 'index.html') {
    const oldGallery = /<!--PRUNUS_LEGACY_HOME_WORK_SLOT-->|<section class="bde-section-35-477\b[\s\S]*?<\/section>/i;
    if (!oldGallery.test(html)) throw new Error('Homepage Recent Work slot not found');
    html = html.replace(oldGallery,
      '<section class="pm-home-work" id="recent-work" aria-labelledby="recent-work-title">' +
      '<div class="pm-home-work__inner"><div class="pm-home-work__top"><div>' +
      '<p class="pm-work-eyebrow">Selected projects / Our work</p>' +
      '<h2 id="recent-work-title">Some of our recent work.</h2>' +
      '<p class="pm-home-work__intro">Thoughtful websites for real businesses, and a few concepts exploring what is possible.</p>' +
      '</div></div><!--PRUNUS_RECENT_WORK_CARDS-->' +
      '<a class="pm-home-work__more" href="/our-work/">See more of our recent work <span aria-hidden="true">→</span></a>' +
      '</div></section>');
    // A compact price preview sits directly below the original hero so people
    // need not hunt for commercial terms in the dropdowns.
    const pricingTeaser =
      '<aside class="pm-home-pricing" aria-label="Website and SEO pricing">' +
      '<div class="pm-home-pricing__inner"><div>' +
      '<p class="pm-home-pricing__eyebrow">Clear prices · Built for growth</p>' +
      '<p class="pm-home-pricing__headline">Your next website starts here.</p>' +
      '<p class="pm-home-pricing__detail">Websites from £995 · One hosting rate of £99/month · SEO £195/month with hosting included</p>' +
      '</div><a href="/pricing/">Explore our pricing</a> <a href="/buy-now/?brand=prunus">Buy Now</a></div></aside>';
    const heroEnd = /(<section class="bde-section-35-253\b[\s\S]*?<\/section>)/i;
    if (!heroEnd.test(html)) throw new Error('Cannot locate approved homepage hero for pricing link');
    html = html.replace(heroEnd, match => match + pricingTeaser);
    // The original hero button had a label saying See Our Work, but linked
    // to Industries. Direct it to the actual portfolio.
    html = html.replace(/(class="bde-button-35-359\b[\s\S]*?<a\b[^>]*\bhref=")\/industries\//i,
      '$1/our-work/');
  }

  // Real keyboard skip link and target; the original export had neither.
  if (/<body\b/i.test(html) && !/class=["'][^"']*pm-skip-link/.test(html)) {
    html = html.replace(/<body\b([^>]*)>/i, (match,attrs) =>
      '<body' + attrs + (/\bid=["']/.test(attrs) ? '' : ' id="top"') + '>' +
      '<a class="pm-skip-link" href="#main-content">Skip to main content</a>');
  }
  if (!/\bid=["']main-content["']/.test(html)) {
    html = html.replace(/(<\/header>[\s\S]*?<section\b)([^>]*>)/i,
      (match,begin,end) => begin + (/\bid=/.test(end) ? end.replace(/\bid=["'][^"']+["']/, 'id="main-content"') : ' id="main-content"' + end));
  }


  const currentOffers = {
    'website-design/index.html': {
      eyebrow:'Website design pricing',
      heading:'Build it properly. Keep it growing.',
      copy:'Prunus builds from £995 one-off. Every website has the same £99/month hosting option. With our £195/month ongoing SEO service, hosting is included while SEO is active.'
    },
    'seo-agency-uk/index.html': {
      eyebrow:'Ongoing SEO & growth',
      heading:'Real, ongoing SEO. £195/month.',
      copy:'Five agreed target keywords researched and tracked, two researched blogs each week, monthly website improvements and reporting, eligible Google Business Profile support and SEO-led service or location pages where appropriate. Additional keyword tracking available by arrangement. Hosting included while SEO is active; new website builds priced separately. Six-month minimum.'
    },
    'social-media-marketing-uk/index.html': {
      eyebrow:'Flexible marketing services',
      heading:'Social media support from £99/month.',
      copy:'We quote the work your business actually needs, rather than forcing you into tiers. Meta and Google Ads management start from £50/month, with advertising spend paid separately.'
    }
  };
  const offer=currentOffers[filename];
  if(offer){
    const htmlPromo='<section class="pm-growth-promo" aria-labelledby="pm-growth-heading">'+
      '<div class="pm-growth-promo__inner"><div><p>'+offer.eyebrow+'</p>'+
      '<h2 id="pm-growth-heading">'+offer.heading+'</h2>'+
      '<div class="pm-growth-promo__body">'+offer.copy+'</div></div>'+
      '<a href="/pricing/">View clear pricing <span aria-hidden="true">→</span></a></div></section>';
    // Insert immediately before the semantic footer; do not change the
    // existing page sections or interfere with the contact form.
    html=html.replace('<footer class="pm-site-footer"', htmlPromo+'<footer class="pm-site-footer"');
  }
  if(filename==='contact/index.html' && !html.includes('pricing-contact.js')){
    html=html.replace('</body>', '<script defer src="/assets/prunus-scripts/pricing-contact.js"></script>\n</body>');
  }

  // Explicit rollout gate: deploy and verify the separate portal Worker first.
  if(filename==='contact/index.html' && process.env.PUBLIC_PRUNUS_NATIVE_ENQUIRIES==='true'){
    html=html.replace('action="https://formspree.io/f/mpqenpep"','action="https://portal.prunusmedia.com/api/public/prunus-enquiry"');
    html=html.replace('<input type="hidden" name="_subject" value="New Prunus Media enquiry">','<div hidden aria-hidden="true"><label>Leave empty<input type="text" name="company_fax" tabindex="-1" autocomplete="off"></label></div><div class="cf-turnstile prunus-full" data-sitekey="0x4AAAAAAGZd2MxUcOj4XJWv" data-action="prunus-contact" data-appearance="interaction-only"></div><p id="prunus-enquiry-status" role="status" aria-live="polite" class="prunus-full" hidden></p>');
    html=html.replace('</body>','<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script><script defer src="/assets/prunus-scripts/native-enquiry.js"></script>\n</body>');
  }

  // Search semantics, non-fabricated structured data, and image accessibility.
  html = improveLegacySeo(html, filename);


  // Industry expansion: preserve approved layouts while repairing the original
  // 25 industry cards, which were exported as inert <button> elements.
  // Every destination is an actual static route; URLs stay under /industries/.
  if (filename === 'industries/index.html') {
    const byName = new Map(Object.entries(industrySlugByName)
      .map(([name,slug]) => [name.toLowerCase(), slug]));
    let linked = 0;
    html = html.replace(/<button\s+type="button"\s+class="button-atom button-atom--(primary|secondary) bde-button__button">([\s\S]*?<span class="button-atom__text">\s*Websites for\s*([^<]*?)<\/span>[\s\S]*?)<\/button>/gi,
      (whole, variant, inner, rawName) => {
        const name = rawName.replace(/&amp;/gi,'&').replace(/\s*→\s*$/, '').trim();
        const slug = byName.get(name.toLowerCase());
        if (!slug) throw new Error('Industry hub needs a real page for ' + name);
        linked++;
        return '<a href="/industries/' + slug + '/" class="button-atom button-atom--' +
          variant + ' bde-button__button" aria-label="Websites for ' + name.replace(/&/g,'&amp;') + '">' +
          inner + '</a>';
      });
    if (linked !== 25) throw new Error('Expected 25 working industry hub links, created ' + linked);

    const esc = (text) => String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const cards = additionalIndustryPages.map(item =>
      '<a class="pm-more-industries__card" href="/industries/' + item.slug + '/" ' +
      'style="--extra-ink:' + item.colors.ink + ';--extra-bg:' + item.colors.bg + ';">' +
      '<span class="pm-more-industries__swatch" aria-hidden="true"></span>' +
      '<strong>' + esc(item.label) + '</strong><span>Explore website design <span aria-hidden="true">→</span></span>' +
      '</a>').join('');
    const extra = '<section class="pm-more-industries" aria-labelledby="pm-more-industries-title">' +
      '<div class="pm-more-industries__wrap"><p class="pm-more-industries__eyebrow">More industries, same attention to detail</p>' +
      '<h2 id="pm-more-industries-title">More businesses we can build for.</h2>' +
      '<p>From architectural practices to car detailing, each sector has its own design direction and a useful website plan. We only label work as client work when it really is.</p>' +
      '<div class="pm-more-industries__grid">' + cards + '</div></div></section>';
    const css = '<style id="pm-industry-expansion-style">' +
      '.pm-more-industries{background:#faf4ee;color:#2e2e2e;padding:72px 20px;font-family:Arial,sans-serif}' +
      '.pm-more-industries__wrap{max-width:1160px;margin:auto}.pm-more-industries h2{font-family:Georgia,serif;font-size:clamp(30px,4vw,48px);margin:8px 0 12px}' +
      '.pm-more-industries p{font-size:17px;line-height:1.6;max-width:720px}' +
      '.pm-more-industries__eyebrow{font-size:11px!important;letter-spacing:.17em;text-transform:uppercase;font-weight:700}' +
      '.pm-more-industries__grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:33px}' +
      '.pm-more-industries__card{background:var(--extra-bg);color:var(--extra-ink);padding:23px;text-decoration:none;display:flex;flex-direction:column;gap:12px;min-height:145px;transition:transform .18s ease}' +
      '.pm-more-industries__card:hover{transform:translateY(-3px)}.pm-more-industries__card strong{font-size:20px}' +
      '.pm-more-industries__card>span:last-child{font-size:12px;font-weight:700}.pm-more-industries__swatch{width:45px;height:5px;background:var(--extra-ink)}' +
      '@media(max-width:800px){.pm-more-industries__grid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
      '@media(max-width:520px){.pm-more-industries__grid{grid-template-columns:1fr}.pm-more-industries{padding:42px 15px}}' +
      '</style>';
    html = html.replace('</head>', css + '</head>');
    html = html.replace('<footer class="pm-site-footer"', extra + '<footer class="pm-site-footer"');
  }

  // The homepage already advertises eight industries, but its titles were
  // plain text. Make them discoverable links without moving or restyling cards.
  if (filename === 'index.html') {
    const byName = new Map(Object.entries(industrySlugByName)
      .map(([name,slug]) => [name.toLowerCase(), slug]));
    let linked = 0;
    html = html.replace(/<h3 class="ee-imagebox-title bde-h3">([^<]+)<\/h3>/gi, (match,title) => {
      const slug = byName.get(title.trim().toLowerCase());
      if (!slug) return match;
      linked++;
      return '<h3 class="ee-imagebox-title bde-h3"><a class="pm-home-industry-link" href="/industries/' +
        slug + '/">' + title + '</a></h3>';
    });
    if (linked !== 8) throw new Error('Expected eight homepage industry links, found ' + linked);
    html = html.replace('</head>', '<style id="pm-home-industry-links-style">' +
      '.pm-home-industry-link{color:inherit!important;text-decoration:none!important}' +
      '.pm-home-industry-link:hover,.pm-home-industry-link:focus-visible{text-decoration:underline!important;text-underline-offset:4px}' +
      '</style></head>');
  }

  const editorialLinks = {
    'index.html': ['Explore website designs by industry', 'See how a family finds the right funeral branch, a driver books an MOT or a patient requests a hearing test.', ['funeral-directors','garages-mot-centres','audiologists']],
    'website-design/index.html': ['What would your customers need first?', 'Compare a call-out on a phone, a showroom visit and a tender enquiry.', ['emergency-plumbers','mobility-equipment','commercial-refrigeration']],
    'website-design/website-redesign/index.html': ['Planning a website redesign?', 'Start with the routes that already earn enquiries. A change of layout should preserve working service links, useful local pages and booking journeys.', ['opticians','boiler-installers','wills-probate']],
    'seo-agency-uk/index.html': ['Search strategy by sector', 'See how we plan pages for local jobs, repeat maintenance contracts and larger commercial projects.', ['tree-surgeons','lift-maintenance','industrial-services']],
    'seo-agency-uk/local-seo/index.html': ['Local SEO for service businesses', 'Explore how to explain where you work, what a visit costs and how to book it.', ['locksmiths','vehicle-recovery','house-clearance']],
    'seo-agency-uk/seo-content/index.html': ['See how we plan service content', 'Compare the information a buyer needs before booking a survey, a home visit or a storage unit.', ['damp-proofing','stairlift-installers','self-storage']],
    'website-design/brand-identity/index.html': ['Branding for specialist firms', 'See how your visual identity can work across project galleries, service pages and technical information.', ['fire-protection','hvac','roofing']]
  };
  if (editorialLinks[filename]) {
    const [title, copy, slugs] = editorialLinks[filename];
    const links = slugs.map(slug => {
      const label = industryPages.find(page => page.slug === slug).label.replaceAll('&','&amp;');
      return '<a href="/industries/'+slug+'/">'+label+'</a>';
    }).join('');
    const evidenceRoutes = {
      'index.html': ['residential-roofing-and-fascias','pp-power-detailing','response-training'],
      'website-design/index.html': ['residential-roofing-and-fascias','pp-power-detailing','response-training'],
      'website-design/website-redesign/index.html': ['residential-roofing-and-fascias','pp-power-detailing','response-training'],
      'seo-agency-uk/index.html': ['residential-roofing-and-fascias','pp-power-detailing','response-training'],
      'seo-agency-uk/local-seo/index.html': ['residential-roofing-and-fascias','pp-power-detailing'],
      'seo-agency-uk/seo-content/index.html': ['pp-power-detailing','response-training'],
      'website-design/brand-identity/index.html': ['residential-roofing-and-fascias']
    };
    const evidenceLabels = {'residential-roofing-and-fascias':'Residential Roofing &amp; Fascias','pp-power-detailing':'PP Power Detailing','response-training':'Response Training'};
    const proofLinks = evidenceRoutes[filename]?.map(slug=>'<a href="/our-work/'+slug+'/">'+evidenceLabels[slug]+' case study</a>').join('') || '';
    const proofPanel = proofLinks ? '<div class="pm-sector-evidence-links"><h3>Real client case studies</h3><p>See the completed website rebuilds and how we measure search visibility.</p><div>'+proofLinks+'<a href="/our-work/#case-studies">All case studies</a></div></div>' : '';
    const panel = '<section class="pm-sector-paths"><h2>'+title+'</h2><p>'+copy+'</p><div>'+links+'<a href="/industries/">All industries →</a></div>'+proofPanel+'</section>';
    html=html.replace('<footer class="pm-site-footer"',panel+'<footer class="pm-site-footer"');
    html=html.replace('</head>', '<style>.pm-sector-paths{background:#f3f4ef;color:#1a3b31;text-align:center;padding:56px 6%}.pm-sector-paths h2{font:500 clamp(27px,4vw,42px)/1.14 Georgia,serif;margin:0}.pm-sector-paths p{max-width:680px;margin:18px auto;font:17px/1.5 Arial,sans-serif}.pm-sector-paths a{display:inline-block;color:inherit;margin:8px 12px;font:600 15px/1.4 Arial,sans-serif;text-decoration:underline;text-underline-offset:4px}.pm-sector-evidence-links{max-width:820px;margin:30px auto 0;padding-top:27px;border-top:1px solid #ccd7cd}.pm-sector-evidence-links h3{font:500 clamp(22px,3vw,32px)/1.25 Georgia,serif;margin:0}.pm-sector-evidence-links p{margin:12px auto 4px}</style></head>');
  }

  // Publish precise portfolio associations on the three legacy industry pages.
  // Charley Hayes is wellness design, NOT a verified physiotherapy/clinic client.
  const legacyIndustryExamples = {
    'industries/accountants/index.html': [
      'Planning an accountancy website redesign? Explore how Easy Cloud Accounting separates bookkeeping, tax returns and company formation. We can map your existing service URLs and redirects before moving the site.',
      '/our-work/easy-cloud-accounting/', 'View the accountancy website concept'
    ],
    'industries/physiotherapists/index.html': [
      'Related wellness website design: Charley Hayes SMR. This is archived design work, not a claim that the business was a physiotherapy clinic.',
      '/our-work/charley-hayes-smr/', 'View Charley Hayes project'
    ],
    'industries/private-clinics/index.html': [
      'Related practitioner-led wellness design: Charley Hayes SMR. This is archived work, not a completed private-clinic client case study.',
      '/our-work/charley-hayes-smr/', 'View related work'
    ]
  };
  if (legacyIndustryExamples[filename]) {
    const [copy,url,label] = legacyIndustryExamples[filename];
    const note = '<section class="pm-legacy-industry-example" aria-label="Relevant example work">' +
      '<div><p>EXAMPLE WEBSITES / PORTFOLIO</p><h2>Explore a related project.</h2>' +
      '<p>' + copy + '</p><a href="' + url + '">' + label + ' <span aria-hidden="true">→</span></a>' +
      (filename === 'industries/private-clinics/index.html' ? '<p>Related aesthetic practice website concept: Ioana Aesthetics London. This is an independent concept, not a commissioned private-clinic website.</p><a href="https://ioana-aesthetics-london.pages.dev/" rel="nofollow noopener noreferrer" target="_blank">View the related aesthetic practice concept</a>' : '') +
      '</div></section>';
    const css = '<style id="pm-legacy-industry-example-css">' +
      '.pm-legacy-industry-example{background:#faf4ee;color:#2e2e2e;padding:62px 20px}' +
      '.pm-legacy-industry-example>div{max-width:1040px;margin:auto}' +
      '.pm-legacy-industry-example h2{font:500 clamp(28px,4vw,44px)/1.2 Georgia,serif;margin:15px 0}' +
      '.pm-legacy-industry-example p{font:400 18px/1.6 Arial,sans-serif;max-width:730px}' +
      '.pm-legacy-industry-example p:first-child{font-size:11px;letter-spacing:.15em;font-weight:700}' +
      '.pm-legacy-industry-example a{color:#264a40;font-weight:700;text-underline-offset:4px}' +
      '</style>';
    html=html.replace('</head>',css+'</head>');
    html=html.replace('<footer class="pm-site-footer"',note+'<footer class="pm-site-footer"');
  }

  // Preserve existing DOM layout while independent interactions replace the
  // exported builder's runtime.

  const scripts = '<script defer src="/assets/prunus-scripts/prunus-interactions.js?v=directory-1"></script>' +
    '<script defer src="/assets/prunus-scripts/prunus-faq.js?v=native-faq-20261112"></script>' +
    '<script defer src="/assets/prunus-scripts/prunus-cursor.js"></script>';
  if (html.includes('</body>')) html = html.replace('</body>', scripts + '\n</body>');
  // In critical inline CSS the keyboard-only link is visually clipped by
  // default. This prevents a permanently visible link if Cloudflare/browser
  // caches an older shared stylesheet or the external CSS arrives late.
  // Clipping instead of display:none retains keyboard focusability.
  const skipLinkCriticalCss = '<style id="pm-skip-link-critical">' +
    '.pm-skip-link:not(:focus):not(:focus-visible){' +
    'position:absolute!important;top:0!important;left:0!important;' +
    'width:1px!important;height:1px!important;padding:0!important;' +
    'margin:-1px!important;border:0!important;overflow:hidden!important;' +
    'white-space:nowrap!important;clip:rect(0,0,0,0)!important;' +
    'clip-path:inset(50%)!important;transform:none!important;}' +
    '.pm-skip-link:focus,.pm-skip-link:focus-visible{' +
    'display:inline-block!important;position:fixed!important;top:12px!important;' +
    'left:12px!important;z-index:2147483000!important;width:auto!important;' +
    'height:auto!important;padding:11px 18px!important;margin:0!important;' +
    'overflow:visible!important;clip:auto!important;clip-path:none!important;' +
    'white-space:normal!important;transform:none!important;' +
    'background:#2e2e2e!important;color:#fff!important;' +
    'border:2px solid #fff!important;outline:3px solid #eccd82!important;}' +
    '</style>';
  if (html.includes('</head>')) html = html.replace('</head>', skipLinkCriticalCss + '\n</head>');
  if (html.includes('</head>')) html = html.replace('</head>',
    '<link rel="stylesheet" href="/assets/prunus-styles/components.css?v=directory-1">\n' +
    '<link rel="stylesheet" href="/assets/prunus-styles/navigation.css?v=directory-1">\n' +
    '<link rel="stylesheet" href="/assets/prunus-styles/faq.css?v=native-faq-20261112">\n' +
    '<link rel="stylesheet" href="/assets/prunus-styles/portfolio.css">\n' +
    '<link rel="stylesheet" href="/assets/prunus-styles/footer.css">\n</head>');

  // Mobile Safari can expand the layout viewport to accommodate transformed
  // off-screen content, then snap back as entrance animations complete.
  // Establish a viewport boundary before paint, without disabling zoom or
  // creating an extra vertical scroll container on modern browsers.
  const mobileViewportCss = '<style id="pm-mobile-viewport-critical">' +
    '@media(max-width:1023px){' +
    'html,body{max-width:100%;overflow-x:hidden;}' +
    '@supports(overflow:clip){html,body{overflow-x:clip;}}' +
    '}' +
    '@media(max-width:1023px) and (prefers-reduced-motion:no-preference){' +
    'html.prunus-motion-active [data-prunus-reveal]:not(.prunus-revealed){' +
    'transform:translate3d(0,18px,0)!important;}' +
    '}' +
    '</style>';
  html = html.replace('</head>', mobileViewportCss + '\n</head>');

  return html;
}
