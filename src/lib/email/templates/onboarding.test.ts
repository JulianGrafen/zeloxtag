import { describe, expect, it } from "vitest";

import { ONBOARDING_TEMPLATE_KEYS, renderOnboardingEmail } from "./onboarding";

const CTA = "https://app.example.com/v/abc?scan=1&type=invoice";
const UNSUB = "https://app.example.com/api/email/unsubscribe?token=t";

describe("renderOnboardingEmail", () => {
  it.each(ONBOARDING_TEMPLATE_KEYS)("%s has one CTA link plus the unsubscribe footer", (key) => {
    const mail = renderOnboardingEmail(key, { firstName: "Max", ctaUrl: CTA, unsubscribeUrl: UNSUB });

    expect(mail.text.startsWith("Hey Max,")).toBe(true);
    expect(mail.text.split(CTA)).toHaveLength(2);
    expect(mail.text).toContain(UNSUB);

    const hrefs = [...mail.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual([CTA.replace(/&/g, "&amp;"), UNSUB]);
  });

  it("always spells the brand as two words", () => {
    for (const key of ONBOARDING_TEMPLATE_KEYS) {
      const mail = renderOnboardingEmail(key, { firstName: null, ctaUrl: CTA, unsubscribeUrl: UNSUB });
      expect(`${mail.subject}\n${mail.text}`).not.toMatch(/ZeloxTag/);
    }
  });

  it("uses the exact subjects of the sequence", () => {
    const subject = (key: (typeof ONBOARDING_TEMPLATE_KEYS)[number]) =>
      renderOnboardingEmail(key, { firstName: null, ctaUrl: CTA, unsubscribeUrl: UNSUB }).subject;
    expect(subject("welcome_day_0")).toBe("Dein Zelox Tag Zugang (+ kurzer Tipp für den 1. Scan)");
    expect(subject("nudge_no_scan_24h")).toBe("Kurze Frage zu deinem Auto");
    expect(subject("post_first_scan_offer")).toBe("Starker Start – dein erster Beleg ist drin");
    expect(subject("resale_value_day_4")).toBe("Warum „alles selbst gemacht“ auf Kleinanzeigen Geld kostet");
  });

  it("falls back to a neutral greeting and escapes names in HTML", () => {
    expect(
      renderOnboardingEmail("welcome_day_0", { firstName: null, ctaUrl: CTA, unsubscribeUrl: UNSUB }).text,
    ).toMatch(/^Hey,/);
    const html = renderOnboardingEmail("welcome_day_0", {
      firstName: "<b>x</b>",
      ctaUrl: CTA,
      unsubscribeUrl: UNSUB,
    }).html;
    expect(html).not.toContain("<b>x</b>");
  });
});
