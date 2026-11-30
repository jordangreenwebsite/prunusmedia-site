-- Keep the existing personalised ref while switching to the verified branded Pages domain.
UPDATE website_sales_prospects SET preview_url='https://route8-demo.prunusmedia.com/' WHERE preview_url='https://route8-barber-shop.pages.dev/' AND brand='prunus' AND NOT EXISTS (SELECT 1 FROM website_sales_prospects WHERE preview_url='https://route8-demo.prunusmedia.com/');
