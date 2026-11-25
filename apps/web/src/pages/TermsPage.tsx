import PageHeader from "../components/ui/PageHeader";
import LegalOutline from "../features/legal/LegalOutline";
import { usePageTitle } from "../lib/usePageTitle";

// Planned headings only. This is not legal text.
const sections = [
  "Bookings and approval",
  "Payments and deposits",
  "Cancellations and rescheduling",
  "Image use and copyright",
  "Client galleries and downloads",
  "Liability",
  "Contact",
] as const;

export default function TermsPage() {
  usePageTitle("Terms and conditions");

  return (
    <>
      <PageHeader title="Terms and conditions" />
      <LegalOutline sections={sections} />
    </>
  );
}