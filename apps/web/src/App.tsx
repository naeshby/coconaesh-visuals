import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import PlaceholderPage from "./components/ui/PlaceholderPage";
import PublicLayout from "./layouts/PublicLayout";
import AboutPage from "./pages/AboutPage";
import BookingPage from "./pages/BookingPage";
import ContactPage from "./pages/ContactPage";
import HomePage from "./pages/HomePage";
import NotFoundPage from "./pages/NotFoundPage";
import PrivacyPage from "./pages/PrivacyPage";
import ServicesPage from "./pages/ServicesPage";
import TermsPage from "./pages/TermsPage";

// Development-only tools. The DEV check hides these routes in production, and
// the excludeDevPages plugin in vite.config.ts stops their code from shipping.
const DevStatusPage = import.meta.env.DEV
  ? lazy(() => import("./pages/dev/DevStatusPage"))
  : null;
const DevDesignPage = import.meta.env.DEV
  ? lazy(() => import("./pages/dev/DevDesignPage"))
  : null;

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="booking" element={<BookingPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="terms" element={<TermsPage />} />

        {/* DEVELOPMENT PLACEHOLDERS: each is replaced by its real page later. */}
        <Route
          path="portfolio"
          element={
            <PlaceholderPage
              title="Portfolio"
              planned="The universal published photography collection with category, collection and year filters, pagination and a responsive masonry layout. Built with the gallery engine in Phase 2."
            />
          }
        />
        <Route
          path="testimonials"
          element={
            <PlaceholderPage
              title="Testimonials"
              planned="Client testimonials approved and published by the administrator."
            />
          }
        />

        {DevStatusPage ? (
          <Route
            path="dev/status"
            element={
              <Suspense fallback={null}>
                <DevStatusPage />
              </Suspense>
            }
          />
        ) : null}
        {DevDesignPage ? (
          <Route
            path="dev/design"
            element={
              <Suspense fallback={null}>
                <DevDesignPage />
              </Suspense>
            }
          />
        ) : null}

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}