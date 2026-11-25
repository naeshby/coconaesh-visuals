import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/cn";

interface CopyPlaceholderProps extends ComponentPropsWithoutRef<"div"> {
  /** Defaults to "Copy to be supplied". Use another label for empty states. */
  label?: string;
  tone?: "light" | "dark";
}

/**
 * DEVELOPMENT PLACEHOLDER marker. Shows where the owner's real copy (or a
 * real feature's output) will go. Remove each use as the real content arrives.
 */
export default function CopyPlaceholder({
  label = "Copy to be supplied",
  tone = "light",
  className,
  children,
  ...rest
}: CopyPlaceholderProps) {
  return (
    <div
      className={cn(
        "border border-dashed p-5 text-sm leading-relaxed",
        tone === "dark"
          ? "border-cream/40 text-cream/80"
          : "border-charcoal/30 text-muted",
        className,
      )}
      {...rest}
    >
      <p className="type-eyebrow mb-2">{label}</p>
      <p>{children}</p>
    </div>
  );
}