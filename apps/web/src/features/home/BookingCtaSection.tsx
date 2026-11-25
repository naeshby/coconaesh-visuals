import { ButtonLink } from "../../components/ui/Button";
import Container from "../../components/ui/Container";
import CopyPlaceholder from "../../components/ui/CopyPlaceholder";
import Section from "../../components/ui/Section";
import SectionHeading from "../../components/ui/SectionHeading";

export default function BookingCtaSection() {
  return (
    <Section tone="blush" aria-labelledby="booking-cta-heading">
      <Container className="grid gap-10 lg:grid-cols-12 lg:items-end">
        <SectionHeading
          id="booking-cta-heading"
          eyebrow="07"
          title="Book a session"
          className="lg:col-span-7"
        />
        <div className="lg:col-span-5">
          <CopyPlaceholder>
            Booking invitation, to be supplied by the owner.
          </CopyPlaceholder>
          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5">
            <ButtonLink to="/booking">Book a session</ButtonLink>
            <ButtonLink to="/contact" variant="secondary">
              Contact
            </ButtonLink>
          </div>
        </div>
      </Container>
    </Section>
  );
}