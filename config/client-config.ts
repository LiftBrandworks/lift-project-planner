export const leadInbox = "rob@robertallenfocus.com";
export const categories = {
  branding: "Branding & Web Design",
  marketing: "Marketing & Growth",
  ai: "AI & Automation",
};
export type Category = keyof typeof categories;
export const order = Object.keys(categories) as Category[];
export const services: Record<Category, Record<string, string>> = {
  branding: {
    "brand-strategy": "Brand strategy and positioning",
    identity: "Logo and visual identity",
    refresh: "Existing brand refresh",
    "new-website": "New website",
    redesign: "Website redesign",
    "landing-page": "Landing page",
    ecommerce: "E-commerce website",
    copywriting: "Website copywriting and messaging",
    "website-review": "Website review and improvements",
    "website-support": "Ongoing website support",
    handover: "Website training and handover",
  },
  marketing: {
    strategy: "Marketing strategy",
    seo: "Search engine optimisation",
    "local-seo": "Local SEO",
    "google-ads": "Google Ads",
    "social-ads": "Facebook and Instagram advertising",
    social: "Social media management",
    content: "Content creation",
    email: "Email marketing",
    conversion: "Landing pages and conversion optimisation",
    management: "Ongoing marketing management",
  },
  ai: {
    "lift-host": "LIFT Host",
    audit: "AI consultancy and opportunity audits",
    subscriptions: "AI software and subscription reviews",
    agents: "Custom AI agents",
    teams: "Dedicated AI teams",
    automation: "Business process automation",
    chatbots: "Customer service chatbots",
    quotes: "Interactive quote builders",
    leads: "Intelligent enquiry and lead management",
    workspaces: "Notion and monday.com workspaces",
    integrations: "CRM and software integrations",
    apps: "Custom business applications",
    training: "AI training",
    "ai-support": "Ongoing AI support",
  },
};
export const goals = {
  brand: "Create or refresh my brand",
  launch: "Launch a new website",
  improve: "Improve my existing website",
  sell: "Sell products or services online",
  enquiries: "Generate more enquiries",
  sales: "Increase sales",
  visibility: "Improve my online visibility",
  social: "Grow my social media presence",
  ai: "Introduce AI into my business",
  automate: "Automate repetitive tasks",
  support: "Get ongoing creative or marketing support",
  unsure: "I'm not sure where to start",
};
export const packages = {
  launch: {
    title: "Launch",
    defaults: ["identity", "new-website", "copywriting", "handover"],
    includes: [
      "Brand identity & logo design",
      "Professional website",
      "Copywriting & messaging",
      "Essential SEO setup",
      "Google Analytics integration",
      "Website training & handover",
      "One month of support",
    ],
  },
  growth: {
    title: "Growth",
    defaults: [
      "refresh",
      "redesign",
      "copywriting",
      "strategy",
      "seo",
      "google-ads",
      "audit",
    ],
    includes: [
      "Brand development or refresh",
      "Conversion-focused website",
      "Professional copywriting",
      "Marketing & content strategy",
      "Advanced SEO foundations",
      "Advertising campaign setup",
      "AI opportunity assessment",
    ],
  },
  stratospheric: {
    title: "Stratospheric",
    defaults: [
      "brand-strategy",
      "new-website",
      "strategy",
      "seo",
      "google-ads",
      "agents",
      "automation",
      "integrations",
    ],
    includes: [
      "Complete creative direction",
      "Bespoke website development",
      "Multi-channel marketing strategy",
      "Paid advertising & SEO",
      "Custom AI agents & automation",
      "Business systems integration",
      "Dedicated strategic consultancy",
    ],
  },
};
export type Package = keyof typeof packages;
export const partners = {
  care: "Website Care",
  marketing: "Marketing & Growth",
  full: "Full Partnership",
};
export type Partner = keyof typeof partners;
type Prices = {
  initial: number[];
  monthly: number[];
  rates: Partial<Record<Package | Partner, number>>;
};
export const pricing: Record<"GBP" | "USD", Prices> = {
  GBP: {
    initial: [1500, 3000, 5000, 10000],
    monthly: [500, 1000, 2000, 3000],
    rates: {
      launch: 1500,
      growth: 3000,
      care: 150,
      marketing: 500,
      full: 1500,
    },
  },
  // Empty bands prompt for an amount. Never infer prices from exchange rates.
  USD: { initial: [], monthly: [], rates: {} },
};
export const plannerConfig = {
  businessName: "LIFT Brandworks",
  landing: {
    heading: "Build your free growth plan",
    subheading:
      "Tell us a little about your business, what you want to achieve and where you need support. We'll build a personalised growth plan with our recommendations and any available starting prices.",
    buttonLabel: "Let's get started",
  },
  categories,
  services,
  packages,
  partners,
  pricing,
};
export const campaignKeys = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
  "msclkid",
  "source",
  "referrer",
];
export const partnerBenefit =
  "On eligible Squarespace projects, our Circle Platinum partnership gives you 25% off your subscription and enhanced support.";
export const launchBenefit =
  "New website builds include one month of complimentary post-launch support.";

// Only approved rates can appear in a customer plan. Proposed amounts stay
// in pricing for commercial review, independently of which bands we collect.
export const approved: Record<
  "GBP" | "USD",
  Partial<Record<Package | Partner, boolean>>
> = {
  GBP: { launch: true, growth: true },
  USD: {},
};
export function publishedRate(currency: "GBP" | "USD", key: Package | Partner) {
  return approved[currency][key] ? pricing[currency].rates[key] : undefined;
}
export const covered: Record<Package, string[]> = {
  launch: ["identity", "new-website", "copywriting", "handover"],
  growth: [
    "identity",
    "refresh",
    "new-website",
    "redesign",
    "copywriting",
    "strategy",
    "audit",
  ],
  stratospheric: [
    "brand-strategy",
    "new-website",
    "redesign",
    "strategy",
    "agents",
    "automation",
    "integrations",
    "seo",
    "google-ads",
    "social-ads",
  ],
};
