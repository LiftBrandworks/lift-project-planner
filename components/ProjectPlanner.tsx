"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  campaignKeys,
  order,
  packages,
  plannerConfig,
  publishedRate,
  type Package,
} from "@/config/client-config";
import {
  clean,
  currency,
  display,
  flow,
  list,
  money,
  preset,
  sections,
  suggest,
  valid,
  value,
} from "@/lib/flow";
import {
  conversation,
  getRecommendation,
  type Plan,
} from "@/lib/recommendation";
import type { Answers, Field, Submission } from "@/types/planner";

type Result = {
  plan: Plan;
  emailSent?: boolean;
  visitorEmailSent?: boolean;
  proof?: string;
  ticket?: string;
  id?: string;
  sandbox?: boolean;
  preview?: { admin: string; customer: string };
};
const pad = (n: number) => String(n).padStart(2, "0");
function Arrow() {
  return <span aria-hidden="true">→</span>;
}
function Question({
  f,
  a,
  set,
  showError,
}: {
  f: Field;
  a: Answers;
  set: (v: string | string[]) => void;
  showError: boolean;
}) {
  const multi = f.kind === "multi",
    error = showError && !valid(f, a);
  const attrs = {
    id: f.id,
    name: f.id,
    autoComplete: f.autoComplete,
    required: !f.optional,
    "aria-invalid": error,
    "aria-describedby": error ? f.id + "-error" : undefined,
  };
  const label = (
    <>
      {f.label}
      {f.optional && <small> (optional)</small>}
    </>
  );
  const msg = error && (
    <span role="alert" className="error" id={attrs["aria-describedby"]}>
      {f.kind === "url"
        ? "Enter a website like example.com."
        : f.kind === "email"
          ? "Enter a valid email address."
          : f.kind === "budget"
            ? "Enter a positive amount using numbers only, or leave this blank."
            : "Please complete this answer."}
    </span>
  );
  if (f.kind === "single" || multi)
    return (
      <fieldset>
        <legend
          className={["package", "stage"].includes(f.id) ? "helper" : "sr"}
        >
          {f.label}
        </legend>
        {multi && <div className="helper">Select all that apply</div>}
        <div className={"choices " + f.id}>
          {Object.entries(f.options!).map(([id, text], i) => {
            const checked = multi ? list(a, f.id).includes(id) : a[f.id] === id;
            const pkg =
              f.id === "package" && Object.hasOwn(packages, id)
                ? packages[id as Package]
                : null;
            const rate = pkg && publishedRate(currency(a), id as Package);
            const category = f.id === "categories";
            return (
              <label key={id} className={"card" + (checked ? " on" : "")}>
                <input
                  type={multi ? "checkbox" : "radio"}
                  name={f.id}
                  value={id}
                  checked={checked}
                  onChange={() => {
                    if (!multi) return set(id);
                    const was = list(a, f.id);
                    set(
                      checked
                        ? was.filter((x) => x !== id)
                        : id === "unsure"
                          ? [id]
                          : [...was.filter((x) => x !== "unsure"), id],
                    );
                  }}
                />
                {category && <strong>{pad(i + 1)}</strong>}
                {pkg && (
                  <img src={"/" + id + ".png"} alt="" width="44" height="44" />
                )}
                <span>
                  {text}
                  {category && id === "ai" && (
                    <small>
                      Includes LIFT Host for pubs, restaurants and hotels
                    </small>
                  )}
                  {id === "lift-host" && (
                    <small>
                      Managed AI sales and guest insights for pubs, restaurants
                      and hotels. In development · Register your interest.
                    </small>
                  )}
                  {pkg && (
                    <small>
                      {rate
                        ? "From " + money(rate, currency(a))
                        : "Bespoke pricing"}{" "}
                      · {pkg.includes.slice(0, 2).join(", ")}
                    </small>
                  )}
                  {category &&
                    suggest(a).includes(id as (typeof order)[number]) && (
                      <small>Suggested for you</small>
                    )}
                </span>
                <i aria-hidden="true">{checked ? "✓" : ""}</i>
              </label>
            );
          })}
        </div>
        {msg}
      </fieldset>
    );
  return (
    <div className={"field " + f.kind}>
      <label htmlFor={f.id}>{label}</label>
      {f.kind === "select" ? (
        <select
          {...attrs}
          value={value(a, f.id)}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Choose an option</option>
          {Object.entries(f.options!).map(([id, text]) => (
            <option key={id} value={id}>
              {text}
            </option>
          ))}
        </select>
      ) : f.kind === "textarea" ? (
        <textarea
          {...attrs}
          rows={3}
          maxLength={2000}
          placeholder={f.hint}
          value={String(a[f.id] ?? "")}
          onChange={(e) => set(e.target.value)}
        />
      ) : (
        <input
          {...attrs}
          list={f.id === "country" ? "countries" : undefined}
          type={["email", "tel"].includes(f.kind) ? f.kind : "text"}
          inputMode={
            f.kind === "budget"
              ? "decimal"
              : f.kind === "url"
                ? "url"
                : undefined
          }
          maxLength={254}
          placeholder={f.hint}
          value={String(a[f.id] ?? "")}
          onChange={(e) => set(e.target.value)}
        />
      )}
      {f.id === "country" && (
        <datalist id="countries">
          {[
            "United Kingdom",
            "United States",
            "Canada",
            "Australia",
            "Ireland",
            "New Zealand",
            "France",
            "Germany",
            "Spain",
            "United Arab Emirates",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </datalist>
      )}
      {msg}
    </div>
  );
}
function PrivacyNote() {
  return (
    <p className="privacy-note">
      We’ll use your details to send your plan and follow up on your enquiry.{" "}
      <a
        href="https://liftbrandworks.com/privacy"
        target="_blank"
        rel="noopener noreferrer"
      >
        Privacy policy<span className="sr"> (opens in a new tab)</span>
      </a>
    </p>
  );
}
function Preview({ answers }: { answers: Answers }) {
  const a = clean(answers),
    p = getRecommendation(a);
  const timing = flow(a).find((page) => page.id === "timing")!.fields;
  const time = timing.find((f) => f.id === "time")!;
  const budgets = timing.filter(
    (f) => f.id.startsWith("initial") || f.id.startsWith("monthly"),
  );
  return (
    <div className="preview">
      <h2>{p.title}</h2>
      <p>
        <strong>Main objective</strong> · {p.objective}
      </p>
      <div className="preview-services">
        <strong>Your services</strong> · {p.names.slice(0, 3).join(" · ")}
        {p.names.length > 3 && (
          <details>
            <summary>
              <span>View {p.names.length - 3} more</span>
              <span>Show fewer</span>
            </summary>
            <div>{p.names.slice(3).join(" · ")}</div>
          </details>
        )}
      </div>
      {p.host && <p className="notice">{p.host}</p>}
      <h3 className="sequence-heading">Proposed sequence</h3>
      <ol className="sequence">
        {p.previewSteps.map(({ title, detail }, i) => (
          <li key={i}>
            <strong>{title}</strong>
            {detail && <div>{detail}</div>}
          </li>
        ))}
      </ol>
      <div className="preview-finances">
        {budgets.map((f) => {
          const initial = f.id.startsWith("initial");
          return (
            <div key={f.id}>
              <h3>{initial ? "Your project budget" : "Your monthly budget"}</h3>
              <strong>{display(f, a)}</strong>
              <div>{initial ? p.previewProject : p.previewMonthly}</div>
            </div>
          );
        })}
      </div>
      {p.previewConstraints.map((x) => (
        <p className="notice" key={x}>
          {x}
        </p>
      ))}
      <p>
        <strong>Preferred timing</strong> · {display(time, a)}
      </p>
    </div>
  );
}
function Results({
  result,
  id,
  busy,
  retry,
  error,
}: {
  result: Result;
  id: string;
  busy: boolean;
  retry: () => void;
  error: string;
}) {
  const { plan: p, preview } = result;
  return (
    <article className="result">
      <header>
        <h1 tabIndex={-1}>Your personalised growth plan</h1>
        {p.pkg && (
          <img src={"/" + p.pkg + ".png"} alt="" width="82" height="82" />
        )}
      </header>
      {preview && (
        <p className="notice">
          Preview only · No emails sent or conversion recorded.
        </p>
      )}
      <p>Hi {p.firstName}, here’s our recommendation.</p>
      <p>{p.summary}</p>
      <p className="reference">Plan reference · {id}</p>
      {result.emailSent && !result.visitorEmailSent && (
        <div role="status" className="notice">
          Rob has your enquiry.{" "}
          {busy ? (
            "Sending your copy…"
          ) : (
            <>
              <p>{error || "We couldn’t confirm delivery of your copy."}</p>
              <button type="button" className="primary-button" onClick={retry}>
                Retry my email
              </button>
            </>
          )}
        </div>
      )}
      {result.emailSent && result.visitorEmailSent && (
        <p role="status">Your plan has been sent to your email address.</p>
      )}
      <p>
        <strong>Main objective</strong> · {p.objective}
      </p>
      {p.objectives && <p>Other goals · {p.objectives}</p>}
      <p>{p.context}</p>
      <div className="columns">
        <div>
          <h2>{p.title}</h2>
          <p>{p.why}</p>
          {p.host && <p className="notice">{p.host}</p>}
          <h3>{p.prioritiesTitle}</h3>
          <ol>
            {p.priorities.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
          {p.constraints.map((x) => (
            <p key={x} className="notice">
              {x}
            </p>
          ))}

          {p.includes.length > 0 && (
            <>
              <h3>{p.includesTitle}</h3>
              <p>{p.includes.join(" · ")}</p>
            </>
          )}
          {p.scope.length > 0 && (
            <>
              <h3>To scope separately</h3>
              <p>{p.scope.join(" · ")}</p>
            </>
          )}
          {p.management.length > 0 && (
            <>
              <h3>{p.supportScope}</h3>
              <p>{p.management.join(" · ")}</p>
            </>
          )}
          <details>
            <summary>Selected services</summary>
            <p>{p.names.join(" · ")}</p>
          </details>
          {p.notes.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </div>
        <div className="costs">
          <h2>Indicative investment</h2>
          {Object.entries(p.costs).map(([key, v]) => (
            <div key={key}>
              <h3>{key}</h3>
              {v}
            </div>
          ))}
          <p>{p.disclaimer}</p>
        </div>
      </div>
      <h2>Implementation sequence</h2>
      <ol>
        {p.tips.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <h2>What happens next</h2>
      <p>{p.next}</p>
      <a className="primary-button" href={conversation(id)}>
        Arrange a conversation with Rob <Arrow />
      </a>
      {preview && (
        <>
          <details>
            <summary>Preview customer email</summary>
            <iframe
              sandbox=""
              title="Customer email"
              srcDoc={preview.customer}
            />
          </details>
          <details>
            <summary>Preview Rob’s enquiry</summary>
            <pre>{preview.admin}</pre>
          </details>
        </>
      )}
    </article>
  );
}
async function reportConversion(id: string, ticket: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch("/api/submit/conversion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ticket }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        if ((await response.json()).report === true) conversion(id);
        return;
      }
      if (response.status < 500) return;
    } catch {
      /* Never hold up a plan or retry mail for an analytics failure. */
    }
    if (attempt < 2)
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
}
function conversion(id: string) {
  try {
    const key = "planner-converted-" + id;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    /* In-memory guard still applies if storage is unavailable. */
  }

  const event = {
    event: "generate_lead",
    event_id: id,
    lead_source: "growth_planner",
  };
  if (parent !== window)
    parent.postMessage({ type: "project-planner:submitted", id }, "*");
  else {
    const w = window as Window & { dataLayer?: unknown[] };
    (w.dataLayer ??= []).push(event);
  }
}
export function ProjectPlanner({
  config,
  embedded = false,
}: {
  config: typeof plannerConfig;
  embedded?: boolean;
}) {
  const [a, setAnswers] = useState<Answers>({}),
    [step, setStep] = useState("landing"),
    [error, setError] = useState(""),
    [invalid, setInvalid] = useState(false),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<Answers>(),
    [result, setResult] = useState<Result>();
  const manuallySet = useRef(false);
  const accepted = useRef(false),
    proof = useRef<string | undefined>(undefined),
    pending = useRef(false),
    submission = useRef<Submission | null>(null),
    tracking = useRef<Record<string, string>>({}),
    moved = useRef(false);
  const pages = flow(a),
    index = pages.findIndex((p) => p.id === step),
    page = pages[index],
    review = step === "review",
    section = page?.section ?? 6;
  useEffect(() => {
    const params = new URLSearchParams(location.search),
      defaults = preset(params);
    manuallySet.current = !!defaults.categories;
    setAnswers(defaults);
    if (params.get("start") === "1" || (!embedded && defaults.categories))
      setStep("stage");
    tracking.current = {
      source: embedded ? "Squarespace embed" : "Standalone planner",
    };
    for (const k of campaignKeys)
      if (params.get(k)) tracking.current[k] = params.get(k)!;
    if (document.referrer && !tracking.current.referrer)
      tracking.current.referrer = document.referrer.split(/[?#]/)[0];
  }, [embedded]);
  useEffect(() => {
    if (!moved.current) return;
    document.querySelector("h1")?.focus({ preventScroll: true });
    if (parent !== window)
      parent.postMessage({ type: "project-planner:step" }, "*");
    else window.scrollTo(0, 0);
  }, [step, !!result]);
  const progress = review
    ? 100
    : ((
        {
          stage: 8,
          goals: 20,
          categories: 32,
          branding: 39,
          marketing: 46,
          ai: 53,
          approach: 62,
          timing: 74,
          preview: 84,
          details: 93,
        } as Record<string, number>
      )[step] ?? 0);
  function go(to: string) {
    moved.current = true;
    setInvalid(false);
    setError("");
    setStep(to);
  }
  function change(k: string, v: string | string[]) {
    submission.current = null;
    if (k === "categories" && !editing) manuallySet.current = true;
    const next = { ...a, [k]: v };
    if (k === "goals" && Array.isArray(v) && !v.includes(value(a, "primary")))
      delete next.primary;
    if (k === "country" && currency(a) !== currency(next)) {
      delete next.spend;
    }
    setAnswers(next);
  }
  function advance() {
    if (!page.fields.every((f) => valid(f, a))) {
      setInvalid(true);
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            '[aria-invalid="true"],fieldset:has(.error) input',
          )
          ?.focus(),
      );
      return;
    }
    if (editing) {
      // Keep the chosen services on goal edits. Only newly required answers
      // should interrupt the direct return to review.
      const missing = pages.find((p) => p.fields.some((f) => !valid(f, a)));
      if (missing) return go(missing.id);
      setAnswers(clean(a));
      manuallySet.current = true;
      setEditing(undefined);
      return go("review");
    }
    if (step === "goals" && !manuallySet.current)
      setAnswers({ ...a, categories: suggest(a) });
    go(pages[index + 1]?.id ?? "review");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current || result) return;
    if (!review) return advance();
    const missing = pages.find((p) => p.fields.some((f) => !valid(f, a)));
    if (missing) return go(missing.id);
    await send();
  }
  async function send() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const data = (submission.current ??= {
        id: crypto.randomUUID(),
        answers: clean(a),
        tracking: tracking.current,
      });
      const response = await fetch("/api/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
        },
        body: JSON.stringify({ ...data, proof: proof.current }),
        signal: AbortSignal.timeout(60000),
      });
      if (response.status === 429) {
        setError(
          "Too many attempts. Please wait " +
            (response.headers.get("Retry-After") || "60") +
            " seconds before trying again.",
        );
        return;
      }
      const update = (body: Result) => {
        if (!body.plan || (!body.sandbox && !body.emailSent)) throw Error();
        if (!body.sandbox && body.emailSent && !accepted.current) {
          accepted.current = true;
          if (body.ticket && body.id)
            void reportConversion(body.id, body.ticket);
        }
        if (body.proof) proof.current = body.proof;
        setResult(body);
      };
      if (
        response.headers
          .get("Content-Type")
          ?.includes("application/x-ndjson") &&
        response.body
      ) {
        const reader = response.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let buffer = "";
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += chunk.value;
          const lines = buffer.split("\n");
          buffer = lines.pop()!;
          for (const line of lines) if (line) update(JSON.parse(line));
        }
        if (!accepted.current) throw Error();
      } else update(await response.json());
    } catch {
      setError(
        accepted.current
          ? "Your email hasn’t been confirmed. You can retry without resubmitting your enquiry."
          : "We couldn’t confirm delivery. Your answers are still here. Please retry.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <main className={"planner-shell" + (embedded ? " planner-embedded" : "")}>
      {result ? (
        <Results
          result={result}
          id={result.id || submission.current!.id}
          busy={busy}
          retry={send}
          error={error}
        />
      ) : step === "landing" ? (
        <section className="intro">
          <div>
            <h1 tabIndex={-1}>
              Build your
              <br />
              free{" "}
              <em>
                growth
                <br />
                plan
              </em>
            </h1>
            <p>{config.landing.subheading}</p>
            <button className="primary-button" onClick={() => go("stage")}>
              {config.landing.buttonLabel} <Arrow />
            </button>
          </div>
          <div className="areas">
            {order.map((k, i) => (
              <section key={k}>
                <img width="112" height="112" src={"/" + k + ".png"} alt="" />
                <div>
                  <small>0{i + 1}</small>
                  <h2>{config.categories[k]}</h2>
                  <p>
                    {
                      [
                        "Shape your identity and build a website that wins trust.",
                        "Reach the right people and turn interest into enquiries.",
                        "Explore LIFT CORP automation and LIFT Host for hospitality.",
                      ][i]
                    }
                  </p>
                </div>
              </section>
            ))}
          </div>
        </section>
      ) : (
        <div className="consultation">
          <aside>
            <div className="progress">
              <div>
                <span>{"Step " + pad(section) + " / 06"}</span>
                <span>{progress}%</span>
              </div>
              <progress aria-label="Your progress" value={progress} max={100} />
              <h2>{sections[section]}</h2>
            </div>
            {order.some((k) => k === step) ? (
              <img className="art" src={"/" + step + ".png"} alt="" />
            ) : (
              <p>
                Work directly with Rob Allen, founder of LIFT Brandworks and an
                award-winning entrepreneur with over 25 years of business
                experience.
              </p>
            )}
          </aside>
          <form noValidate onSubmit={submit} className="sheet">
            <div key={step} className="questions">
              <h1 tabIndex={-1}>
                {review ? "Review your answers" : page.title}
              </h1>
              {page?.note && <p className="note">{page.note}</p>}
              {review ? (
                <>
                  <details className="review-plan">
                    <summary>View your recommendation</summary>
                    <Preview answers={a} />
                  </details>
                  {pages
                    .filter((p) => p.fields.length)
                    .map((p) => (
                      <details key={p.id} className="summary">
                        <summary>{p.title}</summary>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditing(a);
                            go(p.id);
                          }}
                          aria-label={"Edit " + p.title}
                        >
                          Edit
                        </button>
                        {p.fields.map((f) => (
                          <div key={f.id}>
                            <strong>{f.label}</strong>
                            <div>{display(f, a)}</div>
                          </div>
                        ))}
                      </details>
                    ))}
                </>
              ) : step === "preview" ? (
                <Preview answers={a} />
              ) : (
                <div className={"fields " + step}>
                  {page.fields.map((f) => (
                    <Question
                      key={f.id}
                      f={f}
                      a={a}
                      showError={invalid}
                      set={(v) => change(f.id, v)}
                    />
                  ))}
                </div>
              )}
              {(step === "details" || review) && <PrivacyNote />}
            </div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <footer>
              <button
                type="button"
                className="back"
                disabled={busy}
                onClick={() => {
                  if (editing) {
                    setAnswers(editing);
                    setEditing(undefined);
                    return go("review");
                  }
                  go(review ? "details" : (pages[index - 1]?.id ?? "landing"));
                }}
              >
                {editing ? "Cancel" : "← Back"}
              </button>
              <button type="submit" className="primary-button" disabled={busy}>
                {busy
                  ? "Building…"
                  : error
                    ? "Retry delivery"
                    : review
                      ? "Build my free growth plan"
                      : editing
                        ? "Save changes"
                        : step === "details"
                          ? "Review answers"
                          : step === "preview"
                            ? "Continue to details"
                            : "Next"}{" "}
                {!busy && <Arrow />}
              </button>
            </footer>
            <span aria-hidden="true" className="frame-end" />
          </form>
        </div>
      )}
    </main>
  );
}
