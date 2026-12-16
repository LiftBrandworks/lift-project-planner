"use client";
import { useEffect } from "react";
export function EmbedResizeBridge() {
  useEffect(() => {
    if (window.parent === window) return;
    const root = document.querySelector("main") || document.body;
    document.documentElement.classList.add("framed");
    let raf = 0;
    const resize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        window.parent.postMessage(
          {
            type: "project-planner:resize",
            height: Math.ceil(root.getBoundingClientRect().height),
          },
          "*",
        ),
      );
    };
    // A full-height iframe has no internal scroll. Follow the visible portion
    // of its questions so the mobile action bar also tracks parent scrolling.
    const mobile = window.matchMedia("(max-width:740px)");
    const visible = new Map<Element, number>();
    const edges = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting)
            visible.set(entry.target, entry.intersectionRect.bottom);
          else visible.delete(entry.target);
        }
        const bottom = Math.max(0, ...visible.values());
        const offset =
          bottom > 200
            ? Math.max(0, root.getBoundingClientRect().height - bottom)
            : 0;
        root.style.setProperty("--frame-offset", offset + "px");
      },
      { threshold: Array.from({ length: 41 }, (_, i) => i / 40) },
    );
    const measure = () => {
      edges.disconnect();
      visible.clear();
      root.style.removeProperty("--frame-offset");
      if (!mobile.matches || !root.querySelector("footer")) return;
      root
        .querySelectorAll(
          ".frame-end,.questions h1,.questions .field,.card,.summary,.review-plan,.preview p,.preview-services,.preview-finances>div,.sequence li,.privacy-note,.questions .note,.sheet>.error",
        )
        .forEach((el) => edges.observe(el));
      // Observe the sheet as well to reset the offset at the end of the frame.
      const sheet = root.querySelector(".sheet");
      if (sheet) edges.observe(sheet);
    };
    const observer = new ResizeObserver(() => {
      resize();
      measure();
    });
    observer.observe(root);
    resize();
    window.addEventListener("load", resize);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      edges.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("load", resize);
      window.removeEventListener("resize", measure);
    };
  }, []);
  return null;
}
