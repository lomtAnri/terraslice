import type { Metadata } from "next";
import { Prose } from "@/components/site/prose";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Cookies", description: "The one cookie TOPOLUMA uses, and what is kept in your browser.", path: "/cookies" });

export default function CookiesPage() {
  return (
    <Prose title="Cookies" intro="TOPOLUMA uses one cookie, only to keep you signed in. There are no advertising or analytics cookies, so there is no cookie banner." updated="9 November 2026">
      <table>
        <thead><tr><th>Name</th><th>Purpose</th><th>Set when</th><th>Lasts</th></tr></thead>
        <tbody>
          <tr><td><code>ts_session</code></td><td>Keeps you signed in. Contains a random token; the server stores only its hash.</td><td>You sign in or create an account</td><td>30 days, renewed while you use the site; removed when you sign out</td></tr>
        </tbody>
      </table>
      <h2>Stored in your browser, not cookies</h2>
      <ul>
        <li><strong>Theme</strong> (light or dark) in local storage.</li>
        <li><strong>Unsaved work</strong>: a draft of the project you are working on and the files you imported, in local storage and IndexedDB, so nothing is lost if you sign up to save it. It stays on your device.</li>
      </ul>
      <p>You can clear all of this in your browser settings at any time. Map tiles are loaded from third-party tile servers, which may see your IP address; see <a href="/privacy">Privacy</a>.</p>
    </Prose>
  );
}
