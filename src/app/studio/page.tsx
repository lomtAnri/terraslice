import type { Metadata } from "next";
import { Studio } from "@/components/studio/studio";
import { getCurrentUser } from "@/lib/auth/session";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Studio: contours and 3D terrain for any site",
  description: "Pick an area anywhere in the world and export contours, 3D terrain, buildings and sections to DXF, PDF, Rhino, IFC and Revit, SketchUp, STL, OBJ, LandXML and GeoJSON, in the browser and without an account.",
  path: "/studio",
});

export default async function StudioPage() {
  const user = await getCurrentUser();
  return (
    <>
      {/* the studio is a map application with no visible page title; this one is for screen readers and search engines */}
      <h1 className="sr-only">TOPOLUMA studio: contours and 3D terrain for any site</h1>
      <Studio user={user} initial={null} />
    </>
  );
}
