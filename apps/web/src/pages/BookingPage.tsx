import { ButtonLink } from "../components/ui/Button";
import Container from "../components/ui/Container";
import CopyPlaceholder from "../components/ui/CopyPlaceholder";
import PageHeader from "../components/ui/PageHeader";
import Section from "../components/ui/Section";
import SectionHeading from "../components/ui/SectionHeading";
import { usePageTitle } from "../lib/usePageTitle";

/**
 * DEVELOPMENT PLACEHOLDER. The booking flow (service and package selection,
 * availability, requests) is built in Phase 4. No policy wording appears here
 * until the owner supplies it.
 */
export default function BookingPage() {
  usePageTitle("Booking");

  return (
    <>
      <PageHeader title="Booking">
        <CopyPlaceholder>
          Booking introduction, to be supplied by the owner.
        </CopyPlaceholder>
      </PageHeader>

      <Section
        aria-labelledby="booking-requests-heading"
        className="pt-8! md:pt-12!"
      >
        <Container>
          <SectionHeading
            id="booking-requests-heading"
            eyebrow="01"
            title="Booking requests"
          />
          <div className="mt-8 max-w-2xl">
            <CopyPlaceholder label="Not yet functional">
              Booking requests are not available yet. Service and package
              selection, date availability and request submission are built in
              a later phase.
            </CopyPlaceholder>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5">
            <ButtonLink to="/services" variant="secondary">
              View services
            </ButtonLink>
            <ButtonLink to="/contact" variant="text">
              Contact
            </ButtonLink>
          </div>
        </Container>
      </Section>
    </>
  );
}