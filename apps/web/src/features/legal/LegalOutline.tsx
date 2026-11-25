import Container from "../../components/ui/Container";
import CopyPlaceholder from "../../components/ui/CopyPlaceholder";
import Section from "../../components/ui/Section";

interface LegalOutlineProps {
  /** Planned section headings, in order. */
  sections: readonly string[];
}

/**
 * DEVELOPMENT PLACEHOLDER for a legal page. Shows planned section headings
 * only. It contains no legal text and must not be published as it stands.
 */
export default function LegalOutline({ sections }: LegalOutlineProps) {
  return (
    <Section aria-label="Planned sections" className="pt-8! md:pt-12!">
      <Container>
        <div className="max-w-2xl">
          <CopyPlaceholder label="Outline only">
            This is an outline of planned sections. The legal text must be
            written or reviewed by a qualified professional before this page is
            published.
          </CopyPlaceholder>

          <ol
            role="list"
            className="mt-12 divide-y divide-charcoal/15 border-y border-charcoal/15"
          >
            {sections.map((heading, index) => (
              <li key={heading} className="py-8">
                <h2 className="font-display text-2xl tracking-tight text-brand-wine">
                  <span
                    aria-hidden="true"
                    className="type-eyebrow mr-4 text-brand-plum"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {heading}
                </h2>
                <CopyPlaceholder className="mt-4">
                  Text to be supplied.
                </CopyPlaceholder>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </Section>
  );
}
