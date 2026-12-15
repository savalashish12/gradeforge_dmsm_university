export type InstituteTab =
  | "departments"
  | "courses"
  | "years"
  | "semesters"
  | "divisions"
  | "subjects"
  | "teachers"
  | "students";

export const INSTITUTE_TABS: { key: InstituteTab; label: string }[] = [
  { key: "departments", label: "Departments" },
  { key: "courses", label: "Programmes" },
  { key: "years", label: "Academic Years" },
  { key: "semesters", label: "Terms / Semesters" },
  { key: "divisions", label: "Divisions" },
  { key: "subjects", label: "Subjects" },
  { key: "teachers", label: "Teachers" },
  { key: "students", label: "Students" },
];

export function hodNav() {
  return [
    { key: "overview", label: "Overview", group: "Main" },
    ...INSTITUTE_TABS.map((t) => ({ key: t.key as string, label: t.label, group: "Institute Setup" })),
    { key: "notifications", label: "Notifications", group: "Support" },
  ];
}
