"use client";

import { ExternalLink } from "lucide-react";

import { PublicShowcaseView } from "@/components/public-showcase/PublicShowcaseView";
import type { PublicShowcasePayload } from "@/lib/vehicles/public-showcase-data";

/** Virtual phone viewport the showcase is laid out in before scaling. */
const VIEWPORT_WIDTH = 390;
const VIEWPORT_HEIGHT = 760;
const SCALE = 0.5;

type ShowcaseLivePreviewProps = {
  payload: PublicShowcasePayload | null;
  shareUrl: string | null;
};

/**
 * Scaled-down, non-interactive render of the real public showcase
 * (framing `/v/{slug}` is blocked by CSP `frame-ancestors 'none'`).
 */
export function ShowcaseLivePreview({ payload, shareUrl }: ShowcaseLivePreviewProps) {
  const frameStyle = {
    width: VIEWPORT_WIDTH * SCALE,
    height: VIEWPORT_HEIGHT * SCALE,
  };

  const frame = (
    <div
      className="relative overflow-hidden rounded-[1.4rem] border-[3px] border-white/15 bg-black shadow-[0_12px_40px_rgba(0,0,0,0.55)]"
      style={frameStyle}
    >
      {payload ? (
        <div
          aria-hidden
          inert
          className="pointer-events-none absolute left-0 top-0 origin-top-left select-none"
          style={{
            width: VIEWPORT_WIDTH,
            height: VIEWPORT_HEIGHT,
            transform: `scale(${SCALE})`,
          }}
        >
          <PublicShowcaseView data={payload} revealShowroomStatsOnMount />
        </div>
      ) : (
        <div className="h-full w-full animate-pulse bg-white/[0.06]" />
      )}
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-2">
      <p className="text-[0.72rem] font-medium uppercase tracking-[0.08em] text-[color:var(--vd-muted)]">
        So sieht dein Showcase aus
      </p>
      {shareUrl && payload ? (
        <a
          href={shareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex flex-col items-center gap-2 rounded-[1.4rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          aria-label="Showcase in neuem Tab öffnen"
        >
          {frame}
          <span className="inline-flex items-center gap-1 text-[0.75rem] text-[color:var(--vd-muted)] group-hover:text-[color:var(--vd-text)]">
            Showcase öffnen
            <ExternalLink className="h-3 w-3" aria-hidden />
          </span>
        </a>
      ) : (
        frame
      )}
    </div>
  );
}
