// Loaded by the Squarespace header before its Google tag. Squarespace owns
// consent updates and the embed owns generate_lead. Only bridge the Ads action.
(function () {
  "use strict";
  if (
    !/^https:\/\/(www\.)?liftbrandworks\.com$/.test(window.location.origin) ||
    !/^\/(?:home\/?|contact\/?)?$/.test(window.location.pathname) ||
    window.liftPlannerTrackingInstalled
  )
    return;
  window.liftPlannerTrackingInstalled = true;

  const destination = "AW-17765606250/GJQ8CL3Tqb8dEOrGppdC";
  const pending = new Map();
  const sent = new Set();
  const lifetime = 30 * 60 * 1000;
  let configured = false;
  let timer;

  function permitted() {
    try {
      const choice = window.getSquarespaceCookies();
      return (
        choice?.marketing === "accepted" && choice.performance === "accepted"
      );
    } catch {
      return false;
    }
  }

  function flush() {
    window.clearTimeout(timer);
    const now = Date.now();
    for (const [id, expires] of pending) {
      if (now >= expires) pending.delete(id);
    }

    // Never persist a pending event. Allow a later opt-in on this page only.
    if (pending.size) timer = window.setTimeout(flush, 1000);
    if (typeof window.gtag !== "function" || !permitted()) return;
    if (!configured) {
      try {
        window.gtag("config", destination.split("/")[0], {
          send_page_view: false,
          allow_enhanced_conversions: false,
        });
        configured = true;
      } catch {
        return;
      }
    }
    for (const id of pending.keys()) {
      const key = "lift-planner-conversion:" + id;
      try {
        if (window.sessionStorage.getItem(key)) {
          pending.delete(id);
          continue;
        }
      } catch {
        // Blocked storage still allows the in-memory duplicate check.
      }
      if (sent.has(id)) continue;
      sent.add(id);
      try {
        window.gtag("event", "conversion", {
          send_to: destination,
          transaction_id: id,
        });
      } catch {
        sent.delete(id);
        continue;
      }
      pending.delete(id);
      try {
        window.sessionStorage.setItem(key, "sent");
      } catch {
        // The same receipt ID is also the Google Ads transaction ID.
      }
    }
  }

  window.addEventListener("message", (event) => {
    if (
      !event.isTrusted ||
      event.origin !== "https://lift-project-planner.vercel.app"
    )
      return;
    const frame = document.getElementById("lift-project-planner");
    if (!frame?.contentWindow || event.source !== frame.contentWindow) return;
    // ProjectPlanner posts this only after the server grants its single claim.
    const { type, id } = event.data || {};
    if (
      type !== "project-planner:submitted" ||
      typeof id !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
        id,
      ) ||
      sent.has(id) ||
      pending.has(id)
    )
      return;
    pending.set(id, Date.now() + lifetime);
    flush();
  });

  // Retain consented landing attribution without sending a page-view event.
  window.addEventListener("pageshow", flush);
  window.addEventListener("focus", flush);
  document.addEventListener("click", () => {
    if (!configured || pending.size) window.setTimeout(flush, 0);
  });
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", flush, { once: true });
  else flush();
})();
