import Container from "../../components/ui/Container";
import CopyPlaceholder from "../../components/ui/CopyPlaceholder";
import Section from "../../components/ui/Section";
import SectionHeading from "../../components/ui/SectionHeading";
import { instagram } from "../../config/site";

/**
 * DEVELOPMENT PLACEHOLDER. The latest nine posts come from the official
 * Instagram API in a later phase. The tiles are decorative only.
 */
export default function InstagramSection() {
  return (
    <Section aria-labelledby="instagram-heading">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading
            id="instagram-heading"
            eyebrow="06"
            title="Instagram"
          />
          <a
            href={instagram.url}
            target="_blank"
            rel="noopener noreferrer"
            className="border-b border-current pb-1 text-sm font-medium tracking-wide text-brand-wine uppercase transition-colors duration-200 hover:text-brand-plum"
          >
            {instagram.handle}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>

        <div
          aria-hidden="true"
          className="mt-12 grid grid-cols-3 gap-2 sm:gap-4"
        >
          {Array.from({ length: 9 }, (_, index) => (
            <div key={index} className="aspect-square bg-cream-deep" />
          ))}
        </div>

        <CopyPlaceholder label="Placeholder" className="mt-8 max-w-xl">
          The latest nine posts will appear here once the official Instagram
          integration is connected.
        </CopyPlaceholder>
      </Container>
    </Section>
  );
}