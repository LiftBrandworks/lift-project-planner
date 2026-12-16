"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  campaignKeys,
  order,
  packages,
  plannerConfig,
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
import { conversation, type Plan } from "@/lib/recommendation";
import type { Answers, Field, Submission } from "@/types/planner";

type Result = {
  plan: Plan;
  sandbox?: boolean;
  preview?: { admin: string; customer: string };
};
const pad = (n: number) => String(n).padStart(2, "0");
function Wordmark() {
  return (
    <div className="brand">
      <img alt="" width="44" height="43" src="/balloon.png" />
      <span>
        LIFT <b>Brandworks</b>
      </span>
    </div>
  );
}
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
        <legend className="sr">{f.label}</legend>
        {multi && <div className="helper">Select all that apply</div>}
        <div className={"choices " + f.id}>
          {Object.entries(f.options!).map(([id, text], i) => {
            const checked = multi ? list(a, f.id).includes(id) : a[f.id] === id;
            const pkg =
              f.id === "package" && Object.hasOwn(packages, id)
                ? packages[id as Package]
                : null;
            const rate =
              pkg && plannerConfig.pricing[currency(a)].rates[id as Package];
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
function Results({ result, id }: { result: Result; id: string }) {
  const { plan: p, preview } = result;
  return (
    <article className="result">
      <header>
        <Wordmark />
        {p.pkg && (
          <img src={"/" + p.pkg + ".png"} alt="" width="82" height="82" />
        )}
      </header>
      {preview && (
        <p className="notice">
          Review preview · No emails sent or conversion recorded.
        </p>
      )}
      <h1 tabIndex={-1}>Your personalised growth plan</h1>
      <p>
        {p.firstName}, here’s where we’d start with{" "}
        <strong>{p.business}</strong>.
      </p>
      <p>{p.objectives}</p>
      <div className="columns">
        <div>
          <h2>{p.title}</h2>
          <p>{p.why}</p>
          {p.phase && <p className="notice">{p.phase}</p>}
          {p.includes.length > 0 && (
            <>
              <h3>Package includes</h3>
              <p>{p.includes.join(" · ")}</p>
            </>
          )}
          <h3>Your priorities</h3>
          <p>{p.names.join(" · ")}</p>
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
      <h2>Three practical next steps</h2>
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
function conversion(id: string) {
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
    [step, setStep] = useState(embedded ? "stage" : "landing"),
    [error, setError] = useState(""),
    [invalid, setInvalid] = useState(false),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(false),
    [result, setResult] = useState<Result>(),
    [partial, setPartial] = useState(false);
  const manuallySet = useRef(false);
  const proof = useRef<string | undefined>(undefined),
    pending = useRef(false),
    submission = useRef<Submission | null>(null),
    tracking = useRef<Record<string, string>>({}),
    moved = useRef(false);
  const pages = flow(a),
    index = pages.findIndex((p) => p.id === step),
    page = pages[index],
    review = step === "review",
    section = page?.section ?? 10;
  useEffect(() => {
    const params = new URLSearchParams(location.search),
      defaults = preset(params);
    manuallySet.current = !!defaults.categories;
    setAnswers(defaults);
    if (params.get("start") === "1" || defaults.categories) setStep("stage");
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
  }, [step, result]);
  // Fixed section weights keep the indicator moving forward as follow-ups appear.
  const progress = review
    ? 100
    : ((
        {
          stage: 5,
          business: 10,
          goals: 16,
          categories: 23,
          branding: 30,
          assets: 36,
          site: 41,
          marketing: 46,
          market: 52,
          ai: 58,
          tools: 64,
          approach: 70,
          package: 75,
          initial: 80,
          monthly: 84,
          timing: 89,
          details: 95,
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
    if (k === "categories") manuallySet.current = true;
    const next = { ...a, [k]: v };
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
    if (step === "goals" && !manuallySet.current)
      setAnswers({ ...a, categories: suggest(a) });
    if (editing) {
      const missing = pages.find((p) => p.fields.some((f) => !valid(f, a)));
      const routeChange = [
        "categories",
        "branding",
        "marketing",
        "ai",
        "approach",
        "goals",
      ].includes(step);
      if (!routeChange && !missing) {
        setEditing(false);
        go("review");
        return;
      }
      setEditing(false);
      if (!routeChange && missing) {
        go(missing.id);
        return;
      }
    }
    go(pages[index + 1]?.id ?? "review");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current || result) return;
    if (!review) return advance();
    const missing = pages.find((p) => p.fields.some((f) => !valid(f, a)));
    if (missing) return go(missing.id);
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, proof: proof.current }),
        signal: AbortSignal.timeout(45000),
      });
      const body = await response.json();
      if (body.emailSent && !body.visitorEmailSent) {
        proof.current = body.proof;
        setPartial(true);
        setError(
          "Rob’s enquiry was accepted, but your plan email wasn’t confirmed. Retry to send your copy.",
        );
        return;
      }
      if (
        !response.ok ||
        !body.plan ||
        !(body.sandbox || (body.emailSent && body.visitorEmailSent))
      )
        throw Error();
      setResult(body);
      if (!body.sandbox) {
        try {
          conversion(data.id);
        } catch {
          /* Analytics cannot undo delivery. */
        }
      }
    } catch {
      setError(
        "We couldn’t confirm delivery. Your answers are still here. Please retry.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <main className={"planner-shell" + (embedded ? " planner-embedded" : "")}>
      {result ? (
        <Results result={result} id={submission.current!.id} />
      ) : step === "landing" ? (
        <section className="intro">
          <div>
            <Wordmark />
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
                        "Free up your team’s time with LIFT CORP.",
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
            <Wordmark />
            <div className="progress">
              <div>
                <span>
                  {review ? "Final review" : "Step " + pad(section) + " / 09"}
                </span>
                <span>{progress}%</span>
              </div>
              <progress aria-label="Your progress" value={progress} max={100} />
              <h2>{sections[section]}</h2>
            </div>
            {section >= 4 && section <= 6 ? (
              <img
                className="art"
                src={"/" + order[section - 4] + ".png"}
                alt=""
              />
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
                pages.map((p) => (
                  <section key={p.id} className="summary">
                    <button
                      type="button"
                      disabled={busy || partial}
                      onClick={() => {
                        setEditing(true);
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
                  </section>
                ))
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
                disabled={busy || partial}
                onClick={() => {
                  setEditing(false);
                  go(review ? "details" : (pages[index - 1]?.id ?? "landing"));
                }}
              >
                ← Back
              </button>
              <button type="submit" className="primary-button" disabled={busy}>
                {busy
                  ? "Building…"
                  : error
                    ? "Retry delivery"
                    : review
                      ? "Build my free growth plan"
                      : step === "details"
                        ? "Review answers"
                        : "Next"}{" "}
                {!busy && <Arrow />}
              </button>
            </footer>
          </form>
        </div>
      )}
    </main>
  );
}
