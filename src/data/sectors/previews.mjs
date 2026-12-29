import { sectors } from './index.mjs';
import { studies } from './studies.mjs';
import refs from './public-refs.json' with { type: 'json' };

// These are public offer references, not checkout credentials. A slug-only purchase
// would select the UK Trades host. Each Prunus design has its own offer entry.
export const previews = sectors.map(({slug,label}) => {
  const study = studies[slug];
  if (!study || !/^[0-9a-f]{64}$/.test(refs[slug] || '')) throw Error('Missing preview or reference for ' + slug);
  const url = '/concept-websites/' + slug + '/';
  return {
    ...study, slug, label, url,
    screenshot: '/images/design-studies/previews/' + slug + '.webp',
    checkout: '/buy-now/?brand=prunus&ref=' + refs[slug],
    industry: '/industries/' + slug + '/'
  };
});
