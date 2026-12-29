import { strict as assert } from 'node:assert';
import { industryDirectory, industryCount } from '../src/data/industry-directory.mjs';

// Test both the transformed legacy source and the HTML that actually ships.
export function checkNavigation(header, route) {
  const once = pattern => assert.equal((header.match(pattern) || []).length, 1,
    route + ' expected one ' + pattern);
  once(/<nav id="pm-main-nav"/g);
  once(/<button class="pm-nav-toggle"[^>]*aria-controls="pm-main-nav"/g);
  once(/<img\b/g);
  once(/Copy-of-PRUNUS-MEDIA-300x300\.png/g);
  once(/href="\/pricing\/"/g);
  once(/class="pm-nav-price" href="\/pricing\/"/g);
  once(/class="pm-nav-project" href="\/contact\/"/g);
  once(/href="\/client-login\/"/g);
  assert.doesNotMatch(header, /breakdance-menu|href="\/industries\/[a-z]/, route);
  const groups = [...header.matchAll(/<details class="pm-nav-group pm-nav-(\w+)"[^>]*>([\s\S]*?)<\/details>/g)];
  assert.deepEqual(groups.map(match => match[1]), ['services','industries','work','about'], route);
  const links = Object.fromEntries(groups.map(([,key,html]) =>
    [key,[...html.matchAll(/href="([^"]+)"/g)].map(match => match[1])]));
  assert.deepEqual(links.industries, ['/industries/#browse-industries',
    ...industryDirectory.map(group => '/industries/#group-' + group.key)], route);
  assert.ok(header.includes('Search all ' + industryCount + ' industries'), route);
  for (const url of ['/website-design/', '/seo-agency-uk/technical-seo/', '/seo-agency-uk/free-seo-audit/']) {
    assert.ok(links.services.includes(url), route + ' missing service ' + url);
  }
  assert.deepEqual(links.work, ['/our-work/', '/our-work/concepts/', '/our-work/#prunus-work-roofing'], route);
  assert.ok(links.about.includes('/blog/') && links.about.includes('/about/'), route);
}

export function checkDestinations(pages) {
  const routes = new Map(pages.map(({name,source}) => [name === '//' ? '/' : name, source]));
  const header = routes.get('/').match(/<header\b[^>]*>[\s\S]*?<\/header>/i)[0];
  for (const [,url] of header.matchAll(/href="(\/[^"]*)"/g)) {
    const { pathname, hash } = new URL(url, 'https://prunusmedia.com');
    const target = routes.get(pathname);
    assert.ok(target, 'Missing menu destination ' + url);
    if (hash) assert.ok(target.includes('id="' + hash.slice(1) + '"'), 'Missing section ' + url);
  }
  const directory = routes.get('/industries/');
  const cards = [...directory.matchAll(/<a class="pm-industry-directory__link"[^>]*href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(cards, industryDirectory.flatMap(group => group.pages.map(page =>
    '/industries/' + page.slug + '/')), 'Directory links and order');
  for (const url of cards) assert.ok(routes.has(url), 'Missing industry page ' + url);
}
