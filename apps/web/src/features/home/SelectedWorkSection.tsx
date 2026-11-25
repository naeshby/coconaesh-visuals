import { ButtonLink } from "../../components/ui/Button";
import Container from "../../components/ui/Container";
import ImageFrame from "../../components/ui/ImageFrame";
import Section from "../../components/ui/Section";
import SectionHeading from "../../components/ui/SectionHeading";

// Mixed aspect ratios preview the masonry rhythm of the real portfolio.
const aspects = [
  "portrait",
  "landscape",
  "square",
  "landscape",
  "portrait",
  "square",
] as const;

/** DEVELOPMENT PLACEHOLDER. Real photographs arrive with the gallery engine. */
export default function SelectedWorkSection() {
  return (
    <Section aria-labelledby="selected-work-heading">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading
            id="selected-work-heading"
            eyebrow="04"
            title="Selected work"
          />
          <ButtonLink to="/portfolio" variant="text">
            Full portfolio
          </ButtonLink>
        </div>

        <div className="mt-14 columns-2 gap-4 md:columns-3 md:gap-6">
          {aspects.map((aspect, index) => (
            <ImageFrame
              key={index}
              className="mb-4 break-inside-avoid md:mb-6"
              alt={`Selected work placeholder ${index + 1}`}
              aspect={aspect}
              reveal
              revealDelay={(index % 3) * 0.08}
            />
          ))}
        </div>
      </Container>
    </Section>
  );
}