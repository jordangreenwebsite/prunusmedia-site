import { previews } from './sectors/previews.mjs';
import { sectors } from './sectors/index.mjs';
/** Prunus Media industry-page content. Only verified portfolio work is linked. */
export const industryPages = [
  ...sectors.map(page => {
    const design = previews.find(item => item.slug === page.slug);
    return {
      ...page, work: [], headline: design.headline, study: design,
      colors: { ink: design.ink, bg: design.paper, accent: design.accent },
      demo: { name: design.name, url: design.url, screenshot: design.screenshot, status:'concept' }
    };
  }),
  {
    "slug": "financial-services",
    "seoDescription": "Websites for financial advisers and planners. Introduce your advisers, explain fees and help prospective clients arrange a first meeting.",
    "label": "Financial Services",
    "group": "professional",
    "layout": "quiet",
    "colors": {
      "ink": "#172E37",
      "bg": "#EFF3F0",
      "accent": "#B8CDBE"
    },
    "headline": "A calmer, more credible first impression for financial services.",
    "intro": "People want to know who they are trusting, what advice is available and whether the firm is appropriate for their circumstances.",
    "decision": "Separate the firm's services, client types, advisers and regulatory information. Explain the consultation process without promising outcomes.",
    "seo": "Research the precise services and locations the firm is permitted to promote. Clear, reviewed content matters more than financial buzzwords.",
    "pages": [
      "Service and advice pages",
      "Adviser profiles",
      "Who we help",
      "Fees and process",
      "Compliance information"
    ],
    "features": [
      "Consultation enquiries",
      "Document downloads",
      "Secure portal links",
      "Accessible disclosures"
    ],
    "work": [],
    "image": "/wp-content/uploads/2026/06/financial-services-scaled.jpg",
    "seoH1": "Financial Services Website Design for UK Firms",
    "seoH2": "Financial services websites built around credibility and clear information"
  },
  {
    "slug": "dentists",
    "seoDescription": "Dental website design for UK practices, with treatment pages, local SEO, new patient information and a direct route to your booking system.",
    "label": "Dentists",
    "group": "professional",
    "layout": "clinical",
    "colors": {
      "ink": "#25434C",
      "bg": "#F0F7F6",
      "accent": "#9ECAC4"
    },
    "headline": "A dentist's website should make the next appointment feel straightforward.",
    "intro": "Patients compare treatments, costs, availability and the team long before they telephone reception.",
    "decision": "Give each appropriate treatment its own explanation and connect fees, the clinicians, locations and booking to the decision.",
    "seo": "Local dentist and treatment searches need accurate practice-specific pages, clear contact information and clinically checked copy.",
    "pages": [
      "General dentistry",
      "Cosmetic treatments",
      "Emergency appointments",
      "Our dentists",
      "Fees and finance"
    ],
    "features": [
      "Appointment booking",
      "New patient information",
      "Accessible practice details",
      "Treatment FAQs"
    ],
    "work": [],
    "image": null,
    "seoH1": "Website Design for Dentists and Dental Practices",
    "seoH2": "Dental practice websites that help patients find the right treatment"
  },
  {
    "slug": "law-firms",
    "seoDescription": "Websites for solicitors and law firms. Connect each practice area to the right solicitor, explain fees and help prospective clients make an enquiry.",
    "label": "Law Firms",
    "group": "professional",
    "layout": "quiet",
    "colors": {
      "ink": "#24324A",
      "bg": "#F4F1EB",
      "accent": "#BCA77C"
    },
    "headline": "Make complex legal services easier to understand.",
    "intro": "A potential client needs to know whether the firm handles their matter, which solicitor will help and what happens next.",
    "decision": "Build distinct practice-area pages, clear team profiles, office information and plain-English routes to enquiry.",
    "seo": "Target real practice-area intent and relevant jurisdictions, with qualified review and careful treatment of regulated claims.",
    "pages": [
      "Practice areas",
      "Solicitor profiles",
      "Our approach",
      "Office locations",
      "Pricing and transparency"
    ],
    "features": [
      "Confidential enquiry forms",
      "Consultation requests",
      "Resource guides",
      "Careful regulatory disclosures"
    ],
    "work": [],
    "image": "/wp-content/uploads/2026/06/lawyer-scaled.jpg",
    "seoH1": "Law Firm Website Design for Solicitors",
    "seoH2": "Clear legal service pages that help prospective clients make enquiries"
  },
  {
    "slug": "training-providers",
    "seoDescription": "Web design for training providers with course listings, dates, booking links and separate routes for individuals and group organisers.",
    "label": "Training Providers",
    "group": "professional",
    "layout": "warm",
    "colors": {
      "ink": "#20483F",
      "bg": "#EFF3E8",
      "accent": "#A8C79B"
    },
    "headline": "Courses should be easy to find and easy to book.",
    "intro": "Employers want the right qualification, location, training format, availability and price without searching a confusing prospectus.",
    "decision": "Give each accredited course, booking method, training location and employer programme a proper place.",
    "seo": "Search demand often splits between course type, accreditation and location. Explain actual awarding arrangements accurately.",
    "pages": [
      "Individual courses",
      "Public course calendar",
      "On-site training",
      "Accreditations",
      "Employer training"
    ],
    "features": [
      "Booking integration",
      "Course dates",
      "Group enquiries",
      "Certificates and reminders"
    ],
    "work": [
      {
        "slug": "response-training",
        "label": "Live client case study",
        "description": "A rebuilt training website with clearer public course and group-training routes, branded booking and ongoing SEO."
      },
      {
        "slug": "prunus-certificates",
        "label": "Related software",
        "description": "Our own training-management platform, not a training-provider client site."
      }
    ],
    "image": "/wp-content/uploads/2026/06/coaching-scaled.jpg",
    "seoH1": "Training Provider Website Design and Course Booking",
    "seoH2": "Training websites that make courses, dates and bookings easier to find"
  },
  {
    "slug": "estate-agents",
    "seoDescription": "Estate agent websites with property listings, local area guides and valuation requests for sellers and landlords. Explore the design and SEO plan.",
    "label": "Estate Agents",
    "group": "property",
    "layout": "architectural",
    "colors": {
      "ink": "#1C3939",
      "bg": "#F0ECE4",
      "accent": "#C39E79"
    },
    "headline": "A property website that gives buyers and sellers confidence.",
    "intro": "People expect fast property browsing, honest local knowledge, agent credibility and a clear way to request a valuation.",
    "decision": "Put sales, lettings, property search and neighbourhood expertise in a structure that helps different visitors.",
    "seo": "Area guides, valuations and property-specific searches need useful local substance, not copied listing descriptions.",
    "pages": [
      "Property listings",
      "Sales and lettings",
      "Area guides",
      "Meet the team",
      "Valuations"
    ],
    "features": [
      "Property search",
      "Viewing enquiries",
      "Valuation requests",
      "CRM and portal feeds"
    ],
    "work": [],
    "image": null,
    "seoH1": "Estate Agent Website Design for Property Businesses",
    "seoH2": "Property websites built for valuations, listings and local enquiries"
  },
  {
    "slug": "care-providers",
    "seoDescription": "Care agency websites for families comparing care at home, with local service information and separate routes for care enquiries and recruitment.",
    "label": "Care Providers",
    "group": "property",
    "layout": "warm",
    "colors": {
      "ink": "#36524D",
      "bg": "#F7F1E9",
      "accent": "#B7C8BA"
    },
    "headline": "Care websites have to put reassurance before marketing.",
    "intro": "Families want to understand the support offered, the people delivering it, the care setting and how an enquiry works.",
    "decision": "Explain each service compassionately with coverage areas, staff information and factual inspection or registration details where applicable.",
    "seo": "Search visibility should reflect genuine services and coverage, while safeguarding and regulated claims need provider approval.",
    "pages": [
      "Types of care",
      "Who we support",
      "Our team",
      "Areas covered",
      "Getting started"
    ],
    "features": [
      "Family enquiries",
      "Accessible text and navigation",
      "Referral information",
      "Downloadable guides"
    ],
    "work": [],
    "image": null,
    "seoH1": "Website Design for Care Providers and Care Agencies",
    "seoH2": "Care websites that explain services and build family confidence"
  },
  {
    "slug": "facilities-management",
    "seoDescription": "Facilities management web design and SEO for commercial contracts. Show service coverage, sectors, case studies and a clear tender contact.",
    "label": "Facilities Management",
    "group": "property",
    "layout": "technical",
    "colors": {
      "ink": "#203B41",
      "bg": "#E8F0EE",
      "accent": "#74A89B"
    },
    "headline": "Present the scale and capability behind your contracts.",
    "intro": "Procurement teams need service coverage, capabilities, assurance, responsiveness and proof you can deliver.",
    "decision": "Organise by service line, sector, geography, compliance and contract enquiry rather than one long list.",
    "seo": "Facilities management SEO starts with the contracts you want to win. We connect a sector page, such as multi-site retail maintenance, to a sample reporting process, regions covered and a named tender contact.",
    "pages": [
      "Hard and soft FM",
      "Sectors served",
      "Compliance and accreditations",
      "Service coverage",
      "Case studies"
    ],
    "features": [
      "Tender enquiries",
      "Specification downloads",
      "Contract requests",
      "Multi-location contact routes"
    ],
    "work": [],
    "image": null,
    "seoH1": "Facilities Management Website Design",
    "seoH2": "Show your facilities management services, sectors and capabilities"
  },
  {
    "slug": "hvac",
    "seoDescription": "HVAC web design for heating and ventilation companies. Show commercial installations, service contracts and local coverage with a working concept.",
    "label": "HVAC",
    "group": "contractors",
    "layout": "technical",
    "colors": {
      "ink": "#163C4E",
      "bg": "#E8F1F4",
      "accent": "#E0A56A"
    },
    "headline": "Technical services deserve a clear, capable website.",
    "intro": "Commercial customers compare maintenance cover, response arrangements, installations and engineering experience.",
    "decision": "Keep heating, ventilation, air conditioning, repairs and planned maintenance distinct.",
    "seo": "Our web design for heating and ventilation companies separates installation projects from maintenance contracts. A facilities team looking for ventilation servicing can see the equipment you maintain, your service area and a sample visit record. A builder pricing a new system gets a project contact and a route to send a specification.",
    "pages": [
      "Commercial HVAC",
      "Air conditioning",
      "Maintenance contracts",
      "Installations",
      "Sectors served"
    ],
    "features": [
      "Quote requests",
      "Maintenance enquiries",
      "Service coverage map",
      "Project galleries"
    ],
    "work": [],
    "image": null,
    "relatedIndustry": { "slug": "air-conditioning-installers", "label": "See our dedicated website design service for air conditioning installers" },
    "seoH1": "HVAC Web Design for Heating and Ventilation Firms",
    "seoH2": "Heating, ventilation and air conditioning websites built around your services"
  },
  {
    "slug": "air-conditioning-installers",
    "label": "Air Conditioning Installers",
    "group": "contractors",
    "layout": "technical",
    "colors": {
      "ink": "#173F48",
      "bg": "#E9F2F1",
      "accent": "#C89D71"
    },
    "headline": "Make a site survey the next natural step.",
    "intro": "From a bedroom installation to a shop or office fit-out, customers need to know which air conditioning services you offer, where you work and how to request a site survey.",
    "decision": "Separate domestic systems, commercial installations, repairs and planned servicing if you provide them. Show installation photographs, explain the survey and quotation process, and publish only the manufacturer partnerships, qualifications and certifications your business can substantiate.",
    "seo": "Focus on real local searches such as air conditioning installation, air conditioning servicing and commercial air conditioning in the towns you actually cover. Keep installation and repair intent distinct. Use helpful system and maintenance explanations, genuine project photographs, an accurate service-area structure and relevant local information. Track enquiry performance and actual search data before expanding coverage.",
    "pages": [
      "Domestic air conditioning",
      "Commercial air conditioning",
      "Servicing and maintenance",
      "Repairs and replacement",
      "Installations and areas covered",
      "Site surveys and quotations"
    ],
    "features": [
      "Survey request with property type and postcode",
      "Phone-friendly quote enquiries",
      "Genuine installation galleries",
      "Manufacturer and certification information",
      "Repeat servicing enquiries"
    ],
    "work": [],
    "image": null,
    "seoDescription": "Bespoke websites for UK air conditioning installers, with clear service pages, local SEO and site-survey enquiry routes.",
    "relatedIndustry": { "slug": "hvac", "label": "Explore website design for wider HVAC services" },
    "seoH1": "Website Design for Air Conditioning Installers",
    "seoH2": "Air conditioning websites that turn service searches into site-survey enquiries"
  },
  {
    "slug": "security-alarm-installers",
    "seoDescription": "Websites for CCTV, security and alarm installers. Show system options and arrange surveys, maintenance visits and installation quotes.",
    "label": "Security & Alarm Installers",
    "group": "contractors",
    "layout": "technical",
    "colors": {
      "ink": "#182B37",
      "bg": "#E9EEF1",
      "accent": "#D6B26D"
    },
    "headline": "Trust, certifications and clear security services.",
    "intro": "Property owners and business managers need to understand system options, monitoring arrangements and who installs them.",
    "decision": "Separate CCTV, intruder alarms, access control and maintenance, with genuine accreditation information.",
    "seo": "Search pages should match the systems and areas actually covered, not promise universal certification.",
    "pages": [
      "CCTV",
      "Intruder alarms",
      "Access control",
      "Maintenance",
      "Commercial security"
    ],
    "features": [
      "Site survey bookings",
      "Maintenance enquiries",
      "System comparisons",
      "Accreditation details"
    ],
    "work": [],
    "image": null,
    "seoH1": "Security and Alarm Installer Website Design",
    "seoH2": "Security company websites that explain installations, monitoring and enquiries"
  },
  {
    "slug": "high-end-trades",
    "seoDescription": "Bespoke websites for high-end trades. Present the craft behind your projects, explain your process and attract enquiries that fit your work.",
    "label": "High-End Trades",
    "demo": {
      "name": "TJ Bespoke Designs",
      "url": "https://tjbespokedesignswebsite.pages.dev/",
      "screenshot": "/images/website-previews/tj-bespoke-designs.jpg",
      "status": "concept"
    },
    "group": "contractors",
    "layout": "architectural",
    "colors": {
      "ink": "#302F2A",
      "bg": "#F7F1E7",
      "accent": "#B59A6E"
    },
    "headline": "Show the finish and care behind premium work.",
    "intro": "Customers selecting an expensive specialist want to see detail, materials, craftsmanship and the people involved.",
    "decision": "Build around service types, striking but honest projects, process and geographic coverage.",
    "seo": "Use real project photography and specific services to attract higher-intent searches.",
    "pages": [
      "Bespoke services",
      "Project gallery",
      "Materials and finishes",
      "Our process",
      "Service areas"
    ],
    "features": [
      "Project enquiries",
      "Photo galleries",
      "Consultation requests",
      "Downloadable brochures"
    ],
    "work": [
      {
        "slug": "tj-bespoke-designs",
        "label": "Related concept",
        "description": "A bespoke-design website concept, rather than a completed high-end trades client build."
      }
    ],
    "image": "/wp-content/uploads/2026/06/high-end-trades-scaled.jpg",
    "seoH1": "Website Design for Bespoke and High-End Trades",
    "seoH2": "Show your craftsmanship, premium projects and specialist services"
  },
  {
    "slug": "roofing",
    "seoDescription": "Roofing website design with local SEO, project photography and quote forms. Explore a live roofer website and an independent concept.",
    "label": "Roofing",
    "demo": {
      "name": "Residential Roofing & Fascias",
      "url": "https://residential-roofing.co.uk/",
      "screenshot": "/images/website-previews/residential-roofing.jpg",
      "status": "live"
    },
    "group": "contractors",
    "layout": "bold",
    "colors": {
      "ink": "#163A67",
      "bg": "#EEF2F6",
      "accent": "#D2A478"
    },
    "headline": "Turn roofing searches into serious quote enquiries.",
    "intro": "Customers look for the roofing service they need, evidence of workmanship, the areas covered and a way to get an estimate.",
    "decision": "Create specific pages for roof repairs, replacements, flat roofing, fascias and verified service areas.",
    "seo": "Local searches vary by job and town. Build useful pages for real coverage rather than thin location swaps.",
    "pages": [
      "Roof repairs",
      "New roofs",
      "Flat roofing",
      "Fascias and soffits",
      "Areas covered"
    ],
    "features": [
      "Quote forms",
      "Click-to-call",
      "Project photos",
      "Emergency enquiry routes"
    ],
    "work": [
      {
        "slug": "residential-roofing-and-fascias",
        "label": "Live client website",
        "description": "A roofing rebuild with service and area pages and ongoing local SEO."
      }
    ],
    "image": null,
    "seoH1": "Website Design for Roofing Companies",
    "seoH2": "Roofing websites built around repairs, replacements and local quote enquiries"
  },
  {
    "slug": "scaffolding",
    "seoDescription": "Scaffolding websites for domestic and commercial contracts. Show access projects, coverage and what you need to prepare a quote.",
    "label": "Scaffolding",
    "group": "contractors",
    "layout": "technical",
    "colors": {
      "ink": "#383C3E",
      "bg": "#F3F2EC",
      "accent": "#D5A443"
    },
    "headline": "Make your scaffolding company easy to assess.",
    "intro": "Contractors and homeowners need the right scaffold type, locations covered, site process and safety credentials.",
    "decision": "Differentiate domestic access, commercial scaffolding, temporary roofs and specialist jobs with accurate qualifications.",
    "seo": "Service and location pages should match actual capacity and coverage rather than inflated claims.",
    "pages": [
      "Domestic scaffolding",
      "Commercial scaffolding",
      "Temporary roofs",
      "Safety",
      "Locations"
    ],
    "features": [
      "Site surveys",
      "Quote requests",
      "Project portfolio",
      "Documentation downloads"
    ],
    "work": [],
    "image": null,
    "seoH1": "Scaffolding Company Website Design",
    "seoH2": "Scaffolding websites that explain access services and project capabilities"
  },
  {
    "slug": "fire-protection",
    "seoDescription": "Web design for fire protection companies. Present your services, technical credentials and maintenance contracts to building managers.",
    "label": "Fire Protection",
    "group": "contractors",
    "layout": "technical",
    "colors": {
      "ink": "#572D2B",
      "bg": "#F6F1ED",
      "accent": "#D78469"
    },
    "headline": "Show what your fire-protection business actually delivers.",
    "intro": "Responsible persons and facilities teams need clarity about the services offered, evidence, competence and reporting.",
    "decision": "Separate active and passive protection, inspections, maintenance and compliance guidance according to the firm's services.",
    "seo": "Fire protection branding needs to carry through from a vehicle livery to a tender document. We use consistent service names, connect installation pages to maintenance options and give your technical lead a chance to check claims before publication.",
    "pages": [
      "Fire doors",
      "Fire stopping",
      "Fire alarms",
      "Inspections",
      "Compliance support"
    ],
    "features": [
      "Survey enquiries",
      "Service reports",
      "Accreditation information",
      "Maintenance booking"
    ],
    "work": [],
    "image": null,
    "seoH1": "Fire Protection Company Website Design",
    "seoH2": "Explain fire protection services, compliance and project suitability"
  },
  {
    "slug": "solar-installers",
    "seoDescription": "Websites for solar panel and battery installers. Show verified installation examples and invite homeowners or businesses to request a site survey.",
    "label": "Solar Installers",
    "group": "contractors",
    "layout": "warm",
    "colors": {
      "ink": "#264942",
      "bg": "#F5F2E8",
      "accent": "#D4B45C"
    },
    "headline": "Help customers understand the value and process of solar.",
    "intro": "Homeowners and organisations compare systems, installation experience, suitability, guarantees and next steps.",
    "decision": "Explain solar PV, battery storage, surveys and maintenance separately with factual information.",
    "seo": "Location and service content should be supported by real coverage, suitable installation projects and current product details.",
    "pages": [
      "Solar panels",
      "Battery storage",
      "Commercial solar",
      "Installation process",
      "FAQs"
    ],
    "features": [
      "Survey enquiries",
      "System education",
      "Project gallery",
      "Aftercare requests"
    ],
    "work": [],
    "image": null,
    "seoH1": "Solar Panel Installer Website Design",
    "seoH2": "Solar installation websites built around enquiries and customer questions"
  },
  {
    "slug": "drainage",
    "seoDescription": "Drainage company web design and local SEO. Separate urgent call-outs from CCTV surveys and planned drain repairs on mobile.",
    "label": "Drainage",
    "group": "overlooked",
    "layout": "technical",
    "colors": {
      "ink": "#243C4C",
      "bg": "#EAF0F2",
      "accent": "#8FB5BF"
    },
    "headline": "Clear help when drainage problems are urgent.",
    "intro": "Customers want to know what fault you handle, how quickly they can contact you and whether you cover their location.",
    "decision": "Distinguish blocked drains, CCTV surveys, repairs, jetting and commercial work.",
    "seo": "Create focused service pages and genuine local coverage for high-intent searches without exaggerated response times.",
    "pages": [
      "Blocked drains",
      "Drain surveys",
      "CCTV inspections",
      "Repairs",
      "Commercial drainage"
    ],
    "features": [
      "Urgent calls",
      "Request an inspection",
      "Service areas",
      "Before-and-after evidence"
    ],
    "work": [],
    "image": null,
    "seoH1": "Drainage Company Website Design",
    "seoH2": "Drainage websites that help customers find the right service quickly"
  },
  {
    "slug": "septic-tanks",
    "seoDescription": "Web design for septic services and wastewater contractors. Explain rural coverage, tank emptying, installation and how to request a visit.",
    "label": "Septic Tanks",
    "group": "overlooked",
    "layout": "warm",
    "colors": {
      "ink": "#365044",
      "bg": "#F1F3E9",
      "accent": "#AAC39A"
    },
    "headline": "Specialist wastewater work, clearly explained.",
    "intro": "Owners need help understanding installations, servicing, emptying and what sort of system they have.",
    "decision": "Explain septic tanks, treatment plants, maintenance and surveys without making unverified compliance claims.",
    "seo": "For septic services, a tank emptying search often needs a booking date and access information. A replacement treatment plant enquiry needs a site visit. We show vehicle access, hose reach and local routes on the emptying page, with a separate project example for installations.",
    "pages": [
      "Septic tank services",
      "Treatment plants",
      "Emptying",
      "Maintenance",
      "System surveys"
    ],
    "features": [
      "Site assessment enquiries",
      "Maintenance requests",
      "Service areas",
      "Helpful guides"
    ],
    "work": [],
    "image": null,
    "seoH1": "Website Design for Septic Services and Wastewater Firms",
    "seoH2": "Explain septic tank installation, servicing and wastewater services"
  },
  {
    "slug": "skip-hire",
    "seoDescription": "Skip hire web design with size comparisons, delivery postcodes and online enquiries. Explore how customers could choose and book a skip.",
    "label": "Skip Hire",
    "group": "overlooked",
    "layout": "bold",
    "colors": {
      "ink": "#323B43",
      "bg": "#F3F1E9",
      "accent": "#E0B35A"
    },
    "headline": "Make skip sizes and booking conditions obvious.",
    "intro": "Customers need to compare sizes, waste types, delivery areas, permits and costs quickly.",
    "decision": "Use size guides, clear restrictions, genuine delivery coverage and straightforward booking journeys.",
    "seo": "A customer looking for a six-yard skip wants to see the dimensions, accepted materials and earliest delivery to their postcode. We link the size guide to that exact booking choice and make permit arrangements easy to find.",
    "pages": [
      "Skip sizes",
      "What goes in a skip",
      "Areas served",
      "Trade accounts",
      "Permits"
    ],
    "features": [
      "Size selection",
      "Availability enquiries",
      "Online booking",
      "Trade account forms"
    ],
    "work": [],
    "image": null,
    "seoH1": "Skip Hire Website Design and Online Enquiries",
    "seoH2": "Skip hire websites that make sizes, prices and bookings easy to understand"
  },
  {
    "slug": "groundworks",
    "seoDescription": "Groundworks websites for civil engineering and construction contractors. Showcase site preparation, drainage and machinery with relevant project examples.",
    "label": "Groundworks",
    "demo": {
      "name": "Gudgeons Groundworks",
      "url": "https://gudgeonsgroundworks.pages.dev/",
      "screenshot": "/images/website-previews/gudgeons-groundworks.jpg",
      "status": "concept"
    },
    "group": "overlooked",
    "layout": "technical",
    "colors": {
      "ink": "#453C32",
      "bg": "#F3EFE8",
      "accent": "#BF9A6C"
    },
    "headline": "Show the capability behind serious groundwork.",
    "intro": "Clients need to assess plant, project scope, expertise, safety and whether you take on their type of job.",
    "decision": "Break out foundations, drainage, excavation, site preparation and relevant commercial capabilities.",
    "seo": "Sector and location pages should demonstrate actual work, machinery and project suitability.",
    "pages": [
      "Foundations",
      "Excavation",
      "Site preparation",
      "Drainage",
      "Projects"
    ],
    "features": [
      "Tender enquiries",
      "Project galleries",
      "Capability statements",
      "Site-visit requests"
    ],
    "work": [
      {
        "slug": "gudgeons-groundworks",
        "label": "Website concept",
        "description": "A groundworks design concept, not a commissioned live client website."
      }
    ],
    "image": null,
    "seoH1": "Website Design for Groundworks Contractors",
    "seoH2": "Groundworks websites that show projects, plant and contractor capabilities"
  },
  {
    "slug": "waste-management",
    "seoDescription": "Commercial waste management websites with collection areas, material types and contract enquiries for businesses with one or many sites.",
    "label": "Waste Management",
    "group": "overlooked",
    "layout": "technical",
    "colors": {
      "ink": "#264D49",
      "bg": "#EDF2ED",
      "accent": "#9EC0A8"
    },
    "headline": "Business waste services without the confusion.",
    "intro": "Customers need collection details, accepted waste streams, geographic coverage and duty-of-care information.",
    "decision": "Give collection services and waste types their own clear explanations.",
    "seo": "Commercial waste searches depend on material type, area and service model, so avoid broad empty pages.",
    "pages": [
      "Commercial collections",
      "Waste streams",
      "Recycling services",
      "Coverage",
      "Compliance information"
    ],
    "features": [
      "Contract enquiries",
      "Collection requests",
      "Service schedules",
      "Waste stream guides"
    ],
    "work": [],
    "image": null,
    "seoH1": "Waste Management Company Website Design",
    "seoH2": "Waste collection websites that explain services and accepted materials"
  },
  {
    "slug": "commercial-cleaning",
    "seoDescription": "Commercial cleaning web design for contract enquiries. Show sector experience, cleaning schedules and how to request a site survey.",
    "label": "Commercial Cleaning",
    "group": "overlooked",
    "layout": "warm",
    "colors": {
      "ink": "#25464D",
      "bg": "#ECF5F5",
      "accent": "#8CB6B7"
    },
    "headline": "Commercial cleaning sites need to speak to facilities buyers.",
    "intro": "Managers look for sectors served, standards, coverage, site visits and the kind of cleaning delivered.",
    "decision": "Separate offices, managed sites, specialist cleans and contract services with relevant proof.",
    "seo": "Use service, sector and geographical pages that actually help a prospective contract customer.",
    "pages": [
      "Office cleaning",
      "Commercial contracts",
      "Specialist cleaning",
      "Sectors served",
      "Areas covered"
    ],
    "features": [
      "Site survey requests",
      "Contract enquiries",
      "Capability documents",
      "Case studies"
    ],
    "work": [
      {
        "slug": "j-piper-cleaning-services",
        "label": "Live client website",
        "description": "A cleaning-services website with substantial service and area content."
      }
    ],
    "image": null,
    "seoH1": "Commercial Cleaning Company Website Design",
    "seoH2": "Cleaning websites designed around commercial contracts and enquiries"
  },
  {
    "slug": "pest-control",
    "seoDescription": "Pest control web design and local SEO. Help households request a visit and commercial clients enquire about ongoing prevention contracts.",
    "label": "Pest Control",
    "group": "overlooked",
    "layout": "technical",
    "colors": {
      "ink": "#39493E",
      "bg": "#F3F1E8",
      "accent": "#BDA97A"
    },
    "headline": "Help people identify the right pest-control service.",
    "intro": "Homeowners and organisations need a clear explanation of the pest, treatment approach, site coverage and next steps.",
    "decision": "Make truthful, responsible pest and service pages rather than a single generic list.",
    "seo": "Relevant species, service and area searches need careful, accurate information without guarantees.",
    "pages": [
      "Rodent control",
      "Insect treatment",
      "Commercial contracts",
      "Prevention advice",
      "Areas served"
    ],
    "features": [
      "Urgent enquiries",
      "Inspection bookings",
      "Commercial quotations",
      "Preparation guides"
    ],
    "work": [],
    "image": null,
    "seoH1": "Pest Control Website Design for UK Businesses",
    "seoH2": "Pest control websites organised around treatments and service areas"
  },
  {
    "slug": "industrial-services",
    "seoDescription": "Web design for industrial service providers. Show engineering capability, project scale and technical specifications for procurement teams.",
    "label": "Industrial Services",
    "group": "overlooked",
    "layout": "technical",
    "colors": {
      "ink": "#283A43",
      "bg": "#ECF0F2",
      "accent": "#A7B6BB"
    },
    "headline": "Industrial capability needs more than a brochure homepage.",
    "intro": "Procurement teams assess plant, technical services, sectors, certifications and capacity.",
    "decision": "Structure by industrial service, equipment, sector and project evidence.",
    "seo": "Search opportunities are often technically specific. Accurate detail matters more than broad marketing slogans.",
    "pages": [
      "Capabilities",
      "Industries served",
      "Equipment",
      "Certifications",
      "Projects"
    ],
    "features": [
      "Specification downloads",
      "Tender enquiries",
      "Technical PDFs",
      "Contact routing"
    ],
    "work": [],
    "image": null,
    "seoH1": "Industrial Services Company Website Design",
    "seoH2": "Industrial websites that communicate technical capabilities clearly"
  },
  {
    "slug": "architects",
    "seoDescription": "Architect websites with considered project galleries, clear design stages and a route to discuss a residential or commercial brief.",
    "label": "Architects",
    "group": "additional",
    "layout": "architectural",
    "colors": {
      "ink": "#272825",
      "bg": "#F3F0EA",
      "accent": "#C2B8A8"
    },
    "headline": "Let architecture and considered design do the talking.",
    "intro": "Prospective clients want to understand your design approach, completed buildings, specialisms and the people behind the practice.",
    "decision": "Lead with genuine projects and make residential, commercial, planning and other actual services easy to explore.",
    "seo": "Project-led search, practice location and specific architectural services need rich original detail rather than generic galleries.",
    "pages": [
      "Selected projects",
      "Residential architecture",
      "Commercial work",
      "Our process",
      "Practice team"
    ],
    "features": [
      "Project gallery",
      "Consultation enquiries",
      "Image captions",
      "Studio contact"
    ],
    "work": [],
    "image": "/wp-content/uploads/2026/06/architect-scaled.jpg",
    "seoH1": "Architect Website Design for UK Practices",
    "seoH2": "Architecture websites that showcase projects and attract relevant enquiries"
  },
  {
    "slug": "aesthetic-clinics",
    "seoDescription": "Web design for aesthetic clinics with practitioner profiles, reviewed treatment information, consultation booking and local SEO.",
    "label": "Aesthetic Clinics",
    "demo": {
      "name": "Ioana Aesthetics London",
      "url": "https://ioana-aesthetics-london.pages.dev/",
      "screenshot": "/images/website-previews/ioana-aesthetics-london.jpg",
      "status": "concept"
    },
    "group": "additional",
    "layout": "clinical",
    "colors": {
      "ink": "#4F4846",
      "bg": "#F7F0EA",
      "accent": "#D7B7A8"
    },
    "headline": "A polished clinic site, without exaggerated treatment promises.",
    "intro": "Clients compare practitioners, treatments, prices, safety information and the feeling of the clinic.",
    "decision": "Make treatment journeys, qualifications, consultation information, pricing and aftercare easy to access.",
    "seo": "Treatment content requires medically appropriate review, responsible claims and clear clinic-specific local information.",
    "pages": [
      "Treatment pages",
      "Meet the practitioners",
      "Consultations",
      "Pricing",
      "Aftercare"
    ],
    "features": [
      "Appointment requests",
      "Treatment FAQs",
      "Clinic location",
      "Patient resources"
    ],
    "work": [
      {
        "slug": "ioana-aesthetics-london",
        "label": "Website concept",
        "description": "A hosted aesthetics clinic website demo, created independently and not endorsed by the clinic."
      }
    ],
    "image": null,
    "seoH1": "Aesthetic Clinic Website Design",
    "seoH2": "Aesthetic clinic websites that explain treatments and consultations responsibly"
  },
  {
    "slug": "veterinary-practices",
    "seoDescription": "Vet website design for independent practices. Make registration, branch hours, out-of-hours instructions and routine appointments easy to find.",
    "label": "Veterinary Practices",
    "group": "additional",
    "layout": "warm",
    "colors": {
      "ink": "#285048",
      "bg": "#F2F5ED",
      "accent": "#B5C9A5"
    },
    "headline": "Reassurance for the people bringing pets into your care.",
    "intro": "Pet owners need to see the team, understand the services, find practical information and book or call.",
    "decision": "Separate routine services, urgent guidance, pet advice and practice details.",
    "seo": "For a vet website, we link each branch to its registration form, opening times and practice-approved urgent contact instructions. This lets the practice compare new registrations with routine appointment traffic.",
    "pages": [
      "Veterinary services",
      "Our vets",
      "New patients",
      "Practice information",
      "Pet advice"
    ],
    "features": [
      "Appointment enquiries",
      "Emergency guidance",
      "Registration information",
      "Prescription policies"
    ],
    "work": [],
    "image": null,
    "seoH1": "Veterinary Practice Website Design",
    "seoH2": "Vet websites that help pet owners find services and contact your practice"
  },
  {
    "slug": "florists",
    "seoDescription": "Florist website design for bouquet orders, wedding enquiries and local deliveries. See flower shop examples and plan your online shop.",
    "label": "Florists",
    "demo": {
      "name": "Katie’s Flower Hut",
      "url": "https://katies-flower-hut.pages.dev/",
      "screenshot": "/images/website-previews/katies-flower-hut.jpg",
      "status": "concept"
    },
    "additionalDemos": [
      {
        "name": "My Sweet Pea Flowers",
        "url": "https://www.mysweetpeaflowers.com/",
        "screenshot": "/images/website-previews/my-sweet-pea-flowers.jpg",
        "status": "live"
      }
    ],
    "group": "additional",
    "layout": "warm",
    "colors": {
      "ink": "#6B4B54",
      "bg": "#FCF4EF",
      "accent": "#C6A6AD"
    },
    "headline": "Make the flowers the hero, and the next enquiry effortless.",
    "intro": "Customers buy for weddings, sympathy, celebrations and everyday gifting, often needing reassurance about style and availability.",
    "decision": "Separate occasions, commissions, workshops and the local shop story.",
    "seo": "Local floristry searches differ by occasion, so galleries and real service details should answer those searches.",
    "pages": [
      "Bouquets",
      "Weddings and events",
      "Funeral flowers",
      "Workshops",
      "Our shop"
    ],
    "features": [
      "Occasion enquiries",
      "Seasonal galleries",
      "Delivery information",
      "Workshop booking"
    ],
    "work": [
      {
        "slug": "my-sweet-pea-flowers",
        "label": "Live florist website",
        "description": "A flower farm website for seasonal bouquets, weddings and florist supply."
      },
      {
        "slug": "katies-flower-hut",
        "label": "Website concept",
        "description": "A florist website concept created to show a delicate, local brand direction."
      }
    ],
    "image": null,
    "seoH1": "Florist Website Design for Flower Shops",
    "seoH2": "Florist websites that showcase bouquets, weddings and local enquiries"
  },
  {
    "slug": "pet-care",
    "seoDescription": "Pet care websites with real examples of dog walking and pet sitting services. Show coverage, availability and how to arrange a first meeting.",
    "label": "Pet Care Businesses",
    "group": "additional",
    "layout": "warm",
    "colors": {
      "ink": "#3A504C",
      "bg": "#F7F2E9",
      "accent": "#D6B598"
    },
    "headline": "Show pet owners who will look after their animals.",
    "intro": "The owner's real question is whether the business will care for their pet safely and reliably.",
    "decision": "Give dog walking, pet sitting, home visits and real service areas clear, friendly pages.",
    "seo": "Local search and genuine photographs can support trust better than broad claims about loving animals.",
    "pages": [
      "Dog walking",
      "Pet sitting",
      "Home visits",
      "Service areas",
      "Meet your carer"
    ],
    "features": [
      "Meet-and-greet enquiries",
      "Booking requests",
      "Service information",
      "Pet intake forms"
    ],
    "work": [
      {
        "slug": "caring-companions-pet-care",
        "label": "Live client website",
        "description": "A local pet-care website built for a business that previously had no site."
      },
      {
        "slug": "cotswold-pawprints",
        "label": "Live client website",
        "description": "An early pet-care project designed around trust and local enquiries."
      }
    ],
    "image": null,
    "seoH1": "Pet Care Business Website Design",
    "seoH2": "Pet care websites that explain services and help owners build trust"
  },
  {
    "slug": "car-detailing",
    "seoDescription": "Car detailing website design and local SEO for detailers and valeters. Show packages, real transformations and a route to request a booking.",
    "label": "Car Detailing & Valeting",
    "demo": {
      "name": "PP Power Detailing",
      "url": "https://pppowerdetailing.com/",
      "screenshot": "/images/website-previews/pp-power-detailing.jpg",
      "status": "live"
    },
    "group": "additional",
    "layout": "bold",
    "colors": {
      "ink": "#192C38",
      "bg": "#ECF2F3",
      "accent": "#90BAC3"
    },
    "headline": "Let the quality of the finish sell the service.",
    "intro": "Drivers compare packages, pricing, travel coverage, before-and-after work and real reviews.",
    "decision": "Keep valeting, detailing, paint enhancement and protective services distinct.",
    "seo": "Service and location pages should target the actual work offered and areas covered.",
    "pages": [
      "Mobile valeting",
      "Full valets",
      "Detailing",
      "Paint correction",
      "Areas served"
    ],
    "features": [
      "Package enquiries",
      "Photo galleries",
      "Booking requests",
      "Review display"
    ],
    "work": [
      {
        "slug": "pp-power-detailing",
        "label": "Live client website",
        "description": "A car-detailing rebuild with local service pages and ongoing SEO."
      },
      {
        "slug": "car-care-tlc",
        "label": "Archived client work",
        "description": "A completed car-care website preserved in the portfolio."
      }
    ],
    "image": null,
    "seoH1": "Car Detailing and Valeting Website Design",
    "seoH2": "Car detailing websites built around services, prices and local bookings"
  },
  {
    "slug": "window-cleaning",
    "seoDescription": "Window cleaning web design with rounds, coverage, quote requests and recurring service information. View examples for local cleaning businesses.",
    "label": "Window Cleaning Businesses",
    "demo": {
      "name": "J Piper Cleaning Services",
      "url": "https://jpipercleaning.com/",
      "screenshot": "/images/website-previews/j-piper-cleaning.jpg",
      "status": "owned"
    },
    "group": "additional",
    "layout": "technical",
    "colors": {
      "ink": "#23495A",
      "bg": "#ECF4F5",
      "accent": "#91C7D0"
    },
    "headline": "A straightforward site for a reliable cleaning round.",
    "intro": "Customers want prices or a quick quote, coverage, service details and a dependable contact route.",
    "decision": "Show domestic, commercial, gutter and other actual work with transparent local coverage.",
    "seo": "Area pages and pricing information can help capture practical local searches without repeated near-identical content.",
    "pages": [
      "Domestic window cleaning",
      "Commercial cleaning",
      "Gutters and extras",
      "Coverage",
      "Quote process"
    ],
    "features": [
      "Instant quote integration",
      "Recurring service enquiries",
      "Click-to-call",
      "Area finder"
    ],
    "work": [
      {
        "slug": "j-piper-cleaning-services",
        "label": "Related website",
        "description": "A real exterior cleaning business website including window cleaning and other property services."
      },
      {
        "slug": "window-cleaning-calculator",
        "label": "Related in-house tool",
        "description": "Our own window-cleaning quote calculator, not a cleaning company client site."
      }
    ],
    "image": null,
    "seoH1": "Window Cleaning Business Website Design",
    "seoH2": "Window cleaning websites that make quotes and service areas clear"
  },
  {
    "slug": "painters-decorators",
    "seoDescription": "Painter and decorator website design with room galleries, exterior projects and local quote enquiries. See how we present the finished work.",
    "label": "Painters & Decorators",
    "demo": {
      "name": "Lee Green Painting & Decorating",
      "url": "https://leegreen.pages.dev/",
      "screenshot": "/images/website-previews/lee-green.jpg",
      "status": "concept"
    },
    "group": "additional",
    "layout": "warm",
    "colors": {
      "ink": "#43524B",
      "bg": "#F5F0E9",
      "accent": "#D4AF8E"
    },
    "headline": "Show the finish before you ask for the quote.",
    "intro": "Homeowners want proof of quality, work types, preparation standards and a clear route to pricing.",
    "decision": "Make interior, exterior, commercial and specialist decorating projects easy to discover.",
    "seo": "Real project imagery and accurate location coverage make more sense than empty SEO location pages.",
    "pages": [
      "Interior decorating",
      "Exterior painting",
      "Commercial work",
      "Projects",
      "Areas served"
    ],
    "features": [
      "Project gallery",
      "Quote forms",
      "Colour consultation enquiries",
      "Process explanations"
    ],
    "work": [
      {
        "slug": "lee-green",
        "label": "Website concept",
        "description": "A painter-and-decorator website concept for an initial visual direction."
      }
    ],
    "image": null,
    "seoH1": "Painter and Decorator Website Design",
    "seoH2": "Painting and decorating websites that showcase your work and win enquiries"
  },
  {
    "slug": "pressure-washing",
    "seoDescription": "Pressure washing websites for driveway, patio and exterior cleaners. Show surface-specific results and collect local requests for quotes.",
    "label": "Pressure Washing & Exterior Cleaning",
    "demo": {
      "name": "J Piper Cleaning Services",
      "url": "https://jpipercleaning.com/",
      "screenshot": "/images/website-previews/j-piper-cleaning.jpg",
      "status": "owned"
    },
    "group": "additional",
    "layout": "bold",
    "colors": {
      "ink": "#154954",
      "bg": "#E8F1F2",
      "accent": "#7CB9BF"
    },
    "headline": "Before-and-after work should be impossible to miss.",
    "intro": "Property owners want to see what can be cleaned, the likely process and whether you cover their area.",
    "decision": "Split driveways, patios, render, roofs and commercial services according to actual capability.",
    "seo": "Search demand differs by surface and place. Useful service pages should address care and suitability.",
    "pages": [
      "Driveway cleaning",
      "Patio cleaning",
      "Render cleaning",
      "Commercial cleaning",
      "Areas served"
    ],
    "features": [
      "Photo comparisons",
      "Quote by photo",
      "Service area map",
      "Booking enquiries"
    ],
    "work": [
      {
        "slug": "j-piper-cleaning-services",
        "label": "Related website",
        "description": "A real exterior cleaning business website showing pressure washing and related services."
      }
    ],
    "image": null,
    "seoH1": "Pressure Washing Website Design for Exterior Cleaners",
    "seoH2": "Exterior cleaning websites that show results, services and coverage"
  },
  {
    "slug": "cafes-restaurants",
    "seoDescription": "Café and restaurant web design with readable menus, opening hours, location details and table reservations. Explore a hospitality website example.",
    "label": "Cafés & Restaurants",
    "demo": {
      "name": "Coffee at Odd Socks",
      "url": "https://coffeeatoddsocks.pages.dev/",
      "screenshot": "/images/website-previews/coffee-at-odd-socks.jpg",
      "status": "concept"
    },
    "group": "additional",
    "layout": "warm",
    "colors": {
      "ink": "#5A3F37",
      "bg": "#FBF3E7",
      "accent": "#D5AD80"
    },
    "headline": "Make a visit feel worth planning.",
    "intro": "Guests want to see the menu, atmosphere, opening details, location and whether they need to book.",
    "decision": "Make the menu, venue story, events and practical visit information easy to access on mobile.",
    "seo": "Search visibility relies on accurate venue information, genuine menu content and useful local relevance.",
    "pages": [
      "Menus",
      "Our story",
      "Opening hours",
      "Events",
      "Find us"
    ],
    "features": [
      "Reservation links",
      "Menu downloads",
      "Directions",
      "Allergen information"
    ],
    "work": [
      {
        "slug": "coffee-at-odd-socks",
        "label": "Website concept",
        "description": "A playful café website concept, not a live hospitality client."
      }
    ],
    "image": null,
    "seoH1": "Café and Restaurant Website Design",
    "seoH2": "Hospitality websites that show menus, opening times and how to visit"
  },
  {
    "slug": "surveyors",
    "seoDescription": "Website design and SEO for surveyors. Explain survey levels, show local coverage and collect the property details needed for a quote.",
    "label": "Surveyors",
    "group": "additional",
    "layout": "quiet",
    "colors": {
      "ink": "#333F4A",
      "bg": "#F2F2EF",
      "accent": "#ACB9BD"
    },
    "headline": "Give complex property advice a clear home.",
    "intro": "Clients need to know which survey or specialist service fits their situation and who is qualified to deliver it.",
    "decision": "Break down survey types, project stages, sectors and professional credentials.",
    "seo": "SEO for surveyors works best when the local search leads to a specific decision. A buyer comparing survey types can read a sample report, check your coverage and request a quote with the property age and postcode already to hand.",
    "pages": [
      "Building surveys",
      "Homebuyer surveys",
      "Commercial surveys",
      "Our surveyors",
      "Service areas"
    ],
    "features": [
      "Quote requests",
      "Report information",
      "Service comparison",
      "Professional credentials"
    ],
    "work": [],
    "image": null,
    "seoH1": "Surveyor Website Design for UK Practices",
    "seoH2": "Surveying websites that make specialist services and enquiries clear"
  },
  {
    "slug": "construction-companies",
    "seoDescription": "Construction company websites for builders and contractors. Present completed projects, project scope and tender contacts with UK examples.",
    "label": "Construction Companies",
    "demo": {
      "name": "Gudgeons Groundworks",
      "url": "https://gudgeonsgroundworks.pages.dev/",
      "screenshot": "/images/website-previews/gudgeons-groundworks.jpg",
      "status": "concept"
    },
    "group": "additional",
    "layout": "architectural",
    "colors": {
      "ink": "#393B38",
      "bg": "#F3F1E9",
      "accent": "#C7A777"
    },
    "headline": "A construction website built around proof of delivery.",
    "intro": "Commercial and domestic clients need to assess project types, process, insurance, capacity and finished work.",
    "decision": "Use project studies, service sectors and team capability rather than vague statements about excellence.",
    "seo": "Well-documented project and location pages can attract relevant enquiries without overclaiming scale.",
    "pages": [
      "Projects",
      "Commercial construction",
      "Residential work",
      "Capabilities",
      "Our team"
    ],
    "features": [
      "Tender enquiries",
      "Project galleries",
      "Capability packs",
      "Consultation requests"
    ],
    "work": [
      {
        "slug": "gudgeons-groundworks",
        "label": "Related concept",
        "description": "A groundworks concept relevant to the wider construction sector."
      },
      {
        "slug": "residential-roofing-and-fascias",
        "label": "Related live work",
        "description": "A live roofing client website demonstrating local construction-service SEO."
      }
    ],
    "image": null,
    "seoH1": "Construction Company Website Design",
    "seoH2": "Construction websites that show projects, services and contractor experience"
  }
];
export const industrySlugByName = {
  ...Object.fromEntries(sectors.map(page => [page.label, page.slug])),
  "Accountants": "accountants",
  "Physiotherapists": "physiotherapists",
  "Private Clinics": "private-clinics",
  "Financial Services": "financial-services",
  "Dentists": "dentists",
  "Law Firms": "law-firms",
  "Training Providers": "training-providers",
  "Estate Agents": "estate-agents",
  "Care Providers": "care-providers",
  "Facilities Management": "facilities-management",
  "HVAC": "hvac",
  "Air Conditioning Installers": "air-conditioning-installers",
  "Security & Alarm Installers": "security-alarm-installers",
  "High-End Trades": "high-end-trades",
  "Roofing": "roofing",
  "Scaffolding": "scaffolding",
  "Fire Protection": "fire-protection",
  "Solar Installers": "solar-installers",
  "Drainage": "drainage",
  "Septic Tanks": "septic-tanks",
  "Skip Hire": "skip-hire",
  "Groundworks": "groundworks",
  "Waste Management": "waste-management",
  "Commercial Cleaning": "commercial-cleaning",
  "Pest Control": "pest-control",
  "Industrial Services": "industrial-services",
  "Architects": "architects",
  "Aesthetic Clinics": "aesthetic-clinics",
  "Veterinary Practices": "veterinary-practices",
  "Florists": "florists",
  "Pet Care Businesses": "pet-care",
  "Car Detailing & Valeting": "car-detailing",
  "Window Cleaning Businesses": "window-cleaning",
  "Painters & Decorators": "painters-decorators",
  "Pressure Washing & Exterior Cleaning": "pressure-washing",
  "Cafés & Restaurants": "cafes-restaurants",
  "Surveyors": "surveyors",
  "Construction Companies": "construction-companies"
};
export const additionalIndustryPages = industryPages.filter((page) => page.group === 'additional');
