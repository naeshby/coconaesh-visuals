import { ButtonLink } from "../../components/ui/Button";
import Container from "../../components/ui/Container";
import CopyPlaceholder from "../../components/ui/CopyPlaceholder";
import Section from "../../components/ui/Section";
import SectionHeading from "../../components/ui/SectionHeading";

export default function IntroSection() {
  return (
    <Section aria-labelledby="intro-heading">
      <Container className="grid gap-12 lg:grid-cols-12">
        <SectionHeading
          id="intro-heading"
          eyebrow="01"
          title="Introduction"
          className="lg:col-span-5"
        />
        <div className="space-y-8 lg:col-span-7">
          <CopyPlaceholder>
            Brand statement: a short, personal introduction written by the
            owner.
          </CopyPlaceholder>
          <CopyPlaceholder>
            Supporting paragraph: how the photographer works and what to expect.
          </CopyPlaceholder>
          <ButtonLink to="/about" variant="text">
            About
          </ButtonLink>
        </div>
      </Container>
    </Section>
  );
}