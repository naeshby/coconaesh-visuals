import PageHeader from "../components/ui/PageHeader";
import LegalOutline from "../features/legal/LegalOutline";
import { usePageTitle } from "../lib/usePageTitle";

// Planned headings only. This is not legal text.
const sections = [
  "Information collected",
  "How information is used",
  "Sharing and service providers",
  "Retention",
  "Your choices and rights",
  "Contact",
] as const;

export default function PrivacyPage() {
  usePageTitle("Privacy policy");

  return (
    <>
      <PageHeader title="Privacy policy" />
      <LegalOutline sections={sections} />
    </>
  );
}