import Container from "../components/ui/Container";
import CopyPlaceholder from "../components/ui/CopyPlaceholder";
import PageHeader from "../components/ui/PageHeader";
import Section from "../components/ui/Section";
import SectionHeading from "../components/ui/SectionHeading";
import { instagram } from "../config/site";
import { usePageTitle } from "../lib/usePageTitle";

/**
 * DEVELOPMENT PLACEHOLDER. There is deliberately no form: the enquiry system
 * (database, notifications) is built in a later phase, and a form that
 * cannot submit would be a fake feature.
 */
export default function ContactPage() {
  usePageTitle("Contact");

  return (
    <>
      <PageHeader title="Contact">
        <CopyPlaceholder>
          Contact introduction, to be supplied by the owner.
        </CopyPlaceholder>
      </PageHeader>

      <Section
        aria-labelledby="contact-details-heading"
        className="pt-8! md:pt-12!"
      >
        <Container className="grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SectionHeading
              id="contact-details-heading"
              eyebrow="01"
              title="Details"
            />
            <CopyPlaceholder className="mt-8">
              Email, phone and WhatsApp details are managed in the admin
              dashboard and will appear here.
            </CopyPlaceholder>
            <p className="mt-8 text-sm text-muted">
              Instagram:{" "}
              <a
                href={instagram.url}
                target="_blank"
                rel="noopener noreferrer"
                className="border-b border-current pb-0.5 font-medium text-brand-wine transition-colors duration-200 hover:text-brand-plum"
              >
                {instagram.handle}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </div>

          <div className="lg:col-span-7">
            <SectionHeading
              id="contact-enquiry-heading"
              eyebrow="02"
              title="Enquiry"
            />
            <CopyPlaceholder label="Not yet functional" className="mt-8">
              The enquiry form is not built yet. It arrives with the enquiry
              system, which saves enquiries and sends notifications. Nothing
              can be submitted from this page.
            </CopyPlaceholder>
          </div>
        </Container>
      </Section>
    </>
  );
}