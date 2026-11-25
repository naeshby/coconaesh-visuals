import BookingCallout from "../components/ui/BookingCallout";
import Container from "../components/ui/Container";
import CopyPlaceholder from "../components/ui/CopyPlaceholder";
import PageHeader from "../components/ui/PageHeader";
import Section from "../components/ui/Section";
import { serviceCategories } from "../features/home/serviceCategories";
import { usePageTitle } from "../lib/usePageTitle";

/**
 * DEVELOPMENT PLACEHOLDER. The category names are the specification's initial
 * categories. Descriptions, packages and prices come from the admin dashboard
 * in a later phase; none are invented here.
 */
export default function ServicesPage() {
  usePageTitle("Services");

  return (
    <>
      <PageHeader title="Services">
        <CopyPlaceholder>
          Services introduction, to be supplied by the owner.
        </CopyPlaceholder>
      </PageHeader>

      <Section
        aria-labelledby="service-list-heading"
        className="pt-8! md:pt-12!"
      >
        <Container>
          <h2 id="service-list-heading" className="sr-only">
            Service categories
          </h2>
          <ol role="list" className="border-t border-charcoal/15">
            {serviceCategories.map((name, index) => (
              <li
                key={name}
                className="grid gap-6 border-b border-charcoal/15 py-10 md:grid-cols-12 md:gap-8"
              >
                <div className="flex items-baseline gap-6 md:col-span-5">
                  <span
                    aria-hidden="true"
                    className="type-eyebrow w-8 shrink-0 text-brand-plum"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="font-display text-3xl tracking-tight text-brand-wine">
                    {name}
                  </h3>
                </div>
                <div className="md:col-span-7">
                  <CopyPlaceholder label="Description and packages">
                    The service description, packages and prices will appear
                    here. All are managed in the admin dashboard.
                  </CopyPlaceholder>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      <BookingCallout />
    </>
  );
}