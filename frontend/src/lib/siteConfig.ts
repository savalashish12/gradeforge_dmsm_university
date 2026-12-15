/**
 * UI-1 public site config. Values come from VITE_* env vars when set;
 * defaults are the details already published on the Contact page.
 * Anything unset (phone, office hours, socials) is hidden — never invented.
 */
const env = import.meta.env as Record<string, string | undefined>;

export const SITE = {
  university: env.VITE_UNIVERSITY_NAME ?? "DMSM University",
  shortUniversity: env.VITE_UNIVERSITY_SHORT ?? "DMSM",
  helpdeskEmail: env.VITE_HELPDESK_EMAIL ?? "helpdesk@dmsm.edu",
  helpdeskPhone: env.VITE_HELPDESK_PHONE ?? "",
  address: env.VITE_SITE_ADDRESS ?? "DMSM University Campus, Maharashtra",
  officeHours: env.VITE_OFFICE_HOURS ?? "",
  version: "0.1.0",
};

export const MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SITE.address)}`;

export type SocialLink = { key: "github" | "linkedin" | "instagram" | "youtube" | "x"; label: string; url: string };

export const SOCIAL_LINKS: SocialLink[] = (
  [
    { key: "github", label: "GitHub", url: env.VITE_SOCIAL_GITHUB },
    { key: "linkedin", label: "LinkedIn", url: env.VITE_SOCIAL_LINKEDIN },
    { key: "instagram", label: "Instagram", url: env.VITE_SOCIAL_INSTAGRAM },
    { key: "youtube", label: "YouTube", url: env.VITE_SOCIAL_YOUTUBE },
    { key: "x", label: "X", url: env.VITE_SOCIAL_X },
  ] as { key: SocialLink["key"]; label: string; url?: string }[]
).filter((s): s is SocialLink => Boolean(s.url));
