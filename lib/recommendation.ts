import {
  packages,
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
export function getRecommendation(a: Answers) {
  const s = picks(a),
    cats = selected(a),
    g = list(a, "goals"),
    c = currency(a),
    rates = pricing[c].rates,
    t = terms(a);
  const brand = any(s, "brand-strategy", "identity", "refresh"),
    site = any(s, "redesign", "new-website", "ecommerce");
  const complex =
    any(s, "agents", "automation", "teams", "integrations", "apps") ||
    a.platform === "Bespoke / full-stack development";
  const large =
    complex ||
    a.pages === "21+" ||
    s.includes("ecommerce") ||
    a.booking === "Both" ||
    !!value(a, "features");
  const urgent = a.time === "asap" || a.time === "month";
  const growth =
    any(s, "strategy", "google-ads", "social-ads", "management", "audit") ||
    any(g, "enquiries", "sales", "visibility") ||
    a.stage === "grow" ||
    a.stage === "scale" ||
    a.package === "growth";
  const integrated =
    cats.length === 3 &&
    complex &&
    site &&
    any(s, "agents", "automation", "teams", "integrations", "apps");
  let pkg: Package | undefined;
  if (t.initial && a.approach !== "project") {
    if (integrated) pkg = "stratospheric";
    else if (brand && site)
      pkg = growth && a.package !== "launch" ? "growth" : "launch";
  }
  let support: Partner | undefined;
  if (t.monthly) {
    if (cats.length === 3) support = "full";
    else if (cats.length === 1 && cats[0] === "marketing")
      support = "marketing";
    else if (
      cats.length === 1 &&
      cats[0] === "branding" &&
      any(
        s,
        "website-support",
        "website-review",
        "handover",
        "redesign",
        "new-website",
        "ecommerce",
        "landing-page",
      )
    )
      support = "care";
  }
  const names = cats.flatMap((k) => list(a, k).map((id) => services[k][id]));
  const projectRate = pkg && rates[pkg],
    monthlyRate = support && rates[support];
  const low = (rate: number | undefined, key: "initial" | "monthly") =>
    !!rate &&
    (pricing[c][key].length ? rate >= ceiling(a, key) : rate > ceiling(a, key));
  const overProject = low(projectRate, "initial"),
    overMonth = low(monthlyRate, "monthly");
  const phased =
    overProject ||
    overMonth ||
    (large && (urgent || ceiling(a, "initial") <= pricing[c].initial[1])) ||
    (!pkg && s.length >= 3 && a.initialGBP === "0");
  const first = cats.map((k) => list(a, k)[0]);
  const priority = names[0];
  const title = pkg
    ? packages[pkg].title
    : !t.initial && support
      ? partners[support]
      : names.length === 1
        ? priority
        : t.initial
          ? "Individual services"
          : "Tailored monthly support";
  const why =
    pkg === "launch"
      ? "You need an identity and a website together. Defining your message first gives the design and copy one clear direction."
      : pkg === "growth"
        ? "Your brand and website need to attract customers as well as explain your offer. Planning the campaign and search terms alongside the pages gives each visitor a clear next step."
        : pkg === "stratospheric"
          ? "Your website, marketing and internal systems need to work together. Mapping the journey from first visit to follow-up will help prevent missed enquiries."
          : !t.initial
            ? "A monthly arrangement gives you regular time to review results and adjust your priorities, starting with " +
              priority.toLowerCase() +
              "."
            : "Start with " +
              priority.toLowerCase() +
              ". Scoping this directly lets you focus your investment on the work you selected.";
  const phase = phased
    ? "Start in phases. Agree a small first milestone for " +
      priority.toLowerCase() +
      " within your budget. Review its impact before committing to " +
      (overMonth ? "ongoing support" : "the wider scope") +
      ". The figures below describe the full scope."
    : "";
  const rate = (n?: number) =>
    n ? "From " + money(n, c) : "Bespoke " + c + " estimate after review";
  const costs: Record<string, string> = {
    "Initial project": t.initial
      ? rate(projectRate)
      : "No initial project requested",
  };
  if (t.monthly)
    costs["Optional monthly support"] =
      (support ? partners[support] + " · " : "") +
      rate(monthlyRate) +
      (monthlyRate ? " / month" : "") +
      (building(s) && t.initial
        ? " · Website care starts after the included month."
        : "");
  costs["Advertising spend"] =
    (value(a, "spend")
      ? "Current spend " + money(Number(a.spend), c) + " / month. "
      : "") + "Media costs are separate from management fees.";
  costs["Hosting & subscriptions"] =
    "Hosting, software and third-party fees are separate.";
  const tips = first.map((id) => actions[id]);
  if (tips.length < 3)
    tips.push(
      urgent
        ? "Set a minimum scope for your deadline. Assign one decision maker to approve it this week."
        : cats.includes("marketing")
          ? "Choose a baseline for the next 30 days, such as the number of qualified enquiries from " +
            (value(a, "markets") || "your target market") +
            "."
          : cats.includes("ai")
            ? "Run a supervised trial on five sample cases. Compare time saved and errors with your current process."
            : "Ask three potential customers to explain your offer back to you. Refine anything they find unclear.",
    );
  if (tips.length < 3)
    tips.push(
      cats.includes("ai")
        ? "Set a review date and name the person who can pause the trial if quality drops."
        : "Record this month’s enquiries and sales, then compare them again 30 days after your first change.",
    );
  return {
    title,
    pkg,
    support,
    firstName: value(a, "name").split(/\s+/)[0],
    business: value(a, "businessName"),
    objectives: g.includes("unsure")
      ? "Your starting point is to identify the biggest opportunity in " +
        value(a, "industry").toLowerCase() +
        "."
      : g.map((k) => goals[k as keyof typeof goals]).join(" · "),
    names,
    why,
    phase,
    includes: pkg ? packages[pkg].includes : [],
    notes: [
      large && t.initial
        ? "Rob will scope the technical requirements before confirming the price."
        : null,
      building(s) && launchBenefit,
      a.platform === "Squarespace" && partnerBenefit,
    ].filter(Boolean) as string[],
    costs,
    tips,
    disclaimer:
      "All estimates are indicative and subject to confirmation. Package inclusions are counted once. Additional work will be scoped separately.",
    next: "Rob Allen will review your priorities and email you to agree the scope, timing and investment. You can reply to your plan to arrange a conversation.",
    followUp:
      (phased
        ? "Offer a phased scope. "
        : urgent
          ? "Check capacity and confirm the critical deadline. "
          : a.time === "exploring"
            ? "Offer a low-pressure discovery conversation. "
            : "Confirm the first milestone and success measure. ") +
      "Lead with " +
      priority +
      ".",
  };
}
export type Plan = ReturnType<typeof getRecommendation>;
export function conversation(id: string) {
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
