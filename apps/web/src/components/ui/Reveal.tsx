import type { ReactNode } from "react";
import { LazyMotion, domAnimation, m } from "motion/react";
import { useRevealMode } from "../../lib/useRevealMode";

interface RevealProps {
  children: ReactNode;
  /** Seconds to wait before the reveal starts. */
  delay?: number;
  /** Distance in pixels the content rises from. */
  y?: number;
  className?: string;
}

// Matches --ease-editorial in index.css.
const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Fades and lifts its content into place once, when it scrolls into view.
 *
 * Renders a plain static element (nothing hidden, nothing animated) on the
 * server, while hydrating prerendered HTML, for elements already in view
 * after hydration, when the visitor prefers reduced motion, and when
 * IntersectionObserver is unavailable. See useRevealMode.
 */
export default function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
}: RevealProps) {
  const { ref, animate } = useRevealMode<HTMLDivElement>();

  if (!animate) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }

  return (
    <LazyMotion features={domAnimation}>
      <m.div
        data-reveal="animate"
        className={className}
        initial={{ opacity: 0, y }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "0px 0px -10% 0px" }}
        transition={{ duration: 0.7, delay, ease }}
      >
        {children}
      </m.div>
    </LazyMotion>
  );
}