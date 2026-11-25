import BookingCallout from "../components/ui/BookingCallout";
import Container from "../components/ui/Container";
import CopyPlaceholder from "../components/ui/CopyPlaceholder";
import ImageFrame from "../components/ui/ImageFrame";
import PageHeader from "../components/ui/PageHeader";
import Section from "../components/ui/Section";
import SectionHeading from "../components/ui/SectionHeading";
import { usePageTitle } from "../lib/usePageTitle";

const approach = [
  {
    title: "Photography philosophy",
    note: "Photography philosophy, to be written by the owner.",
  },
  {
    title: "Creative approach",
    note: "Creative approach, to be written by the owner.",
  },
  {
    title: "Professional experience",
    note: "Professional experience, to be written by the owner.",
  },
] as const;

const selected = ["portrait", "landscape", "portrait"] as const;

/** DEVELOPMENT PLACEHOLDER content. Real copy is editable from the admin dashboard later. */
export default function AboutPage() {
  usePageTitle("About");

  return (
    <>
      <PageHeader title="About">
        <CopyPlaceholder>
          Photographer introduction: a short, personal opening in the
          owner&rsquo;s own words.
        </CopyPlaceholder>
      </PageHeader>

      <Section aria-labelledby="about-story-heading" className="pt-8! md:pt-12!">
        <Container className="grid gap-12 lg:grid-cols-12 lg:items-start">
          <ImageFrame
            className="lg:col-span-5"
            alt="Portrait of the photographer, placeholder"
            aspect="portrait"
            caption="Portrait of the photographer, to be supplied by the owner."
            reveal
          />
          <div className="lg:col-span-7">
            <SectionHeading
              id="about-story-heading"
              eyebrow="01"
              title="Personal story"
            />
            <CopyPlaceholder className="mt-8">
              Personal story, to be written by the owner.
            </CopyPlaceholder>
          </div>
        </Container>
      </Section>

      <Section aria-labelledby="about-approach-heading">
        <Container>
          <SectionHeading
            id="about-approach-heading"
            eyebrow="02"
            title="Philosophy and approach"
          />
          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {approach.map((item) => (
              <div key={item.title}>
                <h3 className="font-display text-2xl tracking-tight text-brand-wine">
                  {item.title}
                </h3>
                <CopyPlaceholder className="mt-4">{item.note}</CopyPlaceholder>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      <Section aria-labelledby="about-selected-heading">
        <Container>
          <SectionHeading
            id="about-selected-heading"
            eyebrow="03"
            title="Selected photographs"
          />
          <div className="mt-14 grid gap-6 md:grid-cols-3 md:items-start">
            {selected.map((aspect, index) => (
              <ImageFrame
                key={index}
                alt={`Selected photograph placeholder ${index + 1}`}
                aspect={aspect}
                reveal
                revealDelay={index * 0.1}
              />
            ))}
          </div>
        </Container>
      </Section>

      <BookingCallout />
    </>
  );
}