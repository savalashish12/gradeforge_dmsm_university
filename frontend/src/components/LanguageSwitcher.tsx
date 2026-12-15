import { useTranslation } from "react-i18next";
import { Icon } from "../lib/icons";

/** UI-0: EN / मराठी switcher. Persists choice; missing strings fall back to English. */
export default function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const current = i18n.language === "mr" ? "mr" : "en";
  return (
    <label className="inline-flex items-center gap-1.5 text-xs" style={{ color: "var(--muted)" }}>
      <Icon name="language" size={16} label="Language" />
      <select
        aria-label="Language"
        className="gf-input"
        style={{ padding: ".35rem .5rem", fontSize: 12 }}
        value={current}
        onChange={(e) => {
          i18n.changeLanguage(e.target.value);
          try {
            localStorage.setItem("gf-lang", e.target.value);
          } catch {
            /* ignore */
          }
        }}
      >
        <option value="en">EN</option>
        <option value="mr">मराठी</option>
      </select>
    </label>
  );
}
