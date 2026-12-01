-- Initial owner-editable SEO target planning for Prunus Media only.
-- These keywords are strategic hypotheses grounded in existing live routes,
-- not measured search volumes, difficulty scores or guaranteed opportunities.
-- Existing user choices win; never overwrite an existing keyword.
INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000001',id,'website design for accountants','website design for accountants','commercial',
 'high','/industries/accountants/','Professional services','Strategic target from the existing industry page; validate demand and intent using GSC or a keyword provider.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000002',id,'website design for training providers','website design for training providers','commercial',
 'high','/industries/training-providers/','United Kingdom','Priority industry. Do not infer volume or keyword difficulty without verified provider data.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000003',id,'website design for dentists','website design for dentists','commercial',
 'high','/industries/dentists/','United Kingdom','Priority professional-services niche; validate relevance using measured searches.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000004',id,'web design for aesthetic clinics','web design for aesthetic clinics','commercial',
 'high','/industries/aesthetic-clinics/','United Kingdom','Commercial niche suggestion, not a verified high-volume keyword.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000005',id,'website design for physiotherapists','website design for physiotherapists','commercial',
 'medium','/industries/physiotherapists/','United Kingdom','Existing industry landing page; evaluate actual queries before expanding content.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000006',id,'website design for roofing companies','website design for roofing companies','commercial',
 'high','/industries/roofing/','United Kingdom','Trade example supported by live portfolio; validate actual Google demand.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000007',id,'website design for florists','website design for florists','commercial',
 'medium','/industries/florists/','United Kingdom','Existing industry page; priority is a planning hypothesis.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000008',id,'websites for high end trades','websites for high end trades','commercial',
 'medium','/industries/high-end-trades/','United Kingdom','Evaluate language searchers actually use; avoid assuming this exact phrasing has demand.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000009',id,'seo agency uk','seo agency uk','commercial',
 'high','/seo-agency-uk/','United Kingdom','Core commercial SEO services term; broad and likely competitive but not yet externally benchmarked.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000010',id,'website design uk','website design uk','commercial',
 'high','/website-design/','United Kingdom','Core website-design category; treat broad commercial intent as a research hypothesis.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000011',id,'website redesign services','website redesign services','commercial',
 'medium','/website-design/website-redesign/','United Kingdom','Existing redesign page, test intent and queries before editorial changes.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');

INSERT OR IGNORE INTO seo_target_keywords
 (id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status)
 SELECT 'f0aa0000-0000-4000-8000-000000000012',id,'websites for car detailing businesses','websites for car detailing businesses','commercial',
 'medium','/industries/car-detailing/','United Kingdom','Specialist trade niche; evaluate wording against actual Search Console terms.','active'
 FROM clients WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com');
