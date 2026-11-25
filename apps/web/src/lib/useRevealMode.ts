import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { isHydrating } from "./hydration";

type RevealMode = "static" | "animate";

function supportsObserver(): boolean {
  return typeof IntersectionObserver !== "undefined";
}

/**
 * Decides whether an element should play a reveal animation.
 *
 * - On the server, and while hydrating prerendered HTML, the first render is
 *   static so the markup matches what the server produced.
 * - After mounting, a hydrated element that is already in view stays static
 *   (no flash). One below the fold upgrades to the animated version.
 * - With no prerendered HTML (development, client-side navigation) the
 *   element starts in the animated state, as before.
 * - Reduced motion, or no IntersectionObserver, always means static.
 *
 * Pass enabled = false for elements that never animate.
 */
export function useRevealMode<T extends HTMLElement>(enabled = true) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<T>(null);

  const [mode, setMode] = useState<RevealMode>(() => {
    if (!enabled || typeof window === "undefined" || isHydrating()) {
      return "static";
    }
    return supportsObserver() ? "animate" : "static";
  });

  useEffect(() => {
    if (!enabled || mode !== "static" || reduceMotion || !supportsObserver()) {
      return;
    }
    const element = ref.current;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const inView = rect.top < window.innerHeight && rect.bottom > 0;
    if (!inView) setMode("animate");
  }, [enabled, mode, reduceMotion]);

  return { ref, animate: enabled && mode === "animate" && !reduceMotion };
}