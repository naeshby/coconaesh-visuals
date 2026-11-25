import { ButtonLink } from "./Button";
import Container from "./Container";
import CopyPlaceholder from "./CopyPlaceholder";
import Section from "./Section";
import SectionHeading from "./SectionHeading";

/** Closing call to action for inner pages. Use once per page. */
export default function BookingCallout() {
  return (
    <Section tone="blush" aria-labelledby="booking-callout-heading">
      <Container className="grid gap-10 lg:grid-cols-12 lg:items-end">
        <SectionHeading
          id="booking-callout-heading"
          eyebrow="Next step"
          title="Book a session"
          className="lg:col-span-7"
        />
        <div className="lg:col-span-5">
          <CopyPlaceholder>
            Booking invitation, to be supplied by the owner.
          </CopyPlaceholder>
          <div className="mt-8">
            <ButtonLink to="/booking">Book a session</ButtonLink>
          </div>
        </div>
      </Container>
    </Section>
  );
}