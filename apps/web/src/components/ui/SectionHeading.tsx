import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import Eyebrow from "./Eyebrow";
import Reveal from "./Reveal";

interface SectionHeadingProps {
  /** Id for the heading, referenced by the section's aria-labelledby. */
  id: string;
  /** Short label above the heading, for example a section number. */
  eyebrow: string;
  title: ReactNode;
  tone?: "light" | "dark";
  className?: string;
}

/** The eyebrow plus h2 pairing used at the top of homepage sections. */
export default function SectionHeading({
  id,
  eyebrow,
  title,
  tone = "light",
  className,
}: SectionHeadingProps) {
  return (
    <Reveal className={cn("max-w-2xl", className)}>
      <Eyebrow tone={tone}>{eyebrow}</Eyebrow>
      <h2
        id={id}
        className={cn(
          "type-headline mt-4",
          tone === "dark" ? "text-cream" : "text-brand-wine",
        )}
      >
        {title}
      </h2>
    </Reveal>
  );
}