/**
 * The Apple touch icon used to be generated at /apple-icon. It is now a static file at the conventional
 * /apple-touch-icon.png; this keeps the old URL working for browsers and crawlers that cached it.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(null, { status: 308, headers: { Location: "/apple-touch-icon.png" } });
}
