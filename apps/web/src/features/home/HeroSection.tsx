import { ButtonLink } from "../../components/ui/Button";
import Container from "../../components/ui/Container";
import CopyPlaceholder from "../../components/ui/CopyPlaceholder";
import Eyebrow from "../../components/ui/Eyebrow";
import ImageFrame from "../../components/ui/ImageFrame";
import Reveal from "../../components/ui/Reveal";
import Section from "../../components/ui/Section";
import { siteTagline } from "../../config/site";

/**
 * The h1 and the primary photograph are deliberately not animated: they are
 * the likeliest largest-contentful-paint elements, and delaying them would
 * make the page feel slower. Only the supporting elements enter gently.
 */
export default function HeroSection() {
  return (
    <Section
      aria-labelledby="hero-heading"
      className="pt-10! pb-16! md:pt-16! md:pb-24!"
    >
      <Container className="grid gap-14 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-6 lg:self-end lg:pb-10">
          <Eyebrow>{siteTagline}</Eyebrow>
          <h1 id="hero-heading" className="type-display mt-6 text-brand-wine">
            CocoNaesh <span className="text-brand-plum italic">Visuals</span>
          </h1>
          <Reveal delay={0.15} className="mt-10 max-w-md">
            <CopyPlaceholder>
              Hero statement: one or two sentences in the photographer&rsquo;s
              own voice.
            </CopyPlaceholder>
          </Reveal>
          <Reveal
            delay={0.3}
            className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5"
          >
            <ButtonLink to="/booking">Book a session</ButtonLink>
            <ButtonLink to="/portfolio" variant="text">
              View portfolio
            </ButtonLink>
          </Reveal>
        </div>

        {/* Two overlapping frames. The small one is hidden on narrow screens. */}
        <div className="relative pb-10 lg:col-span-6">
          <ImageFrame
            className="sm:ml-auto sm:w-4/5"
            alt="Hero photograph placeholder"
            aspect="portrait"
            caption="Hero photograph, to be supplied by the owner."
            priority
          />
          <div className="absolute bottom-0 left-0 hidden w-2/5 border-8 border-cream sm:block">
            <ImageFrame
              alt="Secondary hero photograph placeholder"
              aspect="landscape"
              reveal
              revealDelay={0.4}
            />
          </div>
        </div>
      </Container>
    </Section>
  );
}