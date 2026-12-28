/* Owner-only metrics; no raw learner emails, session tokens or progress payloads leave this module. */
const courses = [
  {name:'Thai', slug:'thai', progress:'progress', sessions:'sessions'},
  {name:'Burmese', slug:'burmese', progress:'burmese_progress', sessions:'burmese_sessions'},
  {name:'Karen', slug:'karen', progress:'karen_progress', sessions:'karen_sessions'},
  {name:'Punjabi', slug:'punjabi', progress:'punjabi_accounts', sessions:'punjabi_sessions'}
];
const cte = `WITH t AS (SELECT lower(trim(email)) email FROM progress UNION SELECT lower(trim(email)) FROM sessions),
 b AS (SELECT lower(trim(email)) email FROM burmese_progress UNION SELECT lower(trim(email)) FROM burmese_sessions),
 k AS (SELECT lower(trim(email)) email FROM karen_progress UNION SELECT lower(trim(email)) FROM karen_sessions),
 all_emails AS (SELECT email FROM t UNION SELECT email FROM b UNION SELECT email FROM k UNION SELECT lower(trim(email)) FROM punjabi_emails)`;
const valid = "instr(email,'@')>1 AND instr(substr(email,instr(email,'@')+1),'.')>1";
const mask = "substr(email,1,1)||'***@'||substr(email,instr(email,'@')+1,1)||'***'";
async function results(db, sql, ...params) {
  const statement = db.prepare(sql);
  return (await (params.length ? statement.bind(...params) : statement).all()).results;
}
export async function languageStats(db, now = Date.now(), page = 1) {
  const today = new Date(now).toISOString().slice(0,10);
  const since = new Date(now-29*86400000).toISOString().slice(0,10);
  const offset = (page-1)*50;
  const counts = await Promise.all(courses.map(async c => {
    const punjabi = c.slug==='punjabi';
    const emailSource = punjabi ? 'SELECT lower(trim(email)) email FROM punjabi_emails' :
      `SELECT lower(trim(email)) email FROM ${c.progress} UNION SELECT lower(trim(email)) FROM ${c.sessions}`;
    const [row] = await results(db,`WITH e AS (${emailSource}) SELECT
      (SELECT count(*) FROM e WHERE ${valid}) AS emails,
      (SELECT count(*) FROM ${c.progress}) AS saved_accounts,
      (SELECT count(DISTINCT ${punjabi?'account_id':'email'}) FROM ${c.sessions} WHERE expires>?) AS signed_in`,now);
    return {name:c.name,slug:c.slug,...row};
  }));
  const [total] = await results(db,cte+` SELECT count(*) AS unique_emails FROM all_emails WHERE ${valid}`);
  const emails = await results(db,cte+` SELECT ${mask} AS masked_email,
    EXISTS(SELECT 1 FROM t WHERE t.email=a.email) AS thai,
    EXISTS(SELECT 1 FROM b WHERE b.email=a.email) AS burmese,
    EXISTS(SELECT 1 FROM k WHERE k.email=a.email) AS karen,
    EXISTS(SELECT 1 FROM punjabi_emails p WHERE lower(trim(p.email))=a.email) AS punjabi
    FROM all_emails a WHERE ${valid} ORDER BY email LIMIT 50 OFFSET ?`,offset);
  const [tracking] = await results(db,"SELECT started_at FROM language_stats_settings WHERE id=1");
  const daily = await results(db,"SELECT day,course,signins,syncs FROM language_daily_stats WHERE day>=? AND day<=? ORDER BY day DESC,course",since,today);
  return {unique_emails:total.unique_emails,courses:counts,emails,page,page_size:50,tracking_started_at:tracking?.started_at||null,daily,today,since,as_of:new Date(now).toISOString()};
}
