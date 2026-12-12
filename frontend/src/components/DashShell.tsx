import { useStore } from "../store";
import NotificationBell from "./NotificationBell";
import VerifyBanner from "./VerifyBanner";

export type NavItem = { key: string; label: string };

export default function DashShell({
  roleLabel,
  nav,
  active,
  onNav,
  children,
  footer,
}: {
  roleLabel: string;
  nav: NavItem[];
  active: string;
  onNav: (key: string) => void;
  children: React.ReactNode;
  footer: string;
}) {
  const { token, email, logout } = useStore();
  return (
    <div className="flex h-screen text-sm bg-gray-50">
      <aside className="w-64 border-r bg-white p-4 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                GF
              </div>
              <h2 className="font-bold text-gray-900">GradeForge</h2>
            </div>
            <button onClick={logout} className="text-xs text-gray-400 hover:text-red-600 underline">
              logout
            </button>
          </div>
          <p className="text-xs text-gray-500 mb-4 pb-2 border-b flex items-center justify-between">
            <span className="truncate">{email} · <span className="font-semibold text-blue-700">{roleLabel}</span></span>
            <NotificationBell token={token ?? ""} />
          </p>
          <div className="space-y-0.5">
            {nav.map((t) => (
              <button
                key={t.key}
                onClick={() => onNav(t.key)}
                className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition ${
                  active === t.key
                    ? "bg-blue-50 text-blue-700 font-semibold border border-blue-200"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="text-[11px] text-gray-400 pt-4 border-t">{footer}</div>
      </aside>
      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <VerifyBanner token={token ?? ""} />
          {children}
        </div>
      </main>
    </div>
  );
}
