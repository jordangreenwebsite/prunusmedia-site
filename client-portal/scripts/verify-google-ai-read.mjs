// One opt-in pre-deploy proof using the already-configured, read-only service account.
// Never print credentials, client IDs, report rows, or private performance figures.
import {gscToken,querySearchConsole} from '../src/gsc.js';
const env={GSC_SERVICE_ACCOUNT_JSON:process.env.PORTAL_GSC_SERVICE_ACCOUNT_JSON};
const property='sc-domain:prunusmedia.com';
const last=new Date(Date.now()-3*86400000).toISOString().slice(0,10);
const first=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
try {
  const token=await gscToken(env);
  if(!token)throw Error('Missing existing service credential.');
  const filter='(?i)^https://(?:www\\.)?prunusmedia\\.com(?:/|$)';
  const response=await querySearchConsole(token,property,first,last,[],1,filter,'generativeAi');
  const row=response.rows?.[0];
  if(!row||Object.hasOwn(row,'position')||!(row.impressions>0)||!Number.isFinite(row.clicks)||!Number.isFinite(row.ctr))
    throw Error('No demonstrable AI-scope report.');
  console.log('Verified real Google AI-scoped, host-filtered metrics using the existing service account.');
} catch {
  console.error('Google AI report verification failed; production deployment stopped.');
  process.exitCode=1;
}
