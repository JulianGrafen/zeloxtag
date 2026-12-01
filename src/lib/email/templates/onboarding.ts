import { escapeHtml } from "@/lib/email/transactional-email-layout";

/**
 * Onboarding & activation sequence — copy + rendering.
 *
 * Deliberately "plain-text look": no logo, no buttons, no colored blocks, so
 * Gmail treats them like personal mail (Primary tab instead of Promotions).
 * Each mail has exactly one call-to-action link; the unsubscribe link lives in
 * a small footer.
 *
 * Brand name is always written "Zelox Tag" (two words).
 */

export const ONBOARDING_TEMPLATE_KEYS = [
  "welcome_day_0",
  "nudge_no_scan_24h",
  "post_first_scan_offer",
  "resale_value_day_4",
] as const;

export type OnboardingTemplateKey = (typeof ONBOARDING_TEMPLATE_KEYS)[number];

export type OnboardingTemplateContext = {
  firstName: string | null;
  /** The single call-to-action link of the mail. */
  ctaUrl: string;
  unsubscribeUrl: string;
};

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

/**
 * A paragraph is a list of segments; `{ link: true }` renders the CTA URL.
 * Keeping the link as a token lets text and HTML share one source of copy.
 */
type Segment = string | { link: true };
type Paragraph = Segment[];

type OnboardingTemplate = {
  subject: string;
  paragraphs: Paragraph[];
};

const LINK: Segment = { link: true };
const SIGN_OFF = ["Julian", "Zelox Tag"];

function greeting(firstName: string | null): string {
  return firstName ? `Hey ${firstName},` : "Hey,";
}

const TEMPLATES: Record<OnboardingTemplateKey, OnboardingTemplate> = {
  welcome_day_0: {
    subject: "Dein Zelox Tag Zugang (+ kurzer Tipp für den 1. Scan)",
    paragraphs: [
      ["ich bin Julian und habe Zelox Tag gebaut. Schön, dass du dabei bist."],
      [
        "Ein kurzer Tipp, weil das fast jeder am Anfang fragt: Du brauchst für den ersten Scan kein Teile-PDF auf dem Handy. Ein schnelles Handyfoto einer alten Papierrechnung reicht völlig. Ein Screenshot der Bestellmail von Autodoc oder deiner Werkstatt funktioniert genauso.",
      ],
      [
        "Die KI liest Betrag, Datum, Werkstatt und Teile aus und legt den Beleg direkt in deiner Fahrzeugakte ab.",
      ],
      ["Hier geht's direkt zum Scanner:\n", LINK],
      ["Wenn irgendwas hakt, antworte einfach auf diese Mail. Die landet direkt bei mir."],
    ],
  },

  nudge_no_scan_24h: {
    subject: "Kurze Frage zu deinem Auto",
    paragraphs: [
      [
        "du hast dich bei Zelox Tag angemeldet, aber noch keinen Beleg hochgeladen. Hat beim Upload etwas gehakt, oder lag gerade einfach keine Rechnung griffbereit?",
      ],
      [
        "Antworte mir einfach in einem Satz auf diese Mail, was dir gefehlt hat – ich schalte dir dafür als Dankeschön einen Monat Pro frei.",
      ],
      ["Falls du es direkt nochmal probieren willst: ", LINK],
    ],
  },

  post_first_scan_offer: {
    subject: "Starker Start – dein erster Beleg ist drin",
    paragraphs: [
      ["dein erster Beleg ist sicher in deiner Fahrzeugakte gelandet. Starker Start."],
      [
        "Ein einzelner Beleg ist der Anfang. Den echten Unterschied macht eine lückenlose Historie: Beim Verkauf entscheidet sie, ob ein Käufer dir glaubt oder 2.000–4.000 € runterhandelt, weil er nichts nachprüfen kann.",
      ],
      [
        "Deshalb mein Angebot, einmalig für die nächsten 24 Stunden: Mit dem Founder-Deal bekommst du Zelox Tag Pro mit unbegrenzten KI-Scans und Exporten.",
      ],
      ["Founder-Deal sichern:\n", LINK],
    ],
  },

  resale_value_day_4: {
    subject: "Warum „alles selbst gemacht“ auf Kleinanzeigen Geld kostet",
    paragraphs: [
      [
        "kurzer Gedanke aus der Praxis: „Alles selbst gemacht, nur Markenteile“ liest man in vielen Kleinanzeigen. Ohne Belege glaubt das kaum ein Käufer.",
      ],
      [
        "Selbst sauber gepflegte Umbauten werden dann als Bastelbude eingestuft. Der Käufer rechnet jedes Teil als Risiko und zieht es vom Preis ab.",
      ],
      [
        "Mit abgelegten Teile- und Service-Rechnungen ist jeder Umbau belegt, mit Datum, Teilenummer und Werkstatt. Die restlichen Rechnungen hast du in unter 5 Minuten sauber abgelegt: Foto machen, die KI erledigt den Rest.",
      ],
      ["Hier geht's weiter:\n", LINK],
    ],
  },
};

const FOOTER_TEXT =
  "Du bekommst diese Mail, weil du dich bei Zelox Tag registriert hast. Keine weiteren Tipps von mir?";

function renderSegmentText(segment: Segment, ctaUrl: string): string {
  return typeof segment === "string" ? segment : ctaUrl;
}

function renderSegmentHtml(segment: Segment, ctaUrl: string): string {
  if (typeof segment !== "string") {
    const safeUrl = escapeHtml(ctaUrl);
    return `<a href="${safeUrl}" style="color:#1a56db;">${safeUrl}</a>`;
  }
  return escapeHtml(segment).replace(/\n/g, "<br>");
}

export function renderOnboardingEmail(
  key: OnboardingTemplateKey,
  context: OnboardingTemplateContext,
): RenderedEmail {
  const template = TEMPLATES[key];
  const { ctaUrl, unsubscribeUrl } = context;
  const hello = greeting(context.firstName);

  const text = [
    hello,
    ...template.paragraphs.map((p) =>
      p.map((s) => renderSegmentText(s, ctaUrl)).join(""),
    ),
    SIGN_OFF.join("\n"),
    "--",
    `${FOOTER_TEXT} Hier abmelden: ${unsubscribeUrl}`,
  ].join("\n\n");

  const paragraphStyle = "margin:0 0 16px;";
  const body = [
    `<p style="${paragraphStyle}">${escapeHtml(hello)}</p>`,
    ...template.paragraphs.map(
      (p) =>
        `<p style="${paragraphStyle}">${p.map((s) => renderSegmentHtml(s, ctaUrl)).join("")}</p>`,
    ),
    `<p style="${paragraphStyle}">${SIGN_OFF.map(escapeHtml).join("<br>")}</p>`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="de">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(template.subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:560px;padding:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f1f1f;">
${body}
<p style="margin:32px 0 0;font-size:12px;line-height:1.5;color:#8a8a8a;">${escapeHtml(FOOTER_TEXT)} <a href="${escapeHtml(unsubscribeUrl)}" style="color:#8a8a8a;">Hier abmelden</a>.</p>
</div>
</body>
</html>`;

  return { subject: template.subject, text, html };
}
