import { useState } from "react";
import { useStore } from "../store";
import DashShell from "../components/DashShell";
import { INSTITUTE_TABS, hodNav, type InstituteTab } from "../lib/instituteTabs";
import { InstituteContent } from "./InstituteManagement";
import InstituteOverview from "./InstituteOverview";
import NotificationList from "./NotificationList";
import ProfilePage from "./ProfilePage";

export default function HODDashboard() {
  const { token } = useStore();
  const [tab, setTab] = useState<string>("overview");
  const t = token ?? "";
  const isInstituteTab = (INSTITUTE_TABS as { key: string }[]).some((x) => x.key === tab);
  return (
    <DashShell roleLabel="HOD" nav={[...hodNav(), { key: "profile", label: "Profile & Settings" }]} active={tab} onNav={setTab} footer="GradeForge v0.1.0 · HOD">
      {tab === "overview" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Department Overview</h1>
          <InstituteOverview token={t} />
        </>
      )}
      {isInstituteTab && <InstituteContent tab={tab as InstituteTab} />}
      {tab === "notifications" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Notifications</h1>
          <NotificationList token={t} />
        </>
      )}
      {tab === "profile" && <ProfilePage token={t} />}
    </DashShell>
  );
}
