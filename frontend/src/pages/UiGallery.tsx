import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ThemeToggle from "../components/ThemeToggle";
import LanguageSwitcher from "../components/LanguageSwitcher";
import { Icon } from "../lib/icons";
import {
  Accordion, AlertBanner, Avatar, Breadcrumbs, ChartCard, Checkbox, CommandPalette,
  ConfirmDialog, Countdown, CountdownRing, DataTable, DatePicker, Drawer, Dropdown,
  EmptyState, ErrorState, FeatureCard, FileDropzone, FilterChips, Heatmap, KpiCard,
  LiveStatus, Modal, OtpInput, PageHeader, Pagination, PasswordMeter, ProgressBar,
  Radio, ScrollToTop, SearchInput, SegmentedControl, Select, Skeleton, Spinner,
  StatCard, StatusPill, Switch, Tabs, Tag, Tooltip as KitTooltip, useToast,
  Watermark, WingCard, type CommandItem,
} from "../components/ui";

/** UI-0 dev gallery (DEV only): every kit component in every state, light + dark. */
export default function UiGallery() {
  const { t } = useTranslation();
  const toast = useToast();
  const [galleryNow] = useState(() => Date.now());
  const [tab, setTab] = useState("overview");
  const [seg, setSeg] = useState("all");
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [watermark, setWatermark] = useState(false);
  const [search, setSearch] = useState("");
  const [selectVal, setSelectVal] = useState("ug");
  const [check, setCheck] = useState(true);
  const [radio, setRadio] = useState("a");
  const [sw, setSw] = useState(true);
  const [date, setDate] = useState("2026-09-01");
  const [otp, setOtp] = useState("");
  const [pw, setPw] = useState("");
  const [page, setPage] = useState(0);
  const [chips, setChips] = useState<string[]>(["ug"]);
  const [fileName, setFileName] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!import.meta.env.DEV) return null;

  const commands: CommandItem[] = [
    { id: "home", label: "Go to dashboard overview", hint: "Nav", onSelect: () => setTab("overview") },
    { id: "theme", label: "Toggle theme (button above)", hint: "UI", onSelect: () => toast.show("Use the ThemeToggle above", "success") },
    { id: "toast", label: "Show a toast", hint: "Demo", onSelect: () => toast.show("Hello from CommandPalette", "success") },
  ];

  const chartData = [
    { name: "Mon", submissions: 42, reviews: 18 },
    { name: "Tue", submissions: 64, reviews: 31 },
    { name: "Wed", submissions: 51, reviews: 44 },
    { name: "Thu", submissions: 78, reviews: 29 },
    { name: "Fri", submissions: 66, reviews: 37 },
  ];

  const section = (title: string, children: React.ReactNode) => (
    <section className="gf-card p-5 space-y-3" aria-label={title}>
      <h2 className="font-semibold" style={{ color: "var(--text)" }}>{title}</h2>
      {children}
    </section>
  );

  return (
    <div className="gf-container py-8 space-y-6" style={{ color: "var(--text)" }}>
      {watermark && <Watermark />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--brand)" }}>UI-0 dev gallery</p>
          <h1 className="text-2xl font-bold mt-1">GradeForge UI Kit</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>Every shared component, light + dark. Switch theme, press Ctrl+K.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <LanguageSwitcher />
          <ThemeToggle />
          <button type="button" className="gf-btn-primary nudge" onClick={() => setPalette(true)}>
            Command palette <span className="icon">→</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-sm" aria-label="i18n sample">
        <span>{t("nav.home")}</span><span aria-hidden="true">·</span>
        <span>{t("nav.academics")}</span><span aria-hidden="true">·</span>
        <span>{t("auth.signIn")}</span><span aria-hidden="true">·</span>
        <span>{t("sidebar.overview")}</span><span aria-hidden="true">·</span>
        <span>{t("common.retry")}</span>
      </div>

      {section("Header + breadcrumbs + tabs", (
        <>
          <Breadcrumbs items={[{ label: "Home", onClick: () => setTab("overview") }, { label: "Student" }, { label: "Marks" }]} />
          <PageHeader title="Page title example" subtitle="Subtitle explaining this screen in one line." actions={<button type="button" className="gf-btn-primary">Primary action</button>} />
          <Tabs
            tabs={[{ key: "overview", label: "Overview" }, { key: "marks", label: "Marks" }, { key: "attendance", label: "Attendance" }]}
            active={tab}
            onChange={setTab}
          />
          <SegmentedControl
            label="Wing filter"
            options={[{ value: "all", label: "All wings" }, { value: "junior", label: "Junior (HSC)" }, { value: "ug", label: "UG" }, { value: "pg", label: "PG" }]}
            value={seg}
            onChange={setSeg}
          />
        </>
      ))}

      {section("Buttons, inputs, forms", (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" className="gf-btn-primary nudge" onClick={() => toast.show("Primary button clicked", "success")}>Primary <span className="icon">→</span></button>
            <button type="button" className="gf-btn-ghost" onClick={() => toast.show("Ghost button clicked")}>Ghost</button>
            <button type="button" className="gf-btn-primary" disabled>Disabled</button>
            <KitTooltip label="Tooltip on hover/focus"><span className="gf-btn-ghost" tabIndex={0}>Hover me</span></KitTooltip>
            <Dropdown label="More actions" button={<span className="gf-btn-ghost">Menu ▾</span>}>
              <button type="button" role="menuitem" className="block w-full text-left px-3 py-2 text-sm rounded-lg" style={{ color: "var(--text)" }}>Profile</button>
              <button type="button" role="menuitem" className="block w-full text-left px-3 py-2 text-sm rounded-lg" style={{ color: "var(--danger)" }}>Sign out</button>
            </Dropdown>
          </div>
          <div className="flex flex-wrap gap-3 items-end">
            <SearchInput value={search} onChange={setSearch} placeholder="Search subjects…" />
            <Select label="Wing" value={selectVal} onChange={setSelectVal} options={[{ value: "junior", label: "Junior (HSC)" }, { value: "ug", label: "UG" }, { value: "pg", label: "PG" }]} />
            <DatePicker label="Exam date" value={date} onChange={setDate} />
          </div>
          <div className="flex flex-wrap gap-4 items-center">
            <Checkbox label="Email verified" checked={check} onChange={setCheck} />
            <Radio label="Option A" name="demo-radio" value="a" checked={radio === "a"} onChange={setRadio} />
            <Radio label="Option B" name="demo-radio" value="b" checked={radio === "b"} onChange={setRadio} />
            <Switch label="Notifications" checked={sw} onChange={setSw} />
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium mb-1.5" style={{ color: "var(--muted)" }}>OTP (paste works)</p>
              <OtpInput value={otp} onChange={setOtp} />
              <p className="text-xs mt-1.5" style={{ color: "var(--muted)" }}>Value: {otp || "—"}</p>
            </div>
            <div>
              <p className="text-xs font-medium mb-1.5" style={{ color: "var(--muted)" }}>Password meter</p>
              <input type="password" aria-label="Demo password" className="gf-input w-full" style={{ padding: ".55rem .75rem" }} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Type to test strength" />
              <div className="mt-2"><PasswordMeter password={pw} /></div>
            </div>
          </div>
          <FileDropzone onFile={(f) => setFileName(f.name)} maxMB={10} />
          {fileName && <p className="text-xs" style={{ color: "var(--ok)" }}>Selected: {fileName}</p>}
        </div>
      ))}

      {section("Feedback: alerts, toast, loading, progress", (
        <div className="space-y-3">
          <AlertBanner tone="info" title="Information" message="This is an info banner." onClose={() => toast.show("Banner dismissed")} />
          <AlertBanner tone="success" title="Saved successfully" />
          <AlertBanner tone="warn" title="Attendance below 75%" message="This subject needs attention." />
          <AlertBanner tone="error" title="Something went wrong" message="Check your connection and retry." />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="gf-btn-ghost" onClick={() => toast.show("Saved ✓", "success")}>Success toast</button>
            <button type="button" className="gf-btn-ghost" onClick={() => toast.show("Upload failed", "error")}>Error toast</button>
            <span className="inline-flex items-center gap-2 text-sm"><Spinner /> Loading…</span>
            <LiveStatus label="Live updates on" />
          </div>
          <ProgressBar value={72} label="Attendance" />
          <div className="progress" role="progressbar" aria-valuenow={55} aria-valuemin={0} aria-valuemax={100} aria-label="Demo progress"><i style={{ width: "55%" }} /></div>
          <div className="grid md:grid-cols-3 gap-3">
            <div><p className="text-xs mb-1" style={{ color: "var(--muted)" }}>Skeleton text</p><Skeleton lines={3} /></div>
            <div><p className="text-xs mb-1" style={{ color: "var(--muted)" }}>Skeleton card</p><Skeleton variant="card" /></div>
            <div><p className="text-xs mb-1" style={{ color: "var(--muted)" }}>Skeleton chart</p><Skeleton variant="chart" /></div>
          </div>
          <Skeleton variant="table" lines={3} />
        </div>
      ))}

      {section("Data: stat/kpi cards, pills, tags, filters, pagination, table", (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Students" value={42} hint="Active" tone="primary" icon={<Icon name="students" size={18} />} />
            <StatCard label="Pending reviews" value={5} hint="Needs teacher" tone="accent" icon={<Icon name="review" size={18} />} />
            <KpiCard label="Avg attendance" value="86%" trend={{ value: "4%", up: true }} icon={<Icon name="attendance" size={18} />} />
            <KpiCard label="Flagged" value={3} trend={{ value: "2", up: false }} icon={<Icon name="alerts" size={18} />} />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <StatusPill status="present" />
            <StatusPill status="flagged" />
            <StatusPill status="failed" />
            <StatusPill status="queued" />
            <StatusPill status="processing" />
            <Tag>BCA</Tag>
            <Tag onRemove={() => toast.show("Tag removed")}> removable </Tag>
            <Avatar name="Asha Patil" />
            <Avatar name="Rahul Deshmukh" size={28} />
          </div>
          <FilterChips
            label="Wing filters"
            options={[{ value: "junior", label: "Junior (HSC)" }, { value: "ug", label: "UG" }, { value: "pg", label: "PG" }]}
            values={chips}
            onToggle={(v) => setChips((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v]))}
          />
          <DataTable
            columns={[
              { key: "name", label: "Subject", render: (r: any) => <span className="font-medium">{r.name}</span> },
              { key: "wing", label: "Wing", render: (r: any) => <StatusPill status={r.wing} label={r.wing === "junior" ? "Junior (HSC)" : r.wing.toUpperCase()} /> },
              { key: "credits", label: "Credits" },
              { key: "pct", label: "Class avg %" },
            ]}
            rows={[
              { name: "Programming in C", wing: "ug", credits: 4, pct: 78 },
              { name: "Physics", wing: "junior", credits: 4, pct: 66 },
              { name: "Advanced DBMS", wing: "pg", credits: 4, pct: 81 },
            ] as any}
            searchKey="name"
            emptyTitle="No subjects match."
          />
          <Pagination page={page} pages={4} onChange={setPage} />
        </div>
      ))}

      {section("Cards + chart (CSS-variable colors)", (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            <FeatureCard icon={<Icon name="ai" size={20} />} title="AI evaluation" desc="Rubric-based dual-run grading with reasons on every mark." />
            <FeatureCard icon={<Icon name="attendance" size={20} />} title="Attendance keys + QR" desc="Short-lived daily keys with countdowns and CSV export." />
            <FeatureCard icon={<Icon name="structure" size={20} />} title="University hierarchy" desc="Wings, departments, programmes, terms and divisions in one tree." />
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            <WingCard wing="junior" title="Junior College" desc="11th–12th annual term, percentage + class results." meta="Annual term" />
            <WingCard wing="ug" title="Undergraduate" desc="Semester programmes with credit-weighted SGPA." meta="Semester term" />
            <WingCard wing="pg" title="Postgraduate" desc="Semester programmes with SGPA and grade points." meta="Semester term" />
          </div>
          <ChartCard title="Submissions this week" subtitle="Colors come from CSS variables (brand + accent).">
            <div style={{ width: "100%", height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={chartData}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: "var(--muted)", fontSize: 12 }} />
                  <YAxis tick={{ fill: "var(--muted)", fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="submissions" fill="var(--brand)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="reviews" fill="var(--accent)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>
      ))}

      {section("Overlays + misc (countdown, heatmap, accordion, empty/error)", (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="gf-btn-primary" onClick={() => setModal(true)}>Open modal</button>
            <button type="button" className="gf-btn-ghost" onClick={() => setConfirm(true)}>Confirm dialog</button>
            <button type="button" className="gf-btn-ghost" onClick={() => setDrawer(true)}>Open drawer</button>
            <button type="button" className="gf-btn-ghost" onClick={() => setWatermark(!watermark)} aria-pressed={watermark}>Watermark {watermark ? "on" : "off"}</button>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <span className="text-sm">Countdown text: <Countdown to={new Date(galleryNow + 125000).toISOString()} /></span>
            <span className="inline-flex items-center gap-2 text-sm">Ring: <CountdownRing to={new Date(galleryNow + 90000).toISOString()} totalMs={120000} /></span>
            <span className="inline-flex items-center gap-1.5 text-sm"><Icon name="github" size={18} label="GitHub" /> <Icon name="linkedin" size={18} label="LinkedIn" /> <Icon name="x" size={16} label="X" /></span>
          </div>
          <Heatmap data={Array.from({ length: 28 }, (_, i) => ({ label: `Day ${i + 1}`, value: (i * 7) % 10 }))} />
          <Accordion items={[
            { title: "How does AI evaluation work?", content: "Submissions are parsed, embedded, graded twice against the rubric, consistency-checked, and flagged for human review when runs disagree." },
            { title: "What does the 75% attendance rule do?", content: "Students below 75% in a subject are flagged on dashboards and in alerts for teachers and HODs." },
          ]} />
          <div className="grid md:grid-cols-2 gap-3">
            <EmptyState title="Nothing here yet" hint="New items will appear here." illustration={<Icon name="subjects" size={40} />} action={<button type="button" className="gf-btn-primary">Add item</button>} />
            <ErrorState title="Could not load data" message="Server did not respond." onRetry={() => toast.show("Retried")} illustration={<Icon name="error" size={36} />} />
          </div>
        </div>
      ))}

      <Modal open={modal} title="Example modal" onClose={() => setModal(false)} footer={<button type="button" className="gf-btn-primary" onClick={() => setModal(false)}>Done</button>}>
        <p>Keyboard: Escape closes. Focus moves into the panel on open.</p>
      </Modal>
      <ConfirmDialog
        open={confirm}
        title="Publish results?"
        message="Students will see the published marks immediately."
        confirmLabel="Publish"
        onConfirm={() => { setConfirm(false); toast.show("Published (demo)", "success"); }}
        onCancel={() => setConfirm(false)}
      />
      <Drawer open={drawer} title="Example drawer" onClose={() => setDrawer(false)}>
        <p className="text-sm" style={{ color: "var(--muted)" }}>Slide-over panel content. Escape or backdrop click closes.</p>
      </Drawer>
      <CommandPalette open={palette} onClose={() => setPalette(false)} items={commands} />
      <ScrollToTop />
      {toast.node}
    </div>
  );
}
