// Small deterministic vector PDF renderer. No external API or paid renderer.
const themes={roofing:['#182f3a','#1c4e90','#edf2f5'],detailing:['#0a1012','#177f80','#e9eeee'],
 training:['#18382a','#365d48','#eaf3ed'],caring:['#343e2b','#63734a','#f6f2f3'],pawprints:['#344338','#62765c','#faf8f5'],prunus:['#343e2b','#63734a','#f8f2e9']};
const rgb=c=>[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(3)).join(' ');
const ascii=x=>String(x??'').replace(/[\u2013\u2014]/g,'-').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/£/g,'GBP ').replace(/[^\x20-\x7e]/g,' ');
const esc=x=>ascii(x).replace(/[\\()]/g,'\\$&');
const n=x=>Number.isFinite(x)?new Intl.NumberFormat('en-GB').format(x):'Not available';
const wrap=(s,len=75)=>{let lines=[],line='';for(const word of ascii(s).split(/\s+/)){if(line&&line.length+word.length+1>len){lines.push(line);line='';}line+=(line?' ':'')+word;}if(line)lines.push(line);return lines;};
export function reportPDF(record){
 const data=typeof record.payload==='string'?JSON.parse(record.payload):record.payload;
 const [dark,accent,pale]=themes[record.theme]||themes.prunus;
 const pages=[];let page,yy;
 function box(x,y,w,h,color){page.push(rgb(color)+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f');}
 function txt(x,y,label,size=12,bold=false,color=dark){page.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+x+' '+(842-y)+' Tm ('+esc(label)+') Tj ET');}
 function paragraph(str,x=38,max=83,size=12){for(const line of wrap(str,max)){if(yy>774)start('Continued','Additional report notes');txt(x,yy,line,size);yy+=size+6;}yy+=9;}
 function start(title,sub){page=[];pages.push(page);box(0,0,595,62,dark);txt(38,30,ascii(data.name).slice(0,49),ascii(data.name).length>36?12:15,true,'#ffffff');txt(450,29,'PRUNUS MEDIA',11,true,'#ffffff');txt(38,48,data.domain,10,false,'#ffffff');txt(38,100,title,26,true);txt(38,123,sub,11,false);yy=152;}
 function heading(s){if(yy>740)return;txt(38,yy,s,17,true,accent);yy+=26;}
 function card(x,y,w,val,label,help){box(x,y,w,90,pale);txt(x+14,y+36,val,val.length>15?15:28,true,accent);txt(x+14,y+59,label,13,true);txt(x+14,y+77,help,9);}
 function bars(rows,label,field){const shown=rows.slice(0,6),max=Math.max(1,...shown.map(r=>Number(r[field])||0));for(const r of shown){txt(38,yy,ascii(r[label]).slice(0,40),11);box(245,yy-10,Math.round(240*(Number(r[field])||0)/max),12,accent);txt(500,yy,n(r[field]),11,true);yy+=24;}yy+=8;}
 const g=data.analytics||{},s=data.search||{};
 const from=record.period_start,to=record.period_end;
 start(record.kind==='seo'?'Website & SEO report':'Website care report',from+' to '+to+' | '+(record.status==='draft'?'DRAFT FOR REVIEW':'Client report'));
 box(38,145,519,124,accent);txt(55,198,n(data.enquiries),44,true,'#ffffff');txt(55,230,'Recorded website enquiries',18,true,'#ffffff');txt(55,250,'Portal forms only; not confirmed jobs.',10,false,'#ffffff');
 card(38,286,252,s.status==='ready'?n(s.current.impressions):'Not available','Google search appearances','Search Console');
 card(305,286,252,s.status==='ready'?n(s.current.clicks):'Not available','Google search clicks','Search Console');
 card(38,390,252,g.status==='ready'?n(g.current.users):'Not available','Active visitors','Google Analytics');
 card(305,390,252,g.status==='ready'?n(g.current.pageViews):'Not available','Page views','Google Analytics');
 yy=518;heading('What this means');paragraph(record.summary||'Review these measured figures with your website manager. Search appearances, clicks and enquiries describe different things.');
 heading('Next steps');paragraph(record.next_steps||'Review the current figures, maintain website health and agree priorities for the next reporting period.');
 start('Search & visitor activity','Measured sources shown separately');
 if(s.status==='ready'){heading('Google search visibility');paragraph('Search Console '+s.period.start+' to '+s.period.end+'. '+n(s.current.clicks)+' clicks / '+n(s.current.impressions)+' appearances. Average position '+(s.current.impressions?n(s.current.position):'not available')+'.');if(s.previous&&s.previousPeriod){paragraph('Previous '+s.previousPeriod.start+' to '+s.previousPeriod.end+': '+n(s.previous.clicks)+' clicks and '+n(s.previous.impressions)+' appearances.');}bars(s.queries||[],'query','impressions');}
 else {heading('Google Search Console');paragraph('Data unavailable or not connected for this reporting period.');}
 if(g.status==='ready'){heading('Where visits came from');paragraph('Google Analytics '+g.period.start+' to '+g.period.end+'. '+n(g.current.sessions)+' sessions.');if(g.previous&&g.previousPeriod)paragraph('Previous '+g.previousPeriod.start+' to '+g.previousPeriod.end+': '+n(g.previous.sessions)+' sessions.');bars(g.channels||[],'channel','sessions');}
 else {heading('Google Analytics');paragraph('Not connected or unavailable. No inferred traffic totals.');}
 if(record.format==='detailed'){start('Search detail & top pages','Google search and consented website visits');if(s.status==='ready'){heading('Leading search queries');for(const r of (s.queries||[]).slice(0,10)){txt(38,yy,ascii(r.query).slice(0,48),10);txt(350,yy,n(r.clicks)+' clicks',10);txt(425,yy,n(r.impressions)+' impr.',10);txt(505,yy,'#'+n(r.position),10);yy+=21;}yy+=14;}if(g.status==='ready'){heading('Top landing pages');bars(g.landingPages||[],'path','sessions');heading('Engagement');paragraph('Engagement rate: '+Math.round(g.current.engagementRate*100)+'%. Active users and sessions are not equivalent.');}}
 start('Work completed & priorities','Verified publication records and owner review');
 heading('Published website articles');paragraph(data.contentStatus==='connected'?(data.published.length?data.published.length+' articles verified in the publishing schedule.':'No articles recorded in the publishing schedule for this period.'):'Publishing records unavailable or not enrolled.');for(const p of (data.published||[]).slice(0,12)){paragraph(p.date+' | '+p.title,38,84,10);if(yy>550)break;}
 heading('Upcoming work');for(const p of (data.planned||[]).slice(0,5)){paragraph(p.date+' | '+p.title,38,84,10);if(yy>675)break;}
 if(yy<700){heading('Other activity');paragraph(record.next_steps||'Owner review required for work not captured by the connected data sources.',38,83,11);}
 const footer=['Sources: Google Search Console, Google Analytics, portal enquiries and verified editorial records.','Missing figures are not zero. Revenue or bookings are not inferred.'];
 for(let i=0;i<pages.length;i++){page=pages[i];txt(38,798,footer[0],8);txt(38,809,footer[1],8);txt(38,830,from+' - '+to,9,true);txt(525,830,(i+1)+' / '+pages.length,9,true,accent);}
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
 const kids=[];for(const cmds of pages){const id=objects.length+1; kids.push(id+' 0 R');const stream=cmds.join('\n');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');}
 objects[1]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return new TextEncoder().encode(pdf);
}
