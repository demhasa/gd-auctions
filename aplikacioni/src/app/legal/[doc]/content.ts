import type { PlatformConfig } from "@/lib/services/settings-defaults";

/**
 * DRAFT legal texts for the university project. They are placeholders that describe how the
 * platform actually works; they are NOT reviewed by a lawyer and must be before any launch.
 */
export const LEGAL_DOCS = ["imprint", "privacy", "terms", "auction-rules"] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];
type Section = { h: string; p: string[] };

const PLACEHOLDER_EN = "[to be completed by the operating company before launch]";
const PLACEHOLDER_DE = "[vom Betreiber vor dem Start zu ergänzen]";

export function legalContent(doc: LegalDoc, locale: "en" | "de", s: PlatformConfig): Section[] {
  const de = locale === "de";
  const X = de ? PLACEHOLDER_DE : PLACEHOLDER_EN;
  const window = Math.round(s.antiSnipeWindowSec / 60);
  const ext = Math.round(s.antiSnipeExtensionSec / 60);
  switch (doc) {
    case "imprint":
      return de
        ? [
            { h: "Angaben gemäß § 5 DDG", p: [`Betreiber: ${X}\nAnschrift: ${X}\nVertreten durch: ${X}`] },
            { h: "Kontakt", p: [`E-Mail: ${X}\nTelefon: ${X}`] },
            { h: "Registereintrag", p: [`Registergericht: ${X}\nRegisternummer: ${X}`] },
            { h: "Umsatzsteuer-ID", p: [`USt-IdNr. gemäß § 27a UStG: ${X}`] },
            {
              h: "Hinweis zum Projekt",
              p: [
                "GD Auctions ist derzeit ein Hochschulprojekt (Software Engineering, Kolegji AAB). Es werden keine echten Verkäufe abgewickelt. Die Demo-Unternehmen und Demo-Inserate sind Beispieldaten.",
                "Die Fotos der Demo-Inserate stammen von Wikimedia Commons unter freien Lizenzen (CC0, CC BY, CC BY-SA); Urheber und Lizenz werden an jedem Bild angezeigt.",
              ],
            },
          ]
        : [
            { h: "Information pursuant to § 5 DDG (German Digital Services Act)", p: [`Operator: ${X}\nAddress: ${X}\nRepresented by: ${X}`] },
            { h: "Contact", p: [`E-mail: ${X}\nTelephone: ${X}`] },
            { h: "Commercial register", p: [`Register court: ${X}\nRegister number: ${X}`] },
            { h: "VAT ID", p: [`VAT identification number pursuant to § 27a UStG: ${X}`] },
            {
              h: "About this project",
              p: [
                "GD Auctions is currently a university project (Software Engineering, Kolegji AAB). No real sales are processed. The demo companies and demo listings are sample data.",
                "Photos of the demo listings come from Wikimedia Commons under free licences (CC0, CC BY, CC BY-SA); author and licence are shown on every image.",
              ],
            },
          ];
    case "privacy":
      return de
        ? [
            { h: "1. Verantwortlicher", p: [`${X}`] },
            {
              h: "2. Welche Daten wir verarbeiten",
              p: [
                "Kontodaten (Name, geschäftliche E-Mail, Telefon, Passwort-Hash), Unternehmensdaten (Firma, Anschrift, USt-IdNr., Registerdaten), hochgeladene Nachweise und Dokumente, Inserate, Gebote, Kaufanfragen, Nachrichten, Benachrichtigungen sowie technische Daten (IP-Adresse, Browserkennung, Zeitstempel) für Sicherheit und Betrugsprävention.",
              ],
            },
            {
              h: "3. Zwecke und Rechtsgrundlagen",
              p: [
                "Bereitstellung des Marktplatzes und Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO); Prüfung von Unternehmen, Betrugsprävention und Sicherheit (Art. 6 Abs. 1 lit. f DSGVO – berechtigtes Interesse an einem sicheren B2B-Marktplatz); gesetzliche Aufbewahrungspflichten (Art. 6 Abs. 1 lit. c DSGVO).",
              ],
            },
            {
              h: "4. Cookies",
              p: [
                "Wir verwenden nur technisch notwendige Cookies: ein Sitzungs-Cookie (gda_session, HttpOnly, 7 Tage) und ein Sprach-Cookie (gda_locale). Es gibt keine Tracking- oder Werbe-Cookies. Die Vergleichsauswahl wird nur lokal im Browser gespeichert.",
              ],
            },
            {
              h: "5. Empfänger und Auftragsverarbeiter",
              p: [
                "Hosting: Vercel Inc. (Serverregion Frankfurt). Datenbank: Neon (PostgreSQL, Region eu-central-1 Frankfurt). Bildspeicher: Vercel Blob. E-Mail-Versand (optional): Resend. Mit Anbietern außerhalb der EU sind geeignete Garantien (z. B. Standardvertragsklauseln) abzuschließen – " + X + ".",
                "Andere Unternehmen sehen nur, was für den Handel nötig ist: Firmenname, Ort und Verifizierungsstatus. Direkte Kontaktdaten werden erst nach Freigabe durch den Verkäufer bzw. bei Annahme eines Gebots/einer Kaufanfrage angezeigt. Bieter werden anderen Käufern nur anonymisiert angezeigt.",
              ],
            },
            {
              h: "6. Speicherdauer",
              p: [
                "Kontodaten bis zur Löschung des Kontos; Gebote, Transaktionen und Audit-Protokolle so lange wie für Nachweis- und Aufbewahrungspflichten erforderlich (z. B. 6–10 Jahre nach HGB/AO). Konkrete Löschfristen: " + X + ".",
              ],
            },
            { h: "7. Ihre Rechte", p: ["Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit, Widerspruch (Art. 15–21 DSGVO) sowie Beschwerde bei einer Aufsichtsbehörde (z. B. BayLDA)."] },
          ]
        : [
            { h: "1. Controller", p: [`${X}`] },
            {
              h: "2. Data we process",
              p: [
                "Account data (name, business e-mail, telephone, password hash), company data (legal name, address, VAT ID, register details), uploaded verification and listing documents, listings, bids, purchase requests, messages, notifications, and technical data (IP address, user agent, timestamps) for security and fraud prevention.",
              ],
            },
            {
              h: "3. Purposes and legal bases",
              p: [
                "Providing the marketplace and performing the contract (Art. 6(1)(b) GDPR); company verification, fraud prevention and security (Art. 6(1)(f) GDPR — legitimate interest in a safe B2B marketplace); statutory retention obligations (Art. 6(1)(c) GDPR).",
              ],
            },
            {
              h: "4. Cookies",
              p: [
                "We only use strictly necessary cookies: a session cookie (gda_session, HttpOnly, 7 days) and a language cookie (gda_locale). There are no tracking or advertising cookies. The comparison selection is stored only locally in your browser.",
              ],
            },
            {
              h: "5. Recipients and processors",
              p: [
                "Hosting: Vercel Inc. (function region Frankfurt). Database: Neon (PostgreSQL, region eu-central-1 Frankfurt). Image storage: Vercel Blob. E-mail delivery (optional): Resend. Appropriate safeguards (e.g. Standard Contractual Clauses) must be in place for providers outside the EU — " + X + ".",
                "Other companies only see what is needed to trade: company name, city and verification status. Direct contact details are shown only after the seller shares them or when a bid/purchase request is accepted. Bidders are shown to other buyers only anonymously.",
              ],
            },
            {
              h: "6. Retention",
              p: [
                "Account data until the account is deleted; bids, transactions and audit logs as long as required for evidence and statutory retention (e.g. 6–10 years under German commercial and tax law). Specific deletion periods: " + X + ".",
              ],
            },
            { h: "7. Your rights", p: ["Access, rectification, erasure, restriction, data portability and objection (Art. 15–21 GDPR), and the right to lodge a complaint with a supervisory authority (e.g. the Bavarian BayLDA)."] },
          ];
    case "terms":
      return de
        ? [
            { h: "1. Geltungsbereich", p: ["GD Auctions ist ein Marktplatz ausschließlich für Unternehmer im Sinne von § 14 BGB. Verbraucher sind von der Nutzung ausgeschlossen."] },
            { h: "2. Rolle der Plattform", p: ["GD Auctions stellt die technische Plattform bereit und vermittelt den Kontakt. GD Auctions wird nicht Eigentümer der Maschinen und nicht Vertragspartei des Kaufvertrags. Der Kaufvertrag kommt ausschließlich zwischen Käufer und Verkäufer zustande."] },
            { h: "3. Registrierung und Verifizierung", p: ["Unternehmen müssen wahrheitsgemäße Angaben machen. GD Auctions prüft Registrierungen manuell und kann Konten ablehnen oder sperren. Eine erfolgreiche USt-IdNr.-Prüfung ist kein Nachweis der Seriosität."] },
            { h: "4. Pflichten des Verkäufers", p: ["Der Verkäufer ist für die Richtigkeit und Vollständigkeit aller Angaben, Fotos und Dokumente verantwortlich, muss zum Verkauf berechtigt sein und bekannte Mängel offenlegen. Prüfberichte unabhängiger Sachverständiger sind als solche zu kennzeichnen."] },
            { h: "5. Pflichten des Käufers", p: ["Gebote und Kaufanfragen sind ernsthaft abzugeben. Der Käufer prüft die Angaben selbst bzw. vereinbart eine Besichtigung."] },
            { h: "6. Keine Gewähr der Plattform", p: ["GD Auctions garantiert weder Zustand noch Eigenschaften der Maschinen. Zahlung, Übergabe und Transport werden direkt zwischen den Parteien vereinbart, solange kein integrierter Dienst angeboten wird."] },
            { h: "7. Kommunikation", p: ["Fragen zu Maschinen sollen über die Plattform gestellt werden. Die Umgehung des Systems zum Zweck der Belästigung ist untersagt."] },
            { h: "8. Entgelte", p: ["Die Nutzung ist in der Startphase kostenlos. Künftige Entgelte werden vorab angekündigt."] },
            { h: "9. Haftung, Recht, Gerichtsstand", p: [`Haftungsregelungen: ${X}. Es gilt deutsches Recht. Gerichtsstand: ${X}.`] },
          ]
        : [
            { h: "1. Scope", p: ["GD Auctions is a marketplace exclusively for businesses (entrepreneurs within the meaning of § 14 BGB). Consumers may not use the platform."] },
            { h: "2. Role of the platform", p: ["GD Auctions provides the technical platform and facilitates contact. GD Auctions never becomes the owner of any machine and is not a party to the purchase agreement, which is concluded solely between buyer and seller."] },
            { h: "3. Registration and verification", p: ["Companies must provide truthful information. GD Auctions reviews registrations manually and may reject or suspend accounts. A successful VAT ID check is not proof of legitimacy."] },
            { h: "4. Seller responsibilities", p: ["The seller is responsible for the accuracy and completeness of all information, photos and documents, must be entitled to sell, and must disclose known defects. Reports by independent inspectors must be labelled as such."] },
            { h: "5. Buyer responsibilities", p: ["Bids and purchase requests must be made seriously. Buyers verify the information themselves or arrange a viewing."] },
            { h: "6. No guarantee by the platform", p: ["GD Auctions does not guarantee the condition or characteristics of any machine. Payment, handover and transport are agreed directly between the parties unless an integrated service is offered in the future."] },
            { h: "7. Communication", p: ["Questions about machines should be asked through the platform. Using contact details to harass other users is prohibited."] },
            { h: "8. Fees", p: ["Use is free during the launch phase. Any future fees will be announced in advance."] },
            { h: "9. Liability, law, jurisdiction", p: [`Liability provisions: ${X}. German law applies. Place of jurisdiction: ${X}.`] },
          ];
    case "auction-rules":
      return de
        ? [
            { h: "1. Teilnahme", p: ["Bieten dürfen nur verifizierte Käuferunternehmen. Verkäufer können nicht auf eigene Maschinen bieten."] },
            { h: "2. Gebote", p: ["Jedes Gebot ist ein verbindliches Angebot zum Kauf zum gebotenen Nettopreis zzgl. MwSt. (sofern nicht differenzbesteuert). Gebote müssen mindestens dem aktuellen Gebot plus Bietschritt entsprechen (beim ersten Gebot: Startpreis). Gebote können nicht zurückgenommen, geändert oder gelöscht werden; der Gebotsverlauf ist unveränderlich. Maßgeblich ist der Zeitstempel des Servers."] },
            { h: "3. Anti-Sniping", p: [s.antiSnipeEnabled ? `Geht ein gültiges Gebot in den letzten ${window} Minuten ein, verlängert sich die Auktion auf ${ext} Minuten nach diesem Gebot. Die für eine Auktion geltende Regel wird bei der Auktion angezeigt.` : "Anti-Sniping ist derzeit deaktiviert; Auktionen enden zur angezeigten Zeit."] },
            { h: "4. Mindestpreis", p: ["Der Verkäufer kann einen nicht sichtbaren Mindestpreis festlegen. Angezeigt wird nur, ob er erreicht wurde. Wird er erreicht (oder gibt es keinen), bestätigt der Verkäufer in der Regel den Höchstbietenden; eine Ablehnung wird protokolliert. Wird er nicht erreicht, entscheidet der Verkäufer frei."] },
            { h: "5. Sofortkauf", p: ["Ist ein Sofortkaufpreis angegeben und noch nicht überboten, kann ein Käufer die Auktion zu diesem Preis sofort beenden. Die Maschine wird dann für ihn reserviert; der Kaufvertrag wird direkt mit dem Verkäufer geschlossen."] },
            { h: "6. Ende der Auktion", p: ["Auktionen werden serverseitig zum Endzeitpunkt geschlossen – unabhängig davon, ob jemand die Seite geöffnet hat. Nach Annahme werden die Kontaktdaten zwischen Käufer und Verkäufer geteilt."] },
            { h: "7. Abbruch", p: ["Bricht ein Verkäufer eine Auktion mit Geboten ab, werden alle Bieter benachrichtigt und der Vorgang wird protokolliert. Wiederholte Abbrüche werden geprüft."] },
          ]
        : [
            { h: "1. Participation", p: ["Only verified buyer companies may bid. Sellers cannot bid on their own machines."] },
            { h: "2. Bids", p: ["Every bid is a binding offer to buy at the bid net price plus VAT (unless sold under the margin scheme). A bid must be at least the current bid plus the minimum increment (the first bid: the starting price). Bids cannot be withdrawn, edited or deleted; the bid history is immutable. The server's timestamp is authoritative."] },
            { h: "3. Anti-sniping", p: [s.antiSnipeEnabled ? `If a valid bid is received in the final ${window} minutes, the auction is extended to ${ext} minutes after that bid. The rule applying to an auction is shown on the auction.` : "Anti-sniping is currently disabled; auctions end at the time shown."] },
            { h: "4. Reserve price", p: ["The seller may set a hidden reserve price. Only whether it has been met is shown. If it is met (or there is none), the seller is expected to confirm the highest bidder; a decline is recorded. If it is not met, the seller decides freely."] },
            { h: "5. Buy Now", p: ["If a Buy Now price is shown and has not been exceeded, a buyer may end the auction immediately at that price. The machine is then reserved for that buyer; the purchase agreement is concluded directly with the seller."] },
            { h: "6. End of the auction", p: ["Auctions are closed on the server at their end time — regardless of whether anyone has the page open. After acceptance, contact details are shared between buyer and seller."] },
            { h: "7. Cancellation", p: ["If a seller cancels an auction that has bids, all bidders are notified and the cancellation is recorded. Repeated cancellations are reviewed."] },
          ];
  }
}
