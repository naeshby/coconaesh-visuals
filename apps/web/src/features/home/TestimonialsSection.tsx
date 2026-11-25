import { ButtonLink } from "../../components/ui/Button";
import Container from "../../components/ui/Container";
import CopyPlaceholder from "../../components/ui/CopyPlaceholder";
import Section from "../../components/ui/Section";
import SectionHeading from "../../components/ui/SectionHeading";

/** DEVELOPMENT PLACEHOLDER. Real testimonials are approved in the admin dashboard. */
export default function TestimonialsSection() {
  return (
    <Section tone="blush" aria-labelledby="testimonials-heading">
      <Container>
        <SectionHeading
          id="testimonials-heading"
          eyebrow="05"
          title="Testimonials"
        />
        <CopyPlaceholder label="Empty state" className="mt-12 max-w-2xl">
          Approved client testimonials will appear here. None are shown until
          real ones are submitted and approved.
        </CopyPlaceholder>
        <ButtonLink to="/testimonials" variant="text" className="mt-10">
          All testimonials
        </ButtonLink>
      </Container>
    </Section>
  );
}