import BookingCtaSection from "../features/home/BookingCtaSection";
import CollectionsSection from "../features/home/CollectionsSection";
import HeroSection from "../features/home/HeroSection";
import InstagramSection from "../features/home/InstagramSection";
import IntroSection from "../features/home/IntroSection";
import SelectedWorkSection from "../features/home/SelectedWorkSection";
import ServicesSection from "../features/home/ServicesSection";
import TestimonialsSection from "../features/home/TestimonialsSection";
import { usePageTitle } from "../lib/usePageTitle";

/**
 * Homepage structure. All copy, photographs, testimonials and Instagram
 * content are labelled development placeholders until the owner supplies them
 * or the relevant feature is built.
 */
export default function HomePage() {
  usePageTitle();

  return (
    <>
      <HeroSection />
      <IntroSection />
      <CollectionsSection />
      <ServicesSection />
      <SelectedWorkSection />
      <TestimonialsSection />
      <InstagramSection />
      <BookingCtaSection />
    </>
  );
}