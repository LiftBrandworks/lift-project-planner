import { firstPhase } from "./first-phase";
import {
  leadInbox,
  packages,
  covered,
  publishedRate,
  partners,
  services,
  goals,
  partnerBenefit,
  launchBenefit,
  type Package,
  type Partner,
} from "@/config/client-config";
import type { Answers } from "@/types/planner";
import {
  any,
  building,
  budgetLimit,
  currency,
  list,
  money,
  picks,
  selected,
  ongoing,
  wantsPackage,
  terms,
  value,
} from "./flow";

const actions: Record<string, string> = {
  "brand-strategy":
    "Write one sentence naming your ideal customer, their problem and why they should choose you.",
  identity:
    "Choose three places your logo needs to work and test it at the smallest size.",
  refresh:
    "Ask three existing customers what they recognise immediately about your brand. Keep those cues in the brief.",
  "new-website":
    "Sketch the path from your homepage to one clear action. Remove any page that doesn’t help someone decide.",
  redesign:
    "Find the three pages that bring in the most enquiries and protect their URLs during the redesign.",
  "landing-page":
    "Draft one headline, one piece of customer proof and one call to action for the page.",
  ecommerce:
    "Walk through a mobile purchase from product selection to payment and note where a buyer might hesitate.",
  copywriting:
    "Use the exact words from a recent customer question to rewrite the first line of your most important page.",
  "website-review":
    "Ask someone new to find a service and make an enquiry on their phone. Record every point of confusion.",
  "website-support":
    "List changes from the last month and mark which ones interrupted your team’s work.",
  handover:
    "Choose three site updates you want to make independently and turn each into a training exercise.",
  strategy:
    "Trace your last five sales back to the channel that brought each customer to you.",
  seo: "Pair each core service with one question customers search for and a page that answers it.",
  "local-seo":
    "Check that your Google Business Profile has accurate hours, service areas and a working enquiry link.",
  "google-ads":
    "Define what counts as a qualified enquiry and test conversion tracking before funding a campaign.",
  "social-ads":
    "Test two distinct customer benefits against the same audience and compare cost per qualified lead.",
  social:
    "Turn three frequently asked questions into posts and measure the conversations each starts.",
  content:
    "Ask a customer what nearly stopped them buying and turn their answer into a short case study.",
  email:
    "Draft a welcome email with one useful tip and one clear action for new subscribers.",
  conversion:
    "Test your enquiry form on mobile and remove one field that you can collect later.",
  management:
    "Build a monthly channel report with spend, qualified enquiries and sales in separate columns.",
  audit:
    "Rank recurring tasks by hours per week and pick one low-risk task for a supervised trial.",
  subscriptions:
    "List every paid tool, monthly cost and active user. Highlight features you pay for twice.",
  agents:
    "Write down one job for an assistant, a good example and the point where a person should take over.",
  teams:
    "Map who checks each handover between roles before introducing AI assistants.",
  automation:
    "Time one repeated task from start to finish and mark the steps where information gets copied.",
  chatbots:
    "Gather ten common questions, approved answers and the situations that need a human reply.",
  quotes:
    "Compare five anonymised quotes and highlight the inputs that change the final estimate.",
  leads:
    "Follow a test enquiry from form to first reply. Record delays and assign an owner for each step.",
  workspaces:
    "List the fields every project needs, then create a sample record with an owner and due date.",
  integrations:
    "Identify the main record for each customer and map which fields need to stay in sync.",
  apps: "Sketch the smallest useful version of the app and walk one future user through it.",
  training:
    "Ask your team to bring one anonymised example of a task they want to practise.",
  "ai-support":
    "Start a log of AI errors, their impact and who reviews each correction.",
};
const labels = { ...services.branding, ...services.marketing, ...services.ai };
const goalMatches: Record<string, string[]> = {
  brand: ["brand-strategy", "identity", "refresh"],
  launch: ["new-website", "redesign", "landing-page", "ecommerce"],
  improve: ["website-review", "redesign", "conversion", "copywriting"],
  sell: ["ecommerce", "conversion", "quotes"],
  enquiries: [
    "leads",
    "conversion",
    "landing-page",
    "local-seo",
    "google-ads",
    "quotes",
  ],
  sales: ["conversion", "ecommerce", "email", "google-ads", "leads"],
  visibility: ["seo", "local-seo", "content", "strategy"],
  social: ["social", "social-ads", "content"],
  ai: ["audit", "training", "agents", "teams", "chatbots", "subscriptions"],
  automate: [
    "automation",
    "integrations",
    "workspaces",
    "leads",
    "quotes",
    "apps",
  ],
  support: ongoing,
  unsure: ["audit", "strategy", "website-review", "brand-strategy"],
};

function priorities(
  a: Answers,
  ids: string[],
  primary: string,
  constrained: boolean,
) {
  const scores = new Map(ids.map((id) => [id, 0]));
  function boost(points: number, ...keys: string[]) {
    for (const k of keys)
      if (scores.has(k)) scores.set(k, scores.get(k)! + points);
  }
  for (const goal of list(a, "goals"))
    boost(goal === primary ? 80 : 16, ...(goalMatches[goal] ?? []));
  const industry = value(a, "industry"),
    audience = value(a, "audience"),
    tools = value(a, "software"),
    work = [a.tasks, a.process, a.target, a.features].join(" ");
  if (/shop|retail|commerce|fashion/i.test(industry))
    boost(23, "ecommerce", "conversion");
  if (
    /hotel|clinic|restaurant|salon|hospitality|trades|plumb|builder/i.test(
      industry,
    ) ||
    /local|nearby|residents/i.test(audience)
  )
    boost(24, "local-seo", "landing-page");
  if (/b2b|business|director|manager/i.test(audience))
    boost(14, "leads", "email", "copywriting");
  if (/crm|hubspot|salesforce|pipedrive/i.test(tools))
    boost(16, "integrations", "leads");
  if (/excel|sheets|spreadsheet/i.test(tools))
    boost(16, "automation", "workspaces");
  if (/quot|estimat|proposal/i.test(work)) boost(48, "quotes");
  if (/enquir|leads?|follow.up|response/i.test(work))
    boost(42, "leads", "chatbots");
  if (/rekey|copy|admin|invoice|manual|repeat|data entry/i.test(work))
    boost(34, "automation", "integrations");
  if (/checkout|basket|orders?|purchas/i.test(work))
    boost(35, "ecommerce", "conversion");
  if (/book|member/i.test(value(a, "booking")))
    boost(12, "new-website", "redesign", "conversion");
  if (a.usage === "Never") boost(28, "training", "audit");
  if (a.stage === "rebrand" || a.brand === "An identity to refresh")
    boost(15, "refresh", "brand-strategy");
  if (a.stage === "new") boost(13, "identity", "new-website");
  if (a.approach === "monthly") boost(10, ...ongoing);
  if (constrained)
    boost(
      25,
      "website-review",
      "conversion",
      "audit",
      "landing-page",
      "strategy",
      "automation",
    );
  // Stable tie-break independent of checkbox order or the order of categories.
  return [...ids].sort(
    (x, y) => scores.get(y)! - scores.get(x)! || x.localeCompare(y, "en"),
  );
}

function matchProject(a: Answers, initial: string[]) {
  const has = (...keys: string[]) => any(initial, ...keys);
  const brand = has("identity", "refresh", "brand-strategy");
  const site = has("new-website", "redesign", "ecommerce");
  // Only a deliverable in the larger package can justify an upgrade.
  const campaigns = has("strategy", "google-ads", "social-ads");
  const systems =
    has("integrations", "apps") &&
    (has("agents", "automation", "leads", "quotes") ||
      a.platform === "Bespoke / full-stack development" ||
      /two.way|bidirectional|multiple systems/i.test(value(a, "features")));
  const requested =
    wantsPackage(a) && Object.hasOwn(packages, value(a, "package"))
      ? (a.package as Package)
      : undefined;
  let pkg: Package | undefined;
  if (a.approach !== "project" && a.approach !== "monthly" && site) {
    if (systems && campaigns) pkg = "stratospheric";
    else if (brand && campaigns) pkg = "growth";
    else if (
      has("identity") &&
      has("new-website", "ecommerce") &&
      !has("redesign") &&
      a.platform !== "Bespoke / full-stack development"
    )
      pkg = "launch";
  }
  return { pkg, requested, systems };
}

function matchSupport(recurring: string[]): Partner | undefined {
  const web = recurring.includes("website-support"),
    marketing = recurring.some((k) => Object.hasOwn(services.marketing, k)),
    ai = any(recurring, "ai-support", "teams");
  if (web && marketing && ai) return "full";
  if (ai || (web && marketing)) return;
  if (web) return "care";
  if (marketing) return "marketing";
}

const focus: Record<string, string> = {
  brand:
    "customers should recognise the business wherever they first come across it",
  launch:
    "the new website should make it easy to understand the offer and take the next step",
  improve:
    "the most useful website changes will remove the obstacles visitors encounter on their way to an enquiry",
  sell: "buyers need a clear route from choosing a product or service to completing payment",
  enquiries: "the key measure is how many suitable prospects get in touch",
  sales: "the priority is to turn more expressions of interest into orders",
  visibility:
    "being found for a specific service matters more than attracting visits from unrelated searches",
  social:
    "the best measure of progress is how often a post starts a conversation with a potential customer",
  ai: "the best place to trial AI is a familiar task whose results the team can check",
  automate:
    "the safest way to automate repetitive tasks is to test one handover at a time",
  support: "regular support should take a recurring job off the team’s hands",
};
function short(a: Answers, key: string) {
  const s = value(a, key)
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "");
  return s.length > 90 ? s.slice(0, 87).replace(/\s+\S*$/, "") + "…" : s;
}
function phrase(s: string) {
  return s.replace(
    /^(Manual|Following|Producing|Sending|Preparing|Improving|Responding|Quoting|Local|Small|Busy|New|Existing|Young|Families|People|Homeowners|Businesses|Customers|Parents|Reduce|Managing|Tracking|Increasing|Converting|Data|Late|Slow|Chasing|Booking|Updating|Repeating|Copying|Ten|More|Faster)\b/,
    (word) => word.toLowerCase(),
  );
}
function marketArea(a: Answers) {
  const market = short(a, "markets");
  if (!market) return "";
  if (/^(in|across|around|throughout) /i.test(market))
    return " " + market[0].toLowerCase() + market.slice(1);
  if (/^(nationwide|worldwide|globally|online|uk-wide)$/i.test(market))
    return " " + market.replace(/^([NWOG])/, (x) => x.toLowerCase());
  return (
    " in " +
    (/^(UK|USA?|United Kingdom|United States|Midlands|South West|North West)$/i.test(
      market,
    )
      ? "the "
      : "") +
    market
  );
}
function software(a: Answers) {
  const s = short(a, "software").replace(/^(we|i) (currently )?use /i, "");
  return /^(none|nothing|no|n\/a|no software)$/i.test(s) ? "" : s;
}
function executiveSummary(a: Answers, primary: string, first: string) {
  const area = marketArea(a),
    tools = software(a),
    task = short(a, "process") || short(a, "tasks");
  const business = value(a, "businessName") || "your business";
  const aim =
    focus[primary] ??
    (Object.hasOwn(services.ai, first)
      ? "a useful first test is whether the team can save time without introducing errors"
      : Object.hasOwn(services.marketing, first)
        ? "the first question is which channel brings in customers who are ready to buy"
        : first === "ecommerce"
          ? "the first test is whether a customer can complete a purchase on a phone"
          : "the first test is whether a new customer can explain the offer and see what to do next");
  const lines = ["For " + business + ", " + aim + "."];
  if (area)
    lines.push(
      "Start with " +
        (phrase(short(a, "audience")) || "customers") +
        area +
        ".",
    );
  if (task && !/^(none|nothing|no|n\/a)$/i.test(task)) {
    if (/^(we|our|i|my|it|the team)\b/i.test(task)) {
      const detail = task
        .replace(/^we\b/i, "you")
        .replace(/^our\b/i, "your")
        .replace(/^my\b/i, "your")
        .replace(/^I am\b/i, "you are")
        .replace(/^I\b/i, "you");
      lines.push("You mentioned that " + detail + ".");
    } else if (
      /^(improve|reduce|speed up|simplify|automate|cut|save|increase)\b/i.test(
        task,
      )
    )
      lines.push(
        "The first step is to " + task[0].toLowerCase() + task.slice(1) + ".",
      );
    else lines.push("We’d look first at " + phrase(task) + ".");
  }
  if (tools)
    lines.push(
      "Check what’s possible with " +
        tools +
        " before paying for new software.",
    );
  return lines.join(" ");
}
function standardPlan(a: Answers) {
  const ids = picks(a),
    has = (...keys: string[]) => any(ids, ...keys),
    g = list(a, "goals"),
    c = currency(a),
    t = terms(a);
  const primary = g.includes(value(a, "primary"))
    ? value(a, "primary")
    : g.length === 1
      ? g[0]
      : "unsure";
  const initial = t.initial ? ids.filter((k) => !ongoing.includes(k)) : [];
  const recurring = ids.filter((k) => !initial.includes(k));
  // A monthly-only website request also needs a separately quoted build.
  if (a.approach === "monthly" && !recurring.length && building(initial))
    recurring.push("website-support");
  const { pkg, requested, systems } = matchProject(a, initial);
  const support = t.monthly ? matchSupport(recurring) : undefined;

  const objective =
    primary === "unsure"
      ? has("ecommerce")
        ? "Make it easier for customers to buy online"
        : has("automation", "integrations", "workspaces")
          ? "Reduce the time spent on manual work"
          : has("new-website", "identity")
            ? "Give customers a clear first impression of the business"
            : has("seo", "local-seo", "social")
              ? "Help potential customers find the business"
              : "Identify the most useful change to test first"
      : goals[primary as keyof typeof goals];
  const projectRate = pkg && publishedRate(c, pkg),
    monthlyRate = support && publishedRate(c, support);
  const urgent = a.time === "asap" || a.time === "month";
  const projectBudget = budgetLimit(a, "initial"),
    monthlyBudget = budgetLimit(a, "monthly");
  const outsideProject = projectBudget.excludes(projectRate),
    outsideMonthly = monthlyBudget.excludes(monthlyRate);
  // The lowest bands prompt a smaller brief for bespoke work. These are
  // planning choices, never an inference about an unpublished minimum fee.
  const smallProject =
    t.initial &&
    (outsideProject ||
      (projectRate === undefined &&
        (projectBudget.band === 0 ||
          (pkg === "stratospheric" && projectBudget.band === 1) ||
          projectBudget.amount !== undefined)));
  const smallMonthly =
    t.monthly &&
    (outsideMonthly ||
      (monthlyRate === undefined &&
        (monthlyBudget.band === 0 ||
          (support === "full" && monthlyBudget.band === 1) ||
          monthlyBudget.amount !== undefined)));
  const complex =
    systems ||
    has("apps", "ecommerce") ||
    a.pages === "21+" ||
    a.booking === "Both" ||
    a.platform === "Bespoke / full-stack development";
  const constraints: string[] = [];
  if (requested && requested !== pkg) {
    const missing =
      requested === "stratospheric"
        ? "a website, coordinated campaigns and connected business systems"
        : requested === "growth"
          ? "a brand, a website and a marketing strategy or campaign set-up"
          : "a new website and a brand identity";
    constraints.push(
      packages[requested].title +
        " is designed for " +
        missing +
        ". " +
        (pkg
          ? pkg === "growth" && requested === "launch"
            ? "Your campaign work calls for the additional marketing provision in Growth."
            : "Your current scope is closer to " + packages[pkg].title + "."
          : "Your selections call for a tailored brief instead."),
    );
  }
  if (wantsPackage(a) && !pkg && !requested)
    constraints.push(
      "None of our standard packages covers this combination closely enough. We’ll scope the individual services together.",
    );
  if (has("new-website") && has("redesign"))
    constraints.push(
      "You selected a new site and a redesign. First decide what to keep from the current site. We’ll scope one build unless you need two distinct sites.",
    );
  if (has("identity") && has("refresh"))
    constraints.push(
      "Decide which parts of your identity to retain before choosing between a refresh and a new design.",
    );
  if (a.approach === "monthly" && t.initial)
    constraints.push(
      "Your monthly preference covers ongoing work. The initial set-up or development needs its own scope and budget.",
    );
  if (
    ((primary === "automate" && !selected(a).includes("ai")) ||
      (primary === "launch" && !building(ids)) ||
      (primary === "brand" && !has("brand-strategy", "identity", "refresh"))) &&
    !pkg
  )
    constraints.push(
      "Your chosen services may only partly address your main goal. Agree how you’ll measure success before committing to the work.",
    );
  if (!t.monthly && has(...ongoing))
    constraints.push(
      "You selected ongoing work with a one-off arrangement. We’ll agree the handover first and quote any continuing service separately.",
    );
  const projectWarning = outsideProject
    ? packages[pkg!].title +
      " starts at " +
      money(projectRate!, c) +
      ", outside your project budget. The complete package is shown for comparison only."
    : smallProject && pkg
      ? packages[pkg].title +
        " needs a separate quote. We’ll price a smaller first phase against your project budget before considering the full package."
      : "";
  if (projectWarning) constraints.push(projectWarning);
  if (
    requested &&
    requested !== pkg &&
    projectBudget.excludes(publishedRate(c, requested))
  )
    constraints.push(
      "The starting price for your preferred " +
        packages[requested].title +
        " package exceeds your budget.",
    );
  if (outsideMonthly)
    constraints.push(
      "The full monthly service exceeds your budget. We’ll quote for one recurring task separately.",
    );
  else if (smallMonthly && recurring.length > 1)
    constraints.push(
      (monthlyBudget.amount === undefined
        ? "With a limited monthly budget,"
        : "To check the fit with your monthly budget,") +
        " start with one recurring task. " +
        (support === "full"
          ? "Full Partnership can wait until the wider work has been costed."
          : "We’ll price the other services separately."),
    );
  const ranked = priorities(a, ids, primary, smallProject || urgent);
  const projectFirst = ranked.find((k) => initial.includes(k));
  const supportFirst =
    ranked.find((k) => recurring.includes(k)) ?? recurring[0];
  const pilot = smallProject ? (projectFirst ?? ranked[0]) : undefined;
  const monthlyPilot = smallMonthly ? supportFirst : undefined;
  const phased =
    smallProject ||
    smallMonthly ||
    (urgent && (complex || initial.length > 2)) ||
    systems;
  const names = ranked.map((k) => labels[k]);
  const supportTitle =
    smallMonthly &&
    (support === "full" || outsideMonthly || recurring.length > 1 || !support)
      ? "Focused monthly support"
      : support
        ? partners[support]
        : "Tailored monthly support";
  const title = !t.initial
    ? supportTitle
    : pkg
      ? (smallProject ? "A phased start towards " : "") + packages[pkg].title
      : smallProject
        ? "A focused first project"
        : names.length === 1
          ? names[0]
          : "Individual services";
  const phase = [
    pilot && firstPhase[pilot],
    monthlyPilot && monthlyPilot !== pilot && firstPhase[monthlyPilot],
  ]
    .filter(Boolean)
    .join(". ");
  const prioritiesText = [
    ...(pilot
      ? [firstPhase[pilot]]
      : ranked
          .filter((k) => initial.includes(k))
          .slice(0, phased ? 2 : 3)
          .map((k) => labels[k])),
    ...(monthlyPilot
      ? [firstPhase[monthlyPilot]]
      : t.monthly
        ? [supportFirst ? labels[supportFirst] : supportTitle]
        : []),
  ];
  if (!prioritiesText.length) prioritiesText.push(names[0]);
  const target = short(a, "target"),
    audience = phrase(short(a, "audience")),
    industry = value(a, "industry"),
    tools = software(a),
    task = value(a, "process") || value(a, "tasks");
  const audienceLine =
    audience && !marketArea(a)
      ? "Test the first version with " + audience + "."
      : "";
  const reasons: Record<string, string> = {
    launch:
      "Launch brings the identity, copy and website into one brief, so the design and messaging can be agreed together.",
    growth:
      "Plan the campaign alongside the new pages so that each advert or search result leads to a relevant offer.",
    stratospheric:
      "Your website and campaigns depend on connected systems. Agree how data moves between them before commissioning the full build.",
  };
  const individualReason = Object.hasOwn(services.ai, ranked[0])
    ? systems
      ? "A test with one shared record will reveal conflicting updates before you connect the wider system."
      : "A supervised trial lets your team check accuracy and time saved before changing the way they work."
    : Object.hasOwn(services.marketing, ranked[0])
      ? "Tracking one channel from first visit to sale will show which enquiries justify further spending."
      : has("brand-strategy", "identity", "refresh")
        ? "A clear visual direction helps customers recognise you across different channels."
        : "A clear route from the first visit to an enquiry makes it easier to see where customers need help.";
  const why = pkg
    ? reasons[pkg]
    : !t.initial && support === "care"
      ? "Regular checks on forms and content can catch problems before they cost you enquiries."
      : individualReason;
  const notes: string[] = [];
  if (urgent && (complex || initial.length > 2))
    notes.push(
      "For a start this month, agree the first deliverable and check availability before setting a launch date.",
    );
  if (systems)
    notes.push(
      "Map the records shared between systems and agree which tool owns each update.",
    );
  else if (has("automation"))
    notes.push(
      "Trial one repeatable task with your existing tools before considering a wider integration.",
    );
  if (building(ids) && pkg !== "launch")
    notes.push(
      smallProject
        ? "A future website build would include one month of post-launch support."
        : launchBenefit,
    );
  if (a.platform === "Squarespace") notes.push(partnerBenefit);
  if (has("ecommerce") && value(a, "products"))
    notes.push(
      "Test product variations, checkout and fulfilment with a small sample of your range.",
    );
  if (any([value(a, "booking")], "Both", "Memberships", "Bookings"))
    notes.push(
      "Test the booking or member journey from sign-up to confirmation before launch.",
    );
  if (a.assets === "I need help with both")
    notes.push(
      "Schedule copy and photography before agreeing the page layouts.",
    );
  const scope: string[] = [],
    management: string[] = [];
  for (const k of ranked) {
    if (recurring.includes(k)) {
      management.push(labels[k]);
      continue;
    }
    if (pkg && k === "seo") {
      if (pkg !== "stratospheric")
        management.push("Ongoing SEO beyond the included foundations");
      continue;
    }
    if (pkg && pkg !== "launch" && any([k], "google-ads", "social-ads")) {
      management.push(labels[k] + " management after campaign set-up");
      continue;
    }
    if (!pkg || !covered[pkg].includes(k))
      scope.push(
        k === "ecommerce" && pkg
          ? "Product migration, checkout and fulfilment"
          : labels[k],
      );
  }
  if (any([value(a, "booking")], "Bookings", "Memberships", "Both"))
    scope.push("Booking or membership functionality");
  if (value(a, "features"))
    scope.push("Custom features beyond the agreed specification");
  if (
    pkg &&
    a.platform === "Bespoke / full-stack development" &&
    pkg !== "stratospheric"
  )
    scope.push("Bespoke development beyond the standard site");
  if (t.monthly && !recurring.some((k) => ids.includes(k)))
    management.push(
      support ? partners[support] : "Monthly tasks to agree at handover",
    );
  const includesTitle = smallProject
    ? "Full package for comparison"
    : "Package includes";
  const supportScope =
    smallMonthly && recurring.length > 1
      ? "Wider ongoing work to quote separately"
      : "Ongoing work to quote separately";
  const rate = (n?: number) =>
    n !== undefined
      ? "From " + money(n, c)
      : "Bespoke " + c + " quote after scoping";
  const costs: Record<string, string> = {
    "Initial project": !t.initial
      ? "No initial development identified"
      : smallProject
        ? pkg && projectRate !== undefined
          ? "First phase to be quoted separately. Full " +
            packages[pkg].title +
            " package · " +
            rate(projectRate)
          : "First phase · " + rate()
        : rate(projectRate),
  };
  if (t.monthly)
    costs["Monthly support"] =
      supportTitle +
      " · " +
      rate(smallMonthly ? undefined : monthlyRate) +
      (monthlyRate !== undefined && !smallMonthly ? " / month" : "") +
      (building(ids) &&
      recurring.includes("website-support") &&
      (!smallMonthly || supportFirst === "website-support")
        ? smallProject
          ? " · If you go ahead with the build, paid care starts after the included month."
          : " · Paid care starts after the included month."
        : "");
  costs["Advertising spend"] =
    (value(a, "spend")
      ? "Current spend " + money(Number(a.spend), c) + " / month. "
      : "") + "Media spend is separate from our fees.";
  costs["Hosting & subscriptions"] =
    "Allow separately for hosting, licences and third-party subscriptions.";
  const approvals: string[] = [];
  if (t.monthly && (monthlyRate === undefined || smallMonthly))
    approvals.push("Monthly rate");
  if (
    c === "USD" &&
    ((t.initial && projectRate === undefined) ||
      (t.monthly && monthlyRate === undefined))
  )
    approvals.push("USD pricing");
  if (scope.length || smallProject || (!pkg && t.initial))
    approvals.push("Individual scope and fees");
  if (pkg && projectRate === undefined)
    approvals.push(packages[pkg].title + " pricing");
  const tips = [
    actions[
      pilot ??
        (!t.initial ? monthlyPilot : undefined) ??
        projectFirst ??
        ranked[0]
    ],
  ];
  if (tools || task)
    tips.push(
      "Time a typical task" +
        (tools ? " using " + tools : "") +
        " and record any manual corrections before testing a change.",
    );
  else if (projectFirst && monthlyPilot) tips.push(actions[monthlyPilot]);
  else if (ranked[1] && !pilot && !smallMonthly)
    tips.push(
      actions[
        ranked.find((k) => k !== (projectFirst ?? ranked[0])) ?? ranked[1]
      ],
    );
  else if (smallMonthly && supportFirst)
    tips.push(
      "Agree who will review the first month’s results and which tasks can wait.",
    );
  else if (Object.hasOwn(services.ai, ranked[0]))
    tips.push(
      "Check the trial against a known example and record any errors before using live data.",
    );
  else
    tips.push(
      "Show the draft to a prospective customer and ask what they would do next.",
    );
  const metric =
    primary === "brand"
      ? "how easily customers recognise your brand"
      : primary === "social"
        ? "enquiries from social channels"
        : any([primary], "sales", "sell")
          ? "completed sales"
          : any([primary], "automate", "ai")
            ? "hours saved and corrections needed"
            : primary === "visibility"
              ? "relevant search visits"
              : "qualified enquiries";
  tips.push(
    [
      audienceLine,
      target
        ? "Measure progress against your stated target · " + target + "."
        : "Compare " + metric + " before and after the change.",
    ]
      .filter(Boolean)
      .join(" "),
  );

  // Use the same ranked work and indicative costs before and after contact capture.
  const previewProject = outsideProject
    ? packages[pkg!].title +
      " starts at " +
      money(projectRate!, c) +
      ", above your budget. We’ll quote for the first phase separately."
    : projectWarning || costs["Initial project"];
  const previewMonthly =
    monthlyRate === undefined && support === "marketing"
      ? "We’ll quote separately for ongoing marketing."
      : costs["Monthly support"];
  const previewSteps = [
    {
      title: prioritiesText[0],
      detail: pilot || (!projectFirst && monthlyPilot) ? "" : tips[0],
    },
  ];
  const nextProject = ranked.find((k) => {
    if (!projectFirst || k === projectFirst || !initial.includes(k))
      return false;
    return ![
      ["new-website", "redesign"],
      ["identity", "refresh"],
    ].some((pair) => pair.includes(k) && pair.includes(projectFirst));
  });
  if (nextProject) {
    previewSteps.push(
      pilot
        ? {
            title: "Next, if the budget allows",
            detail: firstPhase[nextProject],
          }
        : { title: labels[nextProject], detail: actions[nextProject] },
    );
  }
  if (t.monthly && projectFirst && supportFirst) {
    previewSteps.push({
      title: labels[supportFirst],
      detail: monthlyPilot ? firstPhase[monthlyPilot] : actions[supportFirst],
    });
  } else if (previewSteps.length < 3) {
    previewSteps.push({ title: "How to measure progress", detail: tips[2] });
  }
  const context = [
    "Industry · " + industry,
    value(a, "team") && "Team · " + value(a, "team"),
    value(a, "platform") &&
      !value(a, "platform").startsWith("Recommend") &&
      "Platform · " + value(a, "platform"),
  ]
    .filter(Boolean)
    .join("   /   ");
  return {
    title,
    pkg,
    support,
    firstName: value(a, "name").split(/\s+/)[0],
    business: value(a, "businessName"),
    objective,
    objectives: g
      .filter((k) => k !== primary)
      .map((k) => goals[k as keyof typeof goals])
      .join(" · "),
    names,
    summary: executiveSummary(a, primary, projectFirst ?? ranked[0]),
    why,
    phase,
    prioritiesTitle: phase ? "Where to start" : "Recommended priorities",
    constraints,
    priorities: prioritiesText,
    previewSteps,
    previewProject,
    previewMonthly,
    previewConstraints: constraints.filter((x) => x !== projectWarning),
    context,
    scope,
    management,
    includesTitle,
    supportScope,
    approvals,
    includes: pkg ? packages[pkg].includes : [],
    notes,
    costs,
    tips,
    disclaimer:
      "Any starting prices are indicative and subject to confirmation. We’ll agree the cost of separately scoped work before you commit.",
    next: "Rob Allen will review your priorities and get in touch to agree the scope, timing and investment.",
    followUp:
      (phased
        ? "Propose a phased brief. "
        : urgent
          ? "Check availability. "
          : "Confirm the success measure. ") +
      "First priority · " +
      prioritiesText[0] +
      ". " +
      constraints.join(" "),
  };
}
export type Plan = ReturnType<typeof standardPlan> & { host: string };

export function getRecommendation(a: Answers): Plan {
  const ids = picks(a);
  if (!ids.includes("lift-host")) return { ...standardPlan(a), host: "" };

  const host =
    "LIFT Host is in development. Rob will discuss your venue and costs with you. Live booking availability depends on a compatible integration.";
  const setup = "LIFT Host set-up";
  const management =
    "Weekly training and improvements by Rob, with a monthly report on guest questions, booking patterns and unmet demand";
  const purpose =
    "LIFT Host is a managed AI sales and insights service for pubs, restaurants and hotels. It can answer guest questions, suggest alternatives and guide guests towards a booking or hand an enquiry to your team.";
  const next =
    "Rob Allen will get in touch to discuss your venue, booking process and how LIFT Host could help.";
  const followUp =
    "Discuss LIFT Host with the venue, check the booking system and confirm availability, set-up and ongoing costs before quoting.";
  const quote =
    "Set-up and ongoing management to be discussed separately with Rob.";
  const booking = short(a, "hostBookings");
  const venue = short(a, "hostVenue");
  const discussion = booking
    ? "We’ll review how you take bookings (" +
      booking +
      ") and when your team should take over."
    : "We’ll review how guests book and when your team should take over.";

  if (ids.length > 1) {
    // Score and price the other work exactly as if Host had not been selected.
    const ai = list(a, "ai").filter((id) => id !== "lift-host");
    const base = standardPlan({
      ...a,
      ai,
      categories: selected(a).filter((k) => k !== "ai" || ai.length),
    });
    return {
      ...base,
      host:
        host +
        " We’ll discuss LIFT Host separately from your other services." +
        (ids.includes("chatbots")
          ? " We’ll check for overlap before quoting for a separate chatbot."
          : ""),
      names: [...base.names, services.ai["lift-host"]],
      notes: [...base.notes, purpose, discussion, management + "."],
      priorities: [
        ...base.priorities,
        "Discuss LIFT Host for your venue with Rob",
      ],
      costs: { ...base.costs, "LIFT Host": quote },
      approvals: [...base.approvals, "LIFT Host availability and fees"],
      followUp: base.followUp + " " + followUp,
      next: "Rob Allen will discuss your plan and your interest in LIFT Host with you.",
      previewSteps: [
        ...base.previewSteps,
        { title: "LIFT Host · separate discussion", detail: discussion },
      ],
    };
  }
  const goalsSelected = list(a, "goals");
  const primary = goalsSelected.includes(value(a, "primary"))
    ? value(a, "primary")
    : goalsSelected[0];
  const objective =
    primary === "unsure"
      ? "Turn more guest enquiries into bookings"
      : goals[primary as keyof typeof goals];
  const steps = [
    {
      title: "Review one guest enquiry that didn’t lead to a booking",
      detail:
        "Rob will discuss the questions guests ask most often and where bookings are lost.",
    },
    { title: "Check the booking journey", detail: discussion },
    {
      title: "Agree what to measure",
      detail:
        "We’ll identify which guest questions, alternative booking requests and missed sales opportunities to track.",
    },
  ];
  const initial =
    "Rob will confirm the scope and cost of setting up LIFT Host.";
  const monthly = "Ongoing management will be quoted separately.";
  return {
    title: "LIFT Host",
    host,
    pkg: undefined,
    support: undefined,
    firstName: value(a, "name").split(/\s+/)[0],
    business: value(a, "businessName"),
    objective,
    objectives: goalsSelected
      .filter((k) => k !== primary)
      .map((k) => goals[k as keyof typeof goals])
      .join(" · "),
    names: [services.ai["lift-host"]],
    summary:
      "For " +
      (value(a, "businessName") || "your venue") +
      ", we’d explore how to turn more guest enquiries into bookings and spot demand you might be missing.",
    why: purpose,
    phase: steps[0].title,
    prioritiesTitle: "What to discuss with Rob",
    priorities: steps.map((s) => s.title),
    tips: steps.map((s) => s.detail),
    previewSteps: steps,
    previewProject: initial,
    previewMonthly: monthly,
    constraints: wantsPackage(a)
      ? ["LIFT Host is scoped separately from our business packages."]
      : [],
    previewConstraints: wantsPackage(a)
      ? ["LIFT Host is scoped separately from our business packages."]
      : [],
    context: "Venue · " + (venue || value(a, "industry")),
    scope: [setup + " using your menus, opening hours, policies and offers"],
    management: [management],
    includesTitle: "",
    supportScope: "Ongoing management",
    includes: [],
    notes: [],
    costs: { "Initial project": initial, "Ongoing management": monthly },
    approvals: ["LIFT Host availability and fees"],
    disclaimer:
      "This registers your interest. No price or start date has been agreed.",
    next,
    followUp,
  };
}
export function conversation(
  id: string,
  booking = process.env.NEXT_PUBLIC_BOOKING_URL,
) {
  if (booking) {
    try {
      const url = new URL(booking);
      if (url.protocol === "https:" && !url.username && !url.password)
        return url.href;
    } catch {
      /* Use the studio inbox when the booking link is invalid. */
    }
  }
  return (
    "mailto:" +
    leadInbox +
    "?subject=" +
    encodeURIComponent(
      "Growth plan " + id.slice(0, 8) + " — conversation with Rob",
    ) +
    "&body=" +
    encodeURIComponent(
      "Hi Rob,\n\nI’d like to arrange a conversation about my growth plan. When would suit you?\n\nReference: " +
        id,
    )
  );
}
