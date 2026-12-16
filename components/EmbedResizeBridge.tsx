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
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();
    window.addEventListener("load", resize);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("load", resize);
    };
  }, []);
  return null;
}
