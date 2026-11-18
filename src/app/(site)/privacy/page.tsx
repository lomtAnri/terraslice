import type { Metadata } from "next";
import { Prose } from "@/components/site/prose";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Privacy", description: "What TOPOLUMA stores about you and why: account details, projects and files, security records, email links and the outside services involved, and how to delete it all.", path: "/privacy" });

export default function PrivacyPage() {
  return (
    <Prose title="Privacy" intro="TOPOLUMA keeps as little about you as it can. This page explains what is stored, why, and how to remove it." updated="18 November 2026">
      <h2>What we store</h2>
      <ul>
        <li><strong>Account:</strong> your name, email address and a salted scrypt hash of your password. We never store the password itself.</li>
        <li><strong>How you found us (optional):</strong> if you answer “How did you first hear about TOPOLUMA?” when creating an account, we store your choice from the list, and the few words you type if you choose “Other”, with your account. It is asked once, only at sign-up, and you can leave it empty. We use this optional answer to understand how people discover TOPOLUMA. We review selected channels as totals. If you choose ‘Other,’ we may also review your short response separately for this purpose. It is not used for advertising, profiling or tracking, and it is deleted with your account.</li>
        <li><strong>Sessions:</strong> a hashed session token, its expiry date and your browser’s user-agent, so you can sign out of other devices.</li>
        <li><strong>Projects:</strong> the areas, settings and sections you save, and the place name of each area.</li>
        <li><strong>Export history:</strong> file names, formats, sizes and dates of exports from your account. Exports are created in your browser; a file is uploaded only when you choose to save it (below).</li>
        <li><strong>Saved files:</strong> exports you choose to save to your files are stored in our cloud file storage until you delete them or your account.</li>
        <li><strong>Share links:</strong> when you make a read-only link to a massing view, we store what you chose to show (the volumes, figures and rules, and the place name if included), a hash of the link’s token, its expiry and how often it was opened. The link stops working when you revoke it, when it expires or when the project is deleted.</li>
        <li><strong>Security records:</strong> failed sign-in attempts (email or network address and time) for up to two days, to stop password guessing.</li>
        <li><strong>Email links:</strong> when you ask for a password reset or confirm your address, a one-time link is emailed to you. We store only a hash of the link’s token, the address it was sent to, its expiry (30 minutes for resets, 24 hours for confirming a new address, 48 hours for confirmation) and when it was used.</li>
        <li><strong>Sessions:</strong> for each device where you are signed in, a hash of the session token, when you signed in, when the session expires and the browser’s user-agent string, so you can recognise and sign out devices on your account page.</li>
        <li><strong>Imported files:</strong> DXF, KML, GeoJSON and shapefiles you import into a saved project are stored with it, compressed, until you remove them or delete the project.</li>
        <li><strong>Server logs:</strong> errors and security events, with email addresses masked and no passwords or tokens, kept by our hosting provider for a limited time.</li>
      </ul>
      <h2>What we don’t do</h2>
      <ul>
        <li>No advertising, tracking pixels or third-party analytics.</li>
        <li>No selling or sharing of your data.</li>
        <li>No cookies other than the single sign-in cookie, which is only set when you sign in (see <a href="/cookies">Cookies</a>).</li>
      </ul>
      <h2>Email</h2>
      <p>Account emails (address confirmation, password reset, confirming a new address, notices that your password or email changed) are sent through Resend, an email delivery provider, which receives your email address and the message. We send no newsletters or marketing.</p>
      <h2>Leaked-password check</h2>
      <p>When you choose a password, our server checks it against the Have I Been Pwned list of passwords exposed in data breaches, using its range API: only the first five characters of a SHA-1 hash of the password are sent, never the password or its full hash, and the answer is checked on our server. If the service does not answer, the password is accepted.</p>
      <h2>Payments</h2>
      <p>Paid plans are not on sale yet. When they are, payments will be handled by a payment provider acting as the seller of record; we will receive your plan, its status and renewal date, never your card details.</p>
      <h2>Third-party services</h2>
      <p>To show maps and terrain, your browser loads tiles directly from OpenFreeMap, Esri, EOX, NASA, USGS and OpenAerialMap (satellite views), Mapterhorn and Terrain Tiles on AWS, which see your IP address like any website. Place searches and map-layer requests go through our server to Photon, Nominatim and the Overpass API without any information about you.</p>
      <h2>Your choices</h2>
      <p>You can change your name, email and password, sign out of other devices, or delete your account at any time from <a href="/account">Account settings</a>. Deleting the account removes your projects, imported files, saved files, share links, export history and your optional sign-up answer immediately. For anything else, see <a href="/contact">Contact</a>.</p>
    </Prose>
  );
}
