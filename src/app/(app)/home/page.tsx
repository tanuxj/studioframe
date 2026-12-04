import { PageHeader } from "@/components/layout/page-header";
import { Banner } from "@/components/feedback/banner";

export const metadata = { title: "Home · StudioFrame" };

export default function HomePage() {
  return (
    <>
      <PageHeader title="Home" description="Your productions and what needs attention." />
      <Banner>Projects are coming soon.</Banner>
    </>
  );
}
