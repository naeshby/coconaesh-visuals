import { LazyMotion, domAnimation, m } from "motion/react";
import { cn } from "../../lib/cn";
import { useRevealMode } from "../../lib/useRevealMode";

type Aspect = "portrait" | "landscape" | "square" | "wide";

// The aspect ratio reserves space before the image loads, so nothing shifts.
const aspectClasses: Record<Aspect, string> = {
  portrait: "aspect-[4/5]",
  landscape: "aspect-[3/2]",
  square: "aspect-square",
  wide: "aspect-[16/9]",
};

// Matches --ease-editorial in index.css.
const ease = [0.22, 1, 0.36, 1] as const;

interface ImageFrameProps {
  /** Image URL. When omitted, a labelled empty frame is shown. */
  src?: string;
  /** Required description of the photograph for screen readers. */
  alt: string;
  aspect?: Aspect;
  caption?: string;
  /** Above-the-fold images should load eagerly. */
  priority?: boolean;
  /** Reveal the frame with a curtain wipe when it scrolls into view. */
  reveal?: boolean;
  /** Seconds to wait before the reveal starts. */
  revealDelay?: number;
  className?: string;
}

/** Presents one photograph at a fixed aspect ratio. */
export default function ImageFrame({
  src,
  alt,
  aspect = "landscape",
  caption,
  priority = false,
  reveal = false,
  revealDelay = 0,
  className,
}: ImageFrameProps) {
  const { ref, animate } = useRevealMode<HTMLDivElement>(reveal);

  const frameClass = cn("overflow-hidden bg-cream-deep", aspectClasses[aspect]);

  const content = src ? (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className="h-full w-full object-cover"
    />
  ) : (
    <div className="type-eyebrow flex h-full w-full items-center justify-center text-muted">
      Photograph placeholder
    </div>
  );

  return (
    <figure className={className}>
      {animate ? (
        <LazyMotion features={domAnimation}>
          <m.div
            data-reveal="animate"
            className={frameClass}
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            whileInView={{ clipPath: "inset(0 0 0% 0)" }}
            viewport={{ once: true, margin: "0px 0px -10% 0px" }}
            transition={{ duration: 0.9, delay: revealDelay, ease }}
          >
            {content}
          </m.div>
        </LazyMotion>
      ) : (
        <div ref={ref} className={frameClass}>
          {content}
        </div>
      )}
      {caption ? (
        <figcaption className="mt-3 text-sm text-muted">{caption}</figcaption>
      ) : null}
    </figure>
  );
}