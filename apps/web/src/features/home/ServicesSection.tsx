import { ButtonLink } from "../../components/ui/Button";
import Container from "../../components/ui/Container";
import CopyPlaceholder from "../../components/ui/CopyPlaceholder";
import Reveal from "../../components/ui/Reveal";
import Section from "../../components/ui/Section";
import SectionHeading from "../../components/ui/SectionHeading";
import { serviceCategories } from "./serviceCategories";

export default function ServicesSection() {
  return (
    <Section tone="dark" aria-labelledby="services-heading">
      <Container className="grid gap-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <SectionHeading
            id="services-heading"
            eyebrow="03"
            title="Services"
            tone="dark"
          />
          <CopyPlaceholder tone="dark" className="mt-8">
            Services introduction, to be supplied by the owner.
          </CopyPlaceholder>
          <ButtonLink
            to="/services"
            tone="dark"
            variant="text"
            className="mt-10"
          >
            All services
          </ButtonLink>
        </div>

        <ol role="list" className="border-t border-cream/20 lg:col-span-8">
          {serviceCategories.map((name, index) => (
            <li key={name} className="border-b border-cream/20">
              <Reveal
                y={16}
                delay={index * 0.06}
                className="flex items-baseline gap-6 py-5 md:gap-10 md:py-7"
              >
                <span
                  aria-hidden="true"
                  className="type-eyebrow w-8 shrink-0 text-brand-blush"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="font-display text-2xl tracking-tight md:text-4xl">
                  {name}
                </span>
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>
    </Section>
  );
}