import { industryDirectory, industryCount } from '../data/industry-directory.mjs';
import { escapeHtml } from './portfolio-ui.mjs';

const build = [
  ['Website design', '/website-design/'],
  ['Website redesign', '/website-design/website-redesign/'],
  ['Ecommerce websites', '/website-design/ecommerce-website-design/'],
  ['Landing pages', '/website-design/landing-page-design/'],
  ['Website care & hosting', '/website-design/website-care-hosting/'],
  ['Website reviews', '/website-design/website-review/'],
  ['Brand identity', '/website-design/brand-identity/']
];
const marketing = [
  ['SEO services', '/seo-agency-uk/'],
  ['Local SEO', '/seo-agency-uk/local-seo/'],
  ['Technical SEO', '/seo-agency-uk/technical-seo/'],
  ['SEO content', '/seo-agency-uk/seo-content/'],
  ['Content creation', '/website-design/content-creation/'],
  ['Social media marketing', '/social-media-marketing-uk/'],
  ['Free SEO audit', '/seo-agency-uk/free-seo-audit/']
];
const work = [
  ['Website portfolio', '/our-work/'],
  ['Concept websites', '/our-work/concepts/'],
  ['Roofing case study', '/our-work/#prunus-work-roofing']
];
const about = [
  ['About Prunus Media', '/about/'],
  ['Blog & insights', '/blog/'],
  ['Email the team', 'mailto:contactprunusmedia@gmail.com?subject=Website%20Design%20Quote%20Request']
];

function links(items) {
  return '<ul>' + items.map(([label, url]) =>
    '<li class="prunus-added-dropdown-item"><a href="' + escapeHtml(url) + '">' +
      escapeHtml(label) + '</a></li>'
  ).join('') + '</ul>';
}
function dropdown(id, title, content) {
  return `<details class="pm-nav-group pm-nav-${id}" name="pm-navigation">
    <summary>${title}</summary>
    <div class="pm-nav-panel">${content}</div>
  </details>`;
}

const services = `<div class="pm-nav-columns">
    <div><strong>Design &amp; development</strong>${links(build)}</div>
    <div><strong>SEO &amp; marketing</strong>${links(marketing)}</div>
  </div>
  <a class="pm-nav-feature" href="/buy-now/?brand=prunus">Choose a website package</a>`;
const industries = `<a class="pm-nav-feature" href="/industries/#browse-industries">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    Search all ${industryCount} industries
  </a>${links(industryDirectory.map(group => [group.heading, '/industries/#group-' + group.key]))}`;

// The same navigation is rendered into the original exports and the Astro shell.
export const siteHeader = `<header class="pm-site-header">
  <div class="pm-nav-bar">
    <a class="pm-nav-home" href="/" aria-label="Prunus Media home">
      <img src="/wp-content/uploads/2024/08/Copy-of-PRUNUS-MEDIA-300x300.png" width="64" height="64" alt="" fetchpriority="high">
      <span>Prunus Media</span>
    </a>
    <button class="pm-nav-toggle" type="button" aria-expanded="false" aria-label="Open menu" aria-controls="pm-main-nav">
      <span></span><span></span><span></span>
    </button>
    <nav id="pm-main-nav" aria-label="Main">
      <div class="pm-nav-sections">
        ${dropdown('services', 'Services', services)}
        ${dropdown('industries', 'Industries', industries)}
        ${dropdown('work', 'Our Work', links(work))}
        <a class="pm-nav-price" href="/pricing/">Pricing</a>
        ${dropdown('about', 'About', links(about))}
      </div>
      <div class="pm-nav-actions">
        <a class="pm-client-signin" href="/client-login/">Sign in</a>
        <a class="pm-nav-project" href="/contact/">Start a Project</a>
      </div>
    </nav>
  </div>
  <noscript><style>@media(max-width:999px){
    .pm-site-header{position:relative}
    .pm-site-header .pm-nav-bar{display:block}
    .pm-site-header .pm-nav-toggle{display:none}
    .pm-site-header #pm-main-nav{display:block;position:static;max-height:none}
  }</style></noscript>
</header>`;
