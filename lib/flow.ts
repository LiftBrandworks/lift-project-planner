import {
  categories,
  goals,
  order,
  packages,
  pricing,
  services,
  partnerBenefit,
  launchBenefit,
  type Category,
  type Package,
} from "@/config/client-config";
import type { Answers, Field, Page } from "@/types/planner";

export const list = (a: Answers, k: string): string[] =>
  Array.isArray(a[k]) ? (a[k] as string[]) : [];
export const value = (a: Answers, k: string) =>
  typeof a[k] === "string" ? String(a[k]).trim() : "";
export const currency = (a: Answers) =>
  /^(us|usa|united states( of america)?|america)$/i.test(
    value(a, "country").replace(/\./g, ""),
  )
    ? "USD"
    : "GBP";
export const selected = (a: Answers) =>
  order.filter((k) => list(a, "categories").includes(k));
export const picks = (a: Answers) => selected(a).flatMap((k) => list(a, k));
export const any = (values: string[], ...keys: string[]) =>
  keys.some((k) => values.includes(k));
export const building = (s: string[]) =>
  any(s, "new-website", "redesign", "ecommerce", "landing-page");
export const money = (n: number, c: string) =>
  (c === "GBP" ? "£" : "$") + n.toLocaleString("en-GB");
export const sections = [
  "",
  "Your business",
  "Your goals",
  "Your services",
  "Working together",
  "Your plan",
  "Your details",
];
export const ongoing = [
  "website-support",
  "management",
  "ai-support",
  "social",
  "teams",
];
export const development = [
  "new-website",
  "redesign",
  "ecommerce",
  "landing-page",
  "apps",
  "integrations",
  "agents",
  "automation",
  "chatbots",
  "quotes",
  "workspaces",
  "leads",
  "identity",
  "refresh",
  "brand-strategy",
  "copywriting",
  "handover",
  "training",
  "audit",
  "subscriptions",
];
export const wantsPackage = (a: Answers) =>
  any([value(a, "approach")], "package", "package-support");
export function suggest(a: Answers) {
  const g = list(a, "goals"),
    cats: Category[] = [];
  if (
    any(g, "brand", "launch", "improve", "sell") ||
    (g.includes("unsure") &&
      any([String(a.stage)], "new", "rebrand", "explore"))
  )
    cats.push("branding");
  if (
    any(g, "enquiries", "sales", "visibility", "social", "support") ||
    (g.includes("unsure") && a.stage === "grow")
  )
    cats.push("marketing");
  if (any(g, "ai", "automate") || (g.includes("unsure") && a.stage === "scale"))
    cats.push("ai");
  return cats;
}
export function preset(params: URLSearchParams) {
  const a: Answers = {};
  const pkg = params.get("package") as Package;
  const ids = ["service", "services", "category", "categories"]
    .flatMap((key) => params.getAll(key))
    .flatMap((v) => v.split(","));
  if (Object.hasOwn(packages, pkg)) {
    a.approach = "package";
    a.package = pkg;
    ids.push(...packages[pkg].defaults);
  }
  const support = params.get("support");
  if (support === "care" || support === "marketing" || support === "full") {
    a.approach = a.package ? "package-support" : "monthly";
    if (support !== "marketing") ids.push("website-support");
    if (support !== "care") ids.push("management");
    if (support === "full") ids.push("ai-support");
  }
  const cats = order.filter((k) => {
    const options = Object.keys(services[k]).filter((id) => ids.includes(id));
    if (options.length) a[k] = options;
    return ids.includes(k) || options.length;
  });
  if (cats.length) a.categories = cats;
  return a;
}
const field = (
  id: string,
  label: string,
  kind: Field["kind"] = "text",
  optional = false,
  hint?: string,
  autoComplete?: string,
): Field => ({ id, label, kind, optional, hint, autoComplete });
const choice = (
  id: string,
  label: string,
  options: Record<string, string>,
  kind: Field["kind"] = "single",
): Field => ({ id, label, options, kind });
const options = (...labels: string[]) =>
  Object.fromEntries(labels.map((x) => [x, x]));
// Each band includes its lower limit and excludes the next cut. A typed
// amount, in contrast, is an inclusive maximum in the chosen currency.
export function budgetLimit(a: Answers, key: "initial" | "monthly") {
  const c = currency(a),
    cuts = pricing[c][key],
    answer = value(a, key + c);
  const stated = !!answer && answer !== "unsure";
  const band = stated && cuts.length ? Number(answer) : undefined;
  const amount = stated && !cuts.length ? Number(answer) : undefined;
  return {
    band,
    amount,
    excludes(rate?: number) {
      if (rate === undefined) return false;
      if (amount !== undefined) return rate > amount;
      return band !== undefined && rate >= (cuts[band] ?? Infinity);
    },
  };
}
export function budget(a: Answers, key: "initial" | "monthly"): Field {
  const c = currency(a),
    cuts = pricing[c][key],
    id = key + c,
    label = key === "initial" ? "One-off investment" : "Monthly investment";
  if (!cuts.length)
    return field(
      id,
      label + " (" + c + ")",
      "budget",
      true,
      "Enter an amount or leave blank for our recommendation",
    );
  const entries = cuts.map((n, i) => [
    String(i),
    i === 0
      ? "Under " + money(n, c)
      : money(cuts[i - 1], c) + " to under " + money(n, c),
  ]);
  entries.push(
    [String(cuts.length), money(cuts[cuts.length - 1], c) + " or more"],
    [
      "unsure",
      key === "initial" ? "I'd like your recommendation" : "Not sure yet",
    ],
  );
  return choice(id, label, Object.fromEntries(entries));
}
// LIFT Host is an expression of interest, independent of any package or retainer.
export function terms(a: Answers) {
  const s = picks(a).filter((id) => id !== "lift-host"),
    recurring = any(s, ...ongoing);
  const monthly =
    any([value(a, "approach")], "monthly", "both", "package-support") ||
    (a.approach === "recommend" &&
      (recurring || list(a, "goals").includes("support")));
  const initial =
    (!s.length && picks(a).includes("lift-host")) ||
    any(s, ...development) ||
    !monthly ||
    a.approach === "both" ||
    wantsPackage(a) ||
    (a.approach === "recommend" && s.some((x) => !ongoing.includes(x)));
  return { initial, monthly };
}
export function flow(a: Answers) {
  const pages: Page[] = [];
  const add = (
    section: number,
    id: string,
    title: string,
    fields: Field[],
    note?: string,
  ) => pages.push({ section, id, title, fields, note });
  add(1, "stage", "Tell us about your business", [
    choice("stage", "Business stage", {
      new: "Starting a new business",
      grow: "Established and looking to grow",
      rebrand: "Rebranding or changing direction",
      scale: "Scaling an existing business",
      explore: "Exploring my options",
    }),
    field("industry", "Industry", "text", false, "For example, architecture"),
    field(
      "country",
      "Country",
      "text",
      false,
      "Start typing your country",
      "country-name",
    ),
  ]);
  add(2, "goals", "What would you like to achieve?", [
    choice("goals", "Objectives", goals, "multi"),
    ...(list(a, "goals").length > 1
      ? [
          choice(
            "primary",
            "Which is your main objective?",
            Object.fromEntries(
              Object.entries(goals).filter(([k]) =>
                list(a, "goals").includes(k),
              ),
            ),
            "select",
          ),
        ]
      : []),
  ]);
  add(
    3,
    "categories",
    "Where can we help?",
    [choice("categories", "Service areas", categories, "multi")],
    "We’ve suggested a starting point. Add or remove any area to shape your plan.",
  );
  const s = picks(a),
    build = building(s),
    web =
      build ||
      any(s, "copywriting", "website-review", "website-support", "handover");
  for (const k of selected(a)) {
    const step = 3;
    add(
      step,
      k,
      {
        branding: "What would you like to create or improve?",
        marketing: "How would you like to reach customers?",
        ai: "What could we help you do more efficiently?",
      }[k],
      [choice(k, categories[k], services[k], "multi")],
      k === "ai"
        ? "LIFT CORP is our AI and automation department. Choose what would make the biggest difference to your team."
        : undefined,
    );
    if (k === "branding") {
      const basics: Field[] = [];
      if (build || any(s, "brand-strategy", "identity", "refresh"))
        basics.push(
          choice(
            "brand",
            "What branding do you have?",
            options(
              "Starting from scratch",
              "Logo only",
              "A full identity",
              "An identity to refresh",
            ),
            "select",
          ),
        );
      if (web)
        basics.push(
          field(
            "website",
            "Existing website URL",
            "url",
            true,
            "example.com",
            "url",
          ),
        );
      if (build || any(s, "copywriting", "website-review"))
        basics.push(
          choice(
            "assets",
            "Copy and photography",
            options(
              "Both ready",
              "Copy only",
              "Photography only",
              "I need help with both",
              "Not sure yet",
            ),
            "select",
          ),
        );

      if (web) {
        const site = [
          choice(
            "platform",
            build ? "Preferred platform" : "Website platform",
            options(
              "Squarespace",
              "Shopify",
              "WordPress",
              "Bespoke / full-stack development",
              "Other",
              "Recommend the best option for me",
            ),
            "select",
          ),
        ];
        if (
          any(
            s,
            "new-website",
            "redesign",
            "ecommerce",
            "copywriting",
            "website-review",
          )
        )
          site.push(
            choice(
              "pages",
              "Approximate page count",
              options("1", "2–5", "6–10", "11–20", "21+", "Not sure yet"),
              "select",
            ),
          );
        if (s.includes("ecommerce"))
          site.push(
            field(
              "products",
              "Roughly how many products and collections?",
              "text",
              false,
              "An estimate or “not sure” is fine",
            ),
          );
        if (build)
          site.push(
            choice(
              "booking",
              "Bookings or memberships?",
              options(
                "Neither",
                "Bookings",
                "Memberships",
                "Both",
                "Not sure yet",
              ),
              "select",
            ),
          );
        if (build || s.includes("website-support"))
          site.push(
            field(
              "features",
              "Integrations or custom features",
              "textarea",
              true,
              "For example, connect a booking calendar to my customer list",
            ),
          );
        basics.push(...site);
        pages[pages.length - 1].note = [
          build && launchBenefit,
          a.platform === "Squarespace" && partnerBenefit,
        ]
          .filter(Boolean)
          .join(" ");
      }
      pages[pages.length - 1].fields.push(...basics);
    }
    if (k === "marketing") {
      pages[pages.length - 1].fields.push(
        field("audience", "Your ideal customers"),
        field("markets", "Towns, regions or countries you serve"),
        field(
          "activity",
          "What marketing are you doing today?",
          "text",
          false,
          "It’s fine to say none",
        ),
        field(
          "target",
          "What would a good result look like?",
          "text",
          true,
          "For example, ten qualified enquiries a month",
        ),
        ...(any(s, "google-ads", "social-ads", "management", "strategy")
          ? [
              field(
                "spend",
                "Current monthly advertising spend (" + currency(a) + ")",
                "budget",
                true,
                "Media spend only, separate from our fees",
              ),
            ]
          : []),
      );
    }
    if (k === "ai") {
      if (s.includes("lift-host")) {
        pages[pages.length - 1].fields.push(
          field(
            "hostVenue",
            "Venue type",
            "text",
            true,
            "For example, pub, restaurant or hotel",
          ),
          field(
            "hostBookings",
            "How do guests book with you?",
            "text",
            true,
            "Booking system, phone or email",
          ),
        );
        if (list(a, "ai").length === 1) continue;
      }
      pages[pages.length - 1].fields.push(
        choice(
          "team",
          "Team size",
          options("Just me", "2–5", "6–20", "21–50", "51+"),
          "select",
        ),
        choice(
          "usage",
          "How often do you use AI?",
          options("Never", "Occasionally", "Most days", "Across our team"),
          "select",
        ),
        field(
          "software",
          "Which tools or apps do you use?",
          "text",
          true,
          "For example, Excel or a booking system",
        ),
        field("tasks", "Which tasks do you repeat most often?", "text", true),
        field(
          "process",
          "Which part of your work would you improve first?",
          "text",
          true,
          "For example, following up new enquiries",
        ),
      );
    }
    for (const field of pages[pages.length - 1].fields.slice(1))
      field.optional = true;
  }
  add(4, "approach", "How would you like to work with us?", [
    choice("approach", "Working arrangement", {
      project: "A one-off project",
      package: "A complete business package",
      "package-support": "A package with ongoing support",
      monthly: "Ongoing monthly support",
      both: "A project followed by ongoing support",
      recommend: "Recommend the best approach",
    }),
  ]);
  if (wantsPackage(a))
    pages[pages.length - 1].fields.push(
      choice("package", "Preferred package", {
        launch: "Launch",
        growth: "Growth",
        stratospheric: "Stratospheric",
        auto: "Recommend a package",
      }),
    );
  const t = terms(a);
  const budgets: Field[] = [];
  if (t.initial) budgets.push(budget(a, "initial"));
  if (t.monthly) budgets.push(budget(a, "monthly"));
  add(
    4,
    "timing",
    "What budget and timing suit you?",
    [
      ...budgets.map((f) =>
        f.options ? { ...f, kind: "select" as const } : f,
      ),
      choice(
        "time",
        "Timescale",
        {
          asap: "As soon as possible",
          month: "Within one month",
          three: "Within three months",
          six: "Within six months",
          exploring: "Just exploring",
        },
        "select",
      ),
      field("notes", "Anything else we should know?", "textarea", true),
    ],
    s.length === 1 && s.includes("lift-host")
      ? "These are planning preferences only. Rob will discuss availability and costs with you."
      : (a.approach === "monthly" && t.initial
          ? "We’ll scope the initial work separately from maintenance. "
          : "") +
          (s.includes("lift-host")
            ? "Exclude advertising spend, web hosting and software subscriptions."
            : "Exclude advertising spend, hosting and software subscriptions."),
  );
  add(5, "preview", "Our recommendation", []);
  add(6, "details", "Where should we send your plan?", [
    field("name", "Full name", "text", false, "", "name"),
    field("businessName", "Business name", "text", false, "", "organization"),
    field("email", "Email address", "email", false, "", "email"),
    field("phone", "Telephone number", "tel", true, "", "tel"),
    ...(!web
      ? [field("website", "Website URL", "url", true, "example.com", "url")]
      : []),
  ]);
  return pages;
}
export function valid(f: Field, a: Answers) {
  const v = value(a, f.id);
  if (f.kind === "multi") {
    const vs = list(a, f.id);
    return (
      vs.length > 0 &&
      new Set(vs).size === vs.length &&
      vs.every((id) => typeof id === "string" && Object.hasOwn(f.options!, id))
    );
  }
  if (!v) return !!f.optional;
  if (f.options) return Object.hasOwn(f.options, v);
  if (
    v.length > (f.kind === "textarea" ? 2000 : 254) ||
    (/[\r\n]/.test(v) && f.kind !== "textarea")
  )
    return false;
  if (f.kind === "email")
    return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v);
  if (f.kind === "url")
    return /^(https?:\/\/)?[^\s/:]+\.[^\s/:]+(:\d+)?([/?#]\S*)?$/i.test(v);
  if (f.kind === "budget") return /^\d{1,10}(\.\d{1,2})?$/.test(v);
  return true;
}
export function display(f: Field, a: Answers) {
  const v = value(a, f.id);
  return f.kind === "multi"
    ? list(a, f.id)
        .map((k) => f.options![k])
        .join(", ")
    : f.kind === "budget" && v
      ? money(+v, currency(a))
      : f.options?.[v] || v || "Not specified";
}
export function clean(a: Answers): Answers {
  return Object.fromEntries(
    flow(a).flatMap((p) =>
      p.fields.map((f) => [
        f.id,
        f.kind === "multi" ? list(a, f.id) : value(a, f.id),
      ]),
    ),
  );
}
