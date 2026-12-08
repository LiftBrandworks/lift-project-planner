import {
  PlannerAnswers,
  PlannerConfig,
  Recommendation,
  Service
} from "@/types/planner";

function getService(services: Service[], id: string) {
  const service = services.find((item) => item.id === id);

  if (!service) {
    throw new Error(`Missing service: ${id}`);
  }

  return service;
}

function uniqueExtras(extras: Service[], mainService: Service) {
  return extras
    .filter((service) => service.id !== mainService.id)
    .filter(
      (service, index, all) =>
        all.findIndex((item) => item.id === service.id) === index
    )
    .slice(0, 2);
}

export function getRecommendation(
  answers: PlannerAnswers,
  config: PlannerConfig
): Recommendation {
  const services = config.services;
  const landingPage = getService(services, "landing-page");
  const review = getService(services, "website-review");
  const seo = getService(services, "seo-review");
  const copy = getService(services, "copy-refresh");
  const siteUpdate = getService(services, "site-update");
  const ecommerce = getService(services, "ecommerce");
  const websiteBuild = getService(services, "website-build");
  const brandWebsite = getService(services, "brand-website");
  const notSure = getService(services, "not-sure");

  let mainService = notSure;
  let explanation =
    "Your answers need a little strategic sorting before a useful quote. A project scoping review will define the best route, priority work and likely investment range.";
  const extras: Service[] = [];

  if (answers.need === "brand-website" || answers.priority === "brand-refresh") {
    mainService = brandWebsite;
    explanation =
      "Your answers point towards a joined-up brand and website project, so the work can cover identity, messaging and the site itself in one clear process.";
    extras.push(copy, seo);
  } else if (
    answers.need === "ecommerce" &&
    (answers.website === "no-site" || answers.website === "replace")
  ) {
    mainService = websiteBuild;
    explanation =
      "Because you need ecommerce and a new or replacement site, the strongest route is a full build with store setup included as a key extra.";
    extras.push(ecommerce, copy);
  } else if (
    answers.need === "ecommerce" ||
    answers.priority === "selling-online"
  ) {
    mainService = ecommerce;
    explanation =
      "You are focused on selling online, so the priority is getting products, pages and checkout set up properly in Squarespace.";
    extras.push(copy, seo);
  } else if (answers.need === "landing-page") {
    mainService = landingPage;
    explanation =
      "A single landing page gives your offer, customer proof and enquiry form a clear home. Rob will confirm what fits your budget.";
  } else if (answers.need === "new-site") {
    mainService = websiteBuild;
    explanation =
      "A multi-page website gives your services and work their own pages. Rob will confirm the scope and whether the starting price fits your budget.";
  } else if (
    answers.need === "google" ||
    answers.priority === "visibility"
  ) {
    mainService = seo;
    explanation =
      "Search visibility is the priority, so a practical SEO review and setup should give the site a clearer structure and stronger search signals.";
    extras.push(copy, review);
  } else if (answers.need === "copy" || answers.priority === "messaging") {
    mainService = copy;
    explanation =
      "Your answers suggest the site needs clearer language that guides visitors towards enquiries with more confidence.";
    extras.push(review, seo);
  } else if (
    answers.need === "improve-existing" &&
    answers.priority === "fixing"
  ) {
    mainService = review;
    explanation =
      "You want to understand what is working, what is getting in the way, and what to improve first. An action plan fits that perfectly.";
    extras.push(copy, seo);
  } else if (answers.need === "improve-existing") {
    mainService = siteUpdate;
    explanation =
      "A single-page refresh can improve the design, content and enquiry route on an existing page. Rob will quote separately for wider changes.";
    extras.push(copy, seo);
  }

  return {
    mainService,
    extras: uniqueExtras(extras, mainService),
    explanation,
    nextStep:
      "Send your project brief and Lift Brandworks will review the scope before coming back with a clear, studio-style recommendation."
  };
}
