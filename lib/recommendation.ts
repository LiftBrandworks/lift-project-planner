import {
  packages,
  covered,
  publishedRate,
  partners,
  services,
  goals,
  pricing,
  partnerBenefit,
  launchBenefit,
  type Package,
  type Partner,
} from "@/config/client-config";
import type { Answers } from "@/types/planner";
import {
  any,
  building,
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
function ceiling(a: Answers, key: "initial" | "monthly") {
  const c = currency(a),
    cuts = pricing[c][key],
    v = value(a, key + c);
  if (!v || v === "unsure") return Infinity;
  return cuts.length ? (cuts[+v] ?? Infinity) : +v;
}
const labels = { ...services.branding, ...services.marketing, ...services.ai };
const goalMatches: Record<string, string[]> = {
  brand: ["brand-strategy", "identity", "refresh"],
  launch: ["new-website", "landing-page", "ecommerce"],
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

function match(a: Answers, ids: string[]) {
  const has = (...keys: string[]) => any(ids, ...keys);
  const brand = has("identity", "refresh", "brand-strategy");
  const site = has("new-website", "redesign", "ecommerce");
  const campaigns =
    has("strategy", "google-ads", "social-ads", "management", "conversion") ||
    (has("seo", "content") &&
      any(list(a, "goals"), "sales", "visibility", "enquiries"));
  const systems =
    has("integrations", "apps") &&
    (has("agents", "automation", "teams", "leads", "quotes") ||
      a.platform === "Bespoke / full-stack development" ||
      /two.way|sync|multiple systems/i.test(value(a, "features")));
  const requested =
    wantsPackage(a) && Object.hasOwn(packages, value(a, "package"))
      ? (a.package as Package)
      : undefined;
  let pkg: Package | undefined;
  if (a.approach !== "project" && a.approach !== "monthly" && site) {
    if (systems && campaigns && selected(a).length === 3) pkg = "stratospheric";
    else if (brand && campaigns) pkg = "growth";
    else if (
      brand &&
      has("new-website", "ecommerce") &&
      !has("redesign") &&
      a.platform !== "Bespoke / full-stack development"
    )
      pkg = "launch";
  }
  const { monthly } = terms(a);
  const web = has("website-support"),
    marketing = has("management", "social"),
    ai = has("ai-support", "teams");
  let support: Partner | undefined;
  if (monthly) {
    if (web && marketing && ai) support = "full";
    else if (!ai && !(web && marketing)) {
      if (web || (!marketing && building(ids))) support = "care";
      else if (
        marketing ||
        ids.some((k) => Object.hasOwn(services.marketing, k))
      )
        support = "marketing";
    }
  }
  return { pkg, requested, support, systems };
}

export function getRecommendation(a: Answers) {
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
  const { pkg, requested, support, systems } = match(a, ids);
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
  const low = (key: "initial" | "monthly", rate?: number) =>
    rate !== undefined &&
    (pricing[c][key].length ? rate >= ceiling(a, key) : rate > ceiling(a, key));
  const tight =
    t.initial &&
    value(a, "initial" + c) === "0" &&
    pricing[c].initial.length > 0;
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
          ? "a brand, a website and a marketing campaign"
          : "a new website and a brand identity";
    constraints.push(
      packages[requested].title +
        " is designed for " +
        missing +
        ". " +
        (pkg
          ? "Your current scope is closer to " + packages[pkg].title + "."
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
  const limitedMonthly =
    t.monthly &&
    value(a, "monthly" + c) === "0" &&
    pricing[c].monthly.length > 0 &&
    ids.filter((k) => ongoing.includes(k)).length > 1;
  if (limitedMonthly && !monthlyRate)
    constraints.push(
      "With several ongoing needs and a limited monthly budget, choose one regular task to price first. We’ll confirm the fee before adding more work.",
    );
  const budgetConflict =
    low("initial", projectRate) || low("monthly", monthlyRate);
  if (low("initial", projectRate))
    constraints.push(
      packages[pkg!].title +
        " starts at " +
        money(projectRate!, c) +
        ", outside your project budget. This is a comparison price for the complete package.",
    );
  if (
    requested &&
    requested !== pkg &&
    low("initial", publishedRate(c, requested))
  )
    constraints.push(
      "The starting price for your preferred " +
        packages[requested].title +
        " package exceeds your budget.",
    );
  if (low("monthly", monthlyRate))
    constraints.push(
      "The proposed partnership exceeds your monthly budget. Start with one recurring task.",
    );
  const phased =
    budgetConflict ||
    limitedMonthly ||
    (tight && ids.length > 1) ||
    (urgent && (complex || ids.length > 2)) ||
    systems;
  const ranked = priorities(a, ids, primary, phased || urgent);
  const names = ranked.map((k) => labels[k]),
    priority = names[0];
  const title =
    limitedMonthly && !t.initial
      ? "Focused monthly support"
      : low("initial", projectRate)
        ? "A phased start towards " + packages[pkg!].title
        : pkg
          ? packages[pkg].title
          : !t.initial && support
            ? partners[support]
            : names.length === 1
              ? priority
              : t.initial
                ? "Individual services"
                : "Tailored monthly support";
  const target = value(a, "target"),
    audience = value(a, "audience"),
    market = value(a, "markets"),
    industry = value(a, "industry"),
    tools = value(a, "software"),
    task = value(a, "process") || value(a, "tasks");
  const audienceLine =
    audience || market
      ? "Test the first version with " +
        (audience || "prospective customers") +
        (market ? " in " + market : "") +
        "."
      : "";
  const reasons: Record<string, string> = {
    launch:
      "A shared brief for your identity, copy and new site will give customers a consistent first impression.",
    growth:
      "Plan the campaign alongside the new pages so that each advert or search result leads to a relevant offer.",
    stratospheric:
      "Your website and campaigns depend on connected systems. Agree how data moves between them before commissioning the full build.",
  };
  const individualReason = Object.hasOwn(services.ai, ranked[0])
    ? systems
      ? "Test a single handover between systems before connecting the entire process."
      : "Start with a task your team can check by hand. That gives you a baseline for both time saved and accuracy."
    : Object.hasOwn(services.marketing, ranked[0])
      ? value(a, "activity")
        ? "Compare your first test with the results of your current activity (“" +
          value(a, "activity") +
          "”) before increasing spend."
        : "Choose one audience and one channel first so you can tell which enquiries come from the work."
      : has("brand-strategy", "identity", "refresh")
        ? "Agree what customers should recognise and remember about you before investing in finished designs."
        : "Check what a visitor needs to do on the site before committing to layouts or software.";
  const why = pkg
    ? reasons[pkg]
    : !t.initial && support === "care"
      ? "Regular checks on forms, content and updates will help you catch problems before they cost you enquiries."
      : individualReason;
  const phase = phased
    ? "Start with one piece of work — " +
      priority +
      ". " +
      (urgent ? "Agree what can realistically begin this month. " : "") +
      (ranked[1]
        ? "Check its impact before setting a budget for the next priority."
        : "Agree a limited pilot and its cost before proceeding.")
    : "";
  const notes: string[] = [];
  if (systems)
    notes.push(
      "Map the records shared between systems and agree which tool owns each update.",
    );
  else if (has("automation"))
    notes.push(
      "Trial one repeatable task with your existing tools before considering a wider integration.",
    );
  if (building(ids) && pkg !== "launch") notes.push(launchBenefit);
  if (a.platform === "Squarespace") notes.push(partnerBenefit);
  if (has("ecommerce") && value(a, "products"))
    notes.push(
      "Use a sample of your range (“" +
        value(a, "products") +
        "”) to test product variations, checkout and fulfilment.",
    );
  if (any([value(a, "booking")], "Both", "Memberships", "Bookings"))
    notes.push(
      "Test the booking or member journey from sign-up to confirmation before launch.",
    );
  if (a.assets === "I need help with both")
    notes.push(
      "Schedule copy and photography before agreeing the page layouts.",
    );
  if (value(a, "features"))
    notes.push(
      "Check feasibility before choosing a platform for “" +
        value(a, "features") +
        "”.",
    );
  const scope = ranked
    .filter((k) => !pkg || !covered[pkg].includes(k))
    .map((k) => labels[k]);
  if (pkg === "growth" || pkg === "launch") {
    if (has("seo"))
      scope.splice(
        scope.indexOf(labels.seo),
        1,
        "Ongoing SEO beyond the included foundations",
      );
    if (pkg === "growth" && has("google-ads", "social-ads")) {
      for (const key of ["google-ads", "social-ads"])
        if (has(key))
          scope.splice(
            scope.indexOf(labels[key]),
            1,
            labels[key] + " management after campaign set-up",
          );
    }
  }
  if (pkg && any([value(a, "booking")], "Bookings", "Memberships", "Both"))
    scope.push("Booking or membership functionality");
  if (pkg && value(a, "features"))
    scope.push("Custom features and integrations beyond the package");
  if (
    pkg &&
    a.platform === "Bespoke / full-stack development" &&
    pkg !== "stratospheric"
  )
    scope.push("Bespoke development beyond the standard site");
  if (t.initial && t.monthly && !has(...ongoing))
    scope.push(
      support
        ? partners[support] + " after handover"
        : "Monthly support after handover",
    );
  const rate = (n?: number) =>
    n ? "From " + money(n, c) : "Bespoke " + c + " quote after scoping";
  const costs: Record<string, string> = {
    "Initial project": t.initial
      ? low("initial", projectRate)
        ? "First phase to be quoted separately. Full " +
          packages[pkg!].title +
          " package · " +
          rate(projectRate)
        : rate(projectRate)
      : "No initial development identified",
  };
  if (t.monthly)
    costs["Monthly support"] =
      (support ? partners[support] + " · " : "") +
      rate(monthlyRate) +
      (monthlyRate ? " / month" : "") +
      (building(ids) ? " · Website care begins after the included month." : "");
  costs["Advertising spend"] =
    (value(a, "spend")
      ? "Current spend " + money(Number(a.spend), c) + " / month. "
      : "") + "Media spend is separate from our fees.";
  costs["Hosting & subscriptions"] =
    "Hosting and third-party subscriptions are separate.";
  if (pkg && has("ecommerce"))
    notes.push(
      "The website allowance covers the core site. Product migration, checkout and fulfilment need a separate brief.",
    );
  if (support === "full")
    notes.push(
      "You’ve asked for ongoing website, marketing and AI support. Agree a monthly allocation for each area before choosing a full partnership.",
    );
  const approvals: string[] = [];
  if (t.monthly && !monthlyRate) approvals.push("Monthly rate");
  if (c === "USD" && (!projectRate || (t.monthly && !monthlyRate)))
    approvals.push("USD pricing");
  if (scope.length || (!pkg && t.initial))
    approvals.push("Individual scope and fees");
  const tips = [actions[ranked[0]]];
  if (tools || task)
    tips.push(
      "Run one example of " +
        (task ? "“" + task + "”" : "the current process") +
        (tools ? " in " + tools : "") +
        " and record the time taken and any manual corrections.",
    );
  else if (ranked[1]) tips.push(actions[ranked[1]]);
  else if (a.stage === "new")
    tips.push(
      "Show a draft to three potential customers in your sector. Ask them what they would do next and what feels unclear.",
    );
  else
    tips.push(
      "Use a recent customer enquiry as a test case. Identify where the customer needed help.",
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
        ? "Judge the result against your target of “" + target + "”."
        : "Compare " + metric + " before and after the change.",
    ]
      .filter(Boolean)
      .join(" "),
  );
  const prioritiesText = ranked.slice(0, phased ? 2 : 3).map((k) => labels[k]);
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
    why,
    phase,
    constraints,
    priorities: prioritiesText,
    context,
    scope,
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
      "Discuss " +
      priority +
      " first. " +
      constraints.join(" "),
  };
}
export type Plan = ReturnType<typeof getRecommendation>;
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
    "mailto:info@liftbrandworks.com?subject=" +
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
