import type { ReactNode } from "react";
import Container from "./Container";
import Eyebrow from "./Eyebrow";
import Section from "./Section";

interface PageHeaderProps {
  /** Small label above the title. */
  eyebrow?: string;
  /** The page's single h1. */
  title: string;
  /** Optional introduction below the title. */
  children?: ReactNode;
}

/** Opening block for an inner page: eyebrow, h1 and an optional introduction. */
export default function PageHeader({
  eyebrow = "Layout draft",
  title,
  children,
}: PageHeaderProps) {
  return (
    <Section className="pb-8! md:pb-12!">
      <Container>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="type-display mt-6 max-w-4xl text-brand-wine">{title}</h1>
        {children ? <div className="mt-10 max-w-xl">{children}</div> : null}
      </Container>
    </Section>
  );
}