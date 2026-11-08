import type { Metadata } from "next";
import { Studio } from "@/components/studio/studio";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Studio",
  description: "Pick an area anywhere in the world and export contours, terrain, buildings and sections.",
  alternates: { canonical: "/studio" },
};

export default async function StudioPage() {
  const user = await getCurrentUser();
  return <Studio user={user} initial={null} />;
}
