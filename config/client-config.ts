import { PlannerConfig } from "@/types/planner";

export const plannerConfig: PlannerConfig = {
  businessName: "Lift Brandworks",
  primaryColour: "#d1ac60",
  accentColour: "#d1ac60",
  landing: {
    heading: "Find the right website service",
    subheading: "Answer 5 quick questions. Get a clear next step.",
    buttonLabel: "Start my recommendation"
  },
  services: [
    {
      id: "landing-page",
      title: "Build a new website",
      description: "A custom landing page. Multi-page websites start at $2,600 / £2,000.",
      price: "From $1,000 / £800"
    },
    {
      id: "site-update",
      title: "Improve your existing website",
      description: "A focused design, content and layout refresh for one existing page.",
      price: "From $650 / £500"
    },
    {
      id: "brand-website",
      title: "Create your brand & website",
      description: "A visual identity, core messaging and a custom landing page.",
      price: "From $2,500 / £2,000"
    },
    {
      id: "website-review",
      title: "Website review & action plan",
      description: "A review of your site with a prioritised plan for improvements.",
      price: "From $320 / £250"
    },
    {
      id: "website-build",
      title: "Multi-page website",
      description: "A planned sitemap, tailored page layouts and a clear route to enquiry.",
      price: "From $2,600 / £2,000"
    },
    {
      id: "seo-review",
      title: "Search visibility support",
      description: "Rob will review your search goals and confirm the scope.",
      price: "Quoted after review"
    },
    {
      id: "copy-refresh",
      title: "Website copywriting",
      description: "Rob will review the pages and the amount of writing you need.",
      price: "Quoted after review"
    },
    {
      id: "ecommerce",
      title: "Ecommerce setup",
      description: "Rob will scope your products, checkout and integrations.",
      price: "Quoted after review"
    },
    {
      id: "not-sure",
      title: "Project scoping",
      description: "Rob will review your goals and recommend the right next step.",
      price: "Quoted after review"
    }
  ],
  questions: [
    {
      id: "need",
      title: "What do you need help with?",
      type: "single",
      options: [
        { id: "improve-existing", label: "Improve my existing website" },
        { id: "google", label: "Get found better on Google" },
        { id: "copy", label: "Refresh my website copy" },
        { id: "ecommerce", label: "Set up ecommerce" },
        { id: "landing-page", label: "Build a single landing page" },
        { id: "new-site", label: "Build a multi-page website" },
        { id: "brand-website", label: "Build a full brand and website" },
        { id: "not-sure", label: "I am not sure yet" }
      ]
    },
    {
      id: "website",
      title: "Do you already have a website?",
      type: "single",
      options: [
        { id: "improve", label: "Yes, and it needs improving" },
        { id: "replace", label: "Yes, but I want to replace it" },
        { id: "no-site", label: "No, I need a new site" },
        { id: "not-sure", label: "Not sure" }
      ]
    },
    {
      id: "priority",
      title: "What matters most right now?",
      type: "single",
      options: [
        { id: "enquiries", label: "More enquiries" },
        { id: "design", label: "Better design" },
        { id: "visibility", label: "Better Google visibility" },
        { id: "selling-online", label: "Selling online" },
        { id: "messaging", label: "Clearer messaging" },
        { id: "brand-refresh", label: "A full brand refresh" },
        { id: "fixing", label: "Understanding what needs fixing" }
      ]
    },
    {
      id: "assets",
      title: "What do you already have?",
      type: "multi",
      options: [
        { id: "logo", label: "Logo" },
        { id: "brand-assets", label: "Brand colours/fonts" },
        { id: "copy", label: "Website copy" },
        { id: "photos", label: "Professional photos" },
        { id: "domain", label: "Domain name" },
        { id: "squarespace", label: "Existing Squarespace website" },
        { id: "products", label: "Products/services ready" },
        { id: "none", label: "None of the above" }
      ]
    },
    {
      id: "budget",
      title: "Approximate budget",
      type: "single",
      options: [
        { id: "under-500", label: "Under £500" },
        { id: "500-1500", label: "£500 to £1,500" },
        { id: "1500-3000", label: "£1,500 to £3,000" },
        { id: "3000-plus", label: "£3,000+" }
      ]
    }
  ]
};
