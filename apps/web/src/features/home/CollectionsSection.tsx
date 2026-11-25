import { ButtonLink } from "../../components/ui/Button";
import Container from "../../components/ui/Container";
import ImageFrame from "../../components/ui/ImageFrame";
import Section from "../../components/ui/Section";
import SectionHeading from "../../components/ui/SectionHeading";

// Staggered positions give the grid an editorial rhythm on wider screens.
const slots = [
  { aspect: "portrait", span: "md:col-span-5", offset: "" },
  { aspect: "landscape", span: "md:col-span-7", offset: "md:mt-28" },
  { aspect: "landscape", span: "md:col-span-7", offset: "" },
  { aspect: "portrait", span: "md:col-span-5", offset: "md:mt-16" },
] as const;

/** DEVELOPMENT PLACEHOLDER. Real collections arrive with the gallery engine. */
export default function CollectionsSection() {
  return (
    <Section aria-labelledby="collections-heading">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading
            id="collections-heading"
            eyebrow="02"
            title="Featured collections"
          />
          <ButtonLink to="/portfolio" variant="text">
            All collections
          </ButtonLink>
        </div>

        <div className="mt-14 grid gap-x-8 gap-y-14 md:grid-cols-12">
          {slots.map((slot, index) => (
            <ImageFrame
              key={index}
              className={`${slot.span} ${slot.offset}`}
              alt={`Featured collection placeholder ${index + 1}`}
              aspect={slot.aspect}
              caption="Collection title, to be published."
              reveal
              revealDelay={(index % 2) * 0.1}
            />
          ))}
        </div>
      </Container>
    </Section>
  );
}