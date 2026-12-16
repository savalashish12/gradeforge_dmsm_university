import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import NotificationBell from "../components/NotificationBell.tsx";
import { FilterChips, StatCard, WingBadge } from "../components/ui";
import { INSTITUTE_TABS, type InstituteTab } from "../lib/instituteTabs";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500";
const selectCls = `${inputCls} bg-white`;
const btnCls = "px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50";
const btnDangerCls = "px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-medium border border-red-200";

function useList(token: string, path: string) {
  return useQuery({ queryKey: [path, token], queryFn: () => api(path, token ?? ""), enabled: !!token });
}

function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
      <span>{label}</span>
      <input {...props} className={inputCls} />
    </label>
  );
}

function Sel({ label, value, onChange, children }: { label: string; value: string; onChange: React.ChangeEventHandler<HTMLSelectElement>; children: React.ReactNode }) {
  return (
    <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
      <span>{label}</span>
      <select value={value} onChange={onChange} className={selectCls}>{children}</select>
    </label>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <th className={`pb-2 text-left font-medium ${className}`}>{children}</th>;
}

function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`py-2.5 text-xs ${className}`}>{children}</td>;
}

function Empty({ msg }: { msg: string }) {
  return <p className="py-8 text-center text-gray-400 text-xs">{msg}</p>;
}

function Confirm({ onYes, label }: { onYes: () => void; label: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)} className={btnDangerCls}>{label}</button>;
  return (
    <span className="inline-flex gap-1">
      <button onClick={() => { onYes(); setOpen(false); }} className="px-2 py-1 bg-red-600 text-white rounded-lg text-xs font-medium">Yes</button>
      <button onClick={() => setOpen(false)} className={btnDangerCls}>No</button>
    </span>
  );
}

// ── Departments ────────────────────────────────────────────────────────

function Departments({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const rows = useList(token, "/institute/departments").data as any[] ?? [];
  const [editId, setEditId] = useState<string | null>(null);
  const [eName, setEName] = useState("");
  const [eCode, setECode] = useState("");

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await api("/institute/departments", token, { method: "POST", body: JSON.stringify({ name: name.trim(), code: code || null }) });
    setName(""); setCode(""); qc.invalidateQueries({ queryKey: ["/institute/departments"] });
  }
  async function update(id: string) {
    await api(`/institute/departments/${id}`, token, { method: "PUT", body: JSON.stringify({ name: eName, code: eCode || null }) });
    setEditId(null); qc.invalidateQueries({ queryKey: ["/institute/departments"] });
  }
  async function del(id: string) {
    await api(`/institute/departments/${id}`, token, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["/institute/departments"] });
  }

  return (
    <>
      <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Computer Science" />
        <Field label="Code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS" />
        <button className={btnCls}>Add</button>
      </form>
      <div className="bg-white border rounded-2xl p-4 shadow-xs">
        <table className="w-full text-xs">
          <thead><tr className="text-gray-400 border-b"><Th>Name</Th><Th>Code</Th><Th>Courses</Th><Th className="text-right">Actions</Th></tr></thead>
          <tbody>
            {rows.map((d) => editId === d.id ? (
              <tr key={d.id} className="border-b bg-blue-50">
                <Td><input className={inputCls} value={eName} onChange={(e) => setEName(e.target.value)} /></Td>
                <Td><input className={inputCls} value={eCode} onChange={(e) => setECode(e.target.value)} /></Td>
                <Td>{d.course_count}</Td>
                <Td className="text-right space-x-2">
                  <button onClick={() => update(d.id)} className="text-blue-600 underline text-xs">save</button>
                  <button onClick={() => setEditId(null)} className="text-gray-400 underline text-xs">cancel</button>
                </Td>
              </tr>
            ) : (
              <tr key={d.id} className="border-b last:border-0 hover:bg-gray-50/80">
                <Td className="font-medium text-gray-900">{d.name}</Td>
                <Td className="text-gray-500">{d.code ?? "—"}</Td>
                <Td>{d.course_count}</Td>
                <Td className="text-right space-x-2">
                  <button onClick={() => { setEditId(d.id); setEName(d.name); setECode(d.code ?? ""); }} className="text-blue-600 underline text-xs">edit</button>
                  <Confirm onYes={() => del(d.id)} label="delete" />
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <Empty msg="No departments yet." />}
      </div>
    </>
  );
}

// ── Courses ────────────────────────────────────────────────────────────

function Courses({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [depId, setDepId] = useState("");
  const [dur, setDur] = useState("3");
  const [wing, setWing] = useState("ug");
  const [termType, setTermType] = useState("semester");
  const [filterWing, setFilterWing] = useState("all");
  const [editId, setEditId] = useState<string | null>(null);
  const [e, setE] = useState<any>({});
  const rows = useList(token, "/institute/courses").data as any[] ?? [];
  const deps = useList(token, "/institute/departments").data as any[] ?? [];

  async function create(ev: FormEvent) {
    ev.preventDefault();
    if (!name.trim()) return;
    await api("/institute/courses", token, { method: "POST", body: JSON.stringify({ name: name.trim(), code: code || null, department_id: depId || null, duration_years: parseInt(dur) || 3, wing, term_type: termType }) });
    setName(""); setCode(""); setDepId(""); setDur("3"); setWing("ug"); setTermType("semester"); qc.invalidateQueries({ queryKey: ["/institute/courses"] });
  }
  async function save(id: string) {
    await api(`/institute/courses/${id}`, token, { method: "PUT", body: JSON.stringify({ name: e.name, code: e.code || null, department_id: e.department_id || null, duration_years: parseInt(e.duration_years) || 1, wing: e.wing || null, term_type: e.term_type || "semester" }) });
    setEditId(null); qc.invalidateQueries({ queryKey: ["/institute/courses"] });
  }
  async function del(id: string) { await api(`/institute/courses/${id}`, token, { method: "DELETE" }); qc.invalidateQueries({ queryKey: ["/institute/courses"] }); }
  const shown = rows.filter((c:any) => filterWing === "all" ? true : (c.wing ?? "") === filterWing);

  return (
    <>
      <div className="bg-blue-50 border border-blue-100 rounded-2xl p-3 text-xs text-blue-800">DMSM hierarchy: <b>Junior</b> = annual (11th/12th). <b>UG/PG</b> = semester-based. Set wing + term type per programme.</div>
      <div className="grid grid-cols-3 gap-3" aria-label="Programmes per wing">
        <StatCard label="Junior College" value={`${rows.filter((c: any) => c.wing === "junior").length} programme(s)`} hint="Annual term" />
        <StatCard label="Undergraduate" value={`${rows.filter((c: any) => c.wing === "ug").length} programme(s)`} hint="Semester term" />
        <StatCard label="Postgraduate" value={`${rows.filter((c: any) => c.wing === "pg").length} programme(s)`} hint="Semester term" />
      </div>
      <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
        <Field label="Programme name" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="BSc CS / MCA / HSC Science" />
        <Field label="Code" value={code} onChange={(ev) => setCode(ev.target.value)} placeholder="BSC-CS" />
        <Sel label="Department" value={depId} onChange={(ev) => setDepId(ev.target.value)}><option value="">- optional -</option>{deps.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Sel>
        <Sel label="Wing" value={wing} onChange={(ev) => { setWing(ev.target.value); setTermType(ev.target.value === "junior" ? "annual" : "semester"); }}>
          <option value="junior">Junior (11-12)</option><option value="ug">UG</option><option value="pg">PG</option>
        </Sel>
        <Sel label="Term type" value={termType} onChange={(ev) => setTermType(ev.target.value)}><option value="annual">Annual</option><option value="semester">Semester</option></Sel>
        <Field label="Years" value={dur} onChange={(ev) => setDur(ev.target.value)} placeholder="3" type="number" min={1} max={10} />
        <button className={btnCls}>Add programme</button>
      </form>
      <div className="bg-white border rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2"><div className="text-xs text-gray-500">Programmes ({shown.length})</div>
          <FilterChips
            label="Filter by wing"
            options={[
              { value: "all", label: "All wings" },
              { value: "junior", label: "Junior (HSC)" },
              { value: "ug", label: "UG" },
              { value: "pg", label: "PG" },
            ]}
            values={filterWing === "all" ? [] : [filterWing]}
            onToggle={(v) => setFilterWing(filterWing === v ? "all" : v)}
          />
        </div>
        <table className="w-full text-xs">
          <thead><tr className="text-gray-400 border-b"><Th>Programme</Th><Th>Wing</Th><Th>Term</Th><Th>Department</Th><Th>Years</Th><Th className="text-right">Actions</Th></tr></thead>
          <tbody>
            {shown.map((c:any) => editId === c.id ? (
              <tr key={c.id} className="border-b bg-blue-50">
                <Td><input className={inputCls} value={e.name||""} onChange={(x)=>setE({...e,name:x.target.value})} /></Td>
                <Td><select className={inputCls} value={e.wing||"ug"} onChange={(x)=>setE({...e,wing:x.target.value, term_type: x.target.value==="junior"?"annual":e.term_type})}><option value="junior">junior</option><option value="ug">ug</option><option value="pg">pg</option></select></Td>
                <Td><select className={inputCls} value={e.term_type||"semester"} onChange={(x)=>setE({...e,term_type:x.target.value})}><option value="annual">annual</option><option value="semester">semester</option></select></Td>
                <Td><select className={inputCls} value={e.department_id||""} onChange={(x)=>setE({...e,department_id:x.target.value})}><option value="">-</option>{deps.map((d:any)=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Td>
                <Td><input className={inputCls} style={{width:70}} value={e.duration_years ?? ""} onChange={(x)=>setE({...e,duration_years:x.target.value})} /></Td>
                <Td className="text-right space-x-2"><button onClick={()=>save(c.id)} className="text-blue-600 underline text-xs">save</button><button onClick={()=>setEditId(null)} className="text-gray-400 underline text-xs">cancel</button></Td>
              </tr>
            ) : (
              <tr key={c.id} className="border-b last:border-0 hover:bg-gray-50/80">
                <Td className="font-medium text-gray-900">{c.name} <span className="text-gray-400">{c.code ? `(${c.code})` : ""}</span></Td>
                <Td><WingBadge wing={c.wing} /></Td>
                <Td className="text-gray-600">{c.term_type ?? "semester"}</Td>
                <Td className="text-gray-500">{c.department_name ?? "-"}</Td>
                <Td className="text-gray-500">{c.duration_years ?? "-"}</Td>
                <Td className="text-right space-x-2"><button onClick={()=>{setEditId(c.id); setE({...c});}} className="text-blue-600 underline text-xs">edit</button><Confirm onYes={() => del(c.id)} label="delete" /></Td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <Empty msg="No programmes yet." />}
      </div>
    </>
  );
}



function AcademicYears({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [name, setName] = useState(""); const [current, setCurrent] = useState(false);
  const rows = useList(token, "/institute/academic-years").data as any[] ?? [];
  async function create(e: FormEvent) { e.preventDefault(); if(!name.trim()) return; await api("/institute/academic-years", token, {method:"POST", body: JSON.stringify({name:name.trim(), is_current:current})}); setName(""); setCurrent(false); qc.invalidateQueries({queryKey:["/institute/academic-years"]}); }
  async function del(id:string){ await api(`/institute/academic-years/${id}`, token,{method:"DELETE"}); qc.invalidateQueries({queryKey:["/institute/academic-years"]}); }
  async function setCur(id:string){ await api(`/institute/academic-years/${id}/set-current`, token,{method:"POST"}); qc.invalidateQueries({queryKey:["/institute/academic-years"]}); }
  return (<>
    <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
      <Field label="Academic year" value={name} onChange={e=>setName(e.target.value)} placeholder="2025-26" />
      <label className="flex items-center gap-2 text-xs text-gray-600 pb-2"><input type="checkbox" checked={current} onChange={e=>setCurrent(e.target.checked)} />Set as current</label>
      <button className={btnCls}>Add</button>
    </form>
    <div className="bg-white border rounded-2xl p-4 shadow-xs"><table className="w-full text-xs"><thead><tr className="text-gray-400 border-b"><Th>Name</Th><Th>Current</Th><Th className="text-right">Actions</Th></tr></thead>
      <tbody>{rows.map((y:any)=>(<tr key={y.id} className="border-b last:border-0"><Td className="font-medium">{y.name}</Td><Td>{y.is_current?"Yes":"-"}</Td><Td className="text-right space-x-2">{!y.is_current && <button onClick={()=>setCur(y.id)} className="text-blue-600 underline text-xs">set current</button>}<Confirm onYes={()=>del(y.id)} label="delete" /></Td></tr>))}</tbody></table>{rows.length===0 && <Empty msg="No academic years yet." />}</div>
  </>);
}

function Semesters({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [courseId,setCourseId]=useState(""); const [yearId,setYearId]=useState(""); const [name,setName]=useState(""); const [num,setNum]=useState("1");
  const [wingFilter,setWingFilter]=useState("all");
  const courses = useList(token,"/institute/courses").data as any[] ?? [];
  const years = useList(token,"/institute/academic-years").data as any[] ?? [];
  const rows = useList(token,`/institute/semesters${courseId?`?course_id=${courseId}`:""}`).data as any[] ?? [];
  const selectedCourse = courses.find((c:any)=>c.id===courseId);
  const termLabel = selectedCourse?.term_type === "annual" ? "Annual term (Year)" : "Semester";
  async function create(e:FormEvent){ e.preventDefault(); if(!courseId||!yearId||!name.trim()) return; await api("/institute/semesters",token,{method:"POST", body:JSON.stringify({academic_year_id:yearId, course_id:courseId, name:name.trim(), number:parseInt(num)||1})}); setName(""); setNum(String((parseInt(num)||1)+1)); qc.invalidateQueries({queryKey:[`/institute/semesters${courseId?`?course_id=${courseId}`:""}`]}); qc.invalidateQueries({queryKey:["/institute/semesters"]}); }
  async function del(id:string){ await api(`/institute/semesters/${id}`,token,{method:"DELETE"}); qc.invalidateQueries({queryKey:[`/institute/semesters${courseId?`?course_id=${courseId}`:""}`]}); qc.invalidateQueries({queryKey:["/institute/semesters"]}); }
  const shown = rows.filter((s:any)=> wingFilter==="all" ? true : (s.wing ?? "")===wingFilter);
  return (<>
    <div className="bg-amber-50 border border-amber-100 rounded-2xl p-3 text-xs text-amber-900">Junior wing uses <b>Annual</b> terms (e.g. 11th, 12th). UG/PG use <b>Semesters</b> (Sem 1..). Pick the programme first ? label/validation follows its term type.</div>
    <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
      <Sel label="Programme" value={courseId} onChange={e=>{setCourseId(e.target.value); const c=courses.find((x:any)=>x.id===e.target.value); if(c?.term_type==="annual") setNum("1");}}><option value="">Select programme</option>{courses.map((c:any)=><option key={c.id} value={c.id}>{c.name} ({c.wing ?? "?"}/{c.term_type ?? "semester"})</option>)}</Sel>
      <Sel label="Academic year" value={yearId} onChange={e=>setYearId(e.target.value)}><option value="">Select year</option>{years.map((y:any)=><option key={y.id} value={y.id}>{y.name}</option>)}</Sel>
      <Field label={termLabel + " name"} value={name} onChange={e=>setName(e.target.value)} placeholder={selectedCourse?.term_type==="annual"?"11th / 12th":"Sem 1"} />
      <Field label="Number" value={num} onChange={e=>setNum(e.target.value)} type="number" min={1} />
      <button className={btnCls}>Add</button>
    </form>
    <div className="bg-white border rounded-2xl p-4 shadow-xs">
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs text-gray-500">{selectedCourse ? <>Programme: <b>{selectedCourse.name}</b> ? wing <b>{selectedCourse.wing ?? "-"}</b> ? term type <b>{selectedCourse.term_type ?? "semester"}</b></> : "Showing all terms. Select a programme to filter/create."}</div>
        <Sel label="Wing filter" value={wingFilter} onChange={e=>setWingFilter(e.target.value)}><option value="all">All</option><option value="junior">Junior</option><option value="ug">UG</option><option value="pg">PG</option></Sel>
      </div>
      <table className="w-full text-xs"><thead><tr className="text-gray-400 border-b"><Th>Name</Th><Th>No.</Th><Th>Programme</Th><Th>Wing/Term</Th><Th className="text-right">Actions</Th></tr></thead>
      <tbody>{shown.map((s:any)=>(<tr key={s.id} className="border-b last:border-0"><Td className="font-medium">{s.name}</Td><Td>{s.number}</Td><Td className="text-gray-500">{s.course_name ?? courses.find((c:any)=>c.id===s.course_id)?.name ?? s.course_id}</Td><Td className="text-gray-500">{(s.wing ?? "-") + " / " + (s.term_type ?? "semester")}</Td><Td className="text-right"><Confirm onYes={()=>del(s.id)} label="delete" /></Td></tr>))}</tbody></table>
      {shown.length===0 && <Empty msg="No terms/semesters yet." />}
    </div>
  </>);
}

function Divisions({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [semId,setSemId]=useState(""); const [name,setName]=useState("");
  const sems = useList(token,"/institute/semesters").data as any[] ?? [];
  const rows = useList(token,`/institute/divisions${semId?`?semester_id=${semId}`:""}`).data as any[] ?? [];
  async function create(e:FormEvent){ e.preventDefault(); if(!semId||!name.trim()) return; await api("/institute/divisions",token,{method:"POST",body:JSON.stringify({semester_id:semId,name:name.trim()})}); setName(""); qc.invalidateQueries({queryKey:[`/institute/divisions${semId?`?semester_id=${semId}`:""}`]}); }
  async function del(id:string){ await api(`/institute/divisions/${id}`,token,{method:"DELETE"}); qc.invalidateQueries({queryKey:[`/institute/divisions${semId?`?semester_id=${semId}`:""}`]}); }
  return (<>
    <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
      <Sel label="Term/Semester" value={semId} onChange={e=>setSemId(e.target.value)}><option value="">Select term</option>{sems.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}</Sel>
      <Field label="Division" value={name} onChange={e=>setName(e.target.value)} placeholder="A / FY-A" />
      <button className={btnCls}>Add</button>
    </form>
    <div className="bg-white border rounded-2xl p-4 shadow-xs"><table className="w-full text-xs"><thead><tr className="text-gray-400 border-b"><Th>Division</Th><Th>Term/Semester</Th><Th className="text-right">Actions</Th></tr></thead>
      <tbody>{rows.map((d:any)=>(<tr key={d.id} className="border-b last:border-0"><Td className="font-medium">{d.name}</Td><Td className="text-gray-500">{sems.find((s:any)=>s.id===d.semester_id)?.name ?? "-"}</Td><Td className="text-right"><Confirm onYes={()=>del(d.id)} label="delete" /></Td></tr>))}</tbody></table>{rows.length===0 && <Empty msg="No divisions yet." />}</div>
  </>);
}

function Subjects({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [semId,setSemId]=useState(""); const [depId,setDepId]=useState(""); const [name,setName]=useState(""); const [code,setCode]=useState(""); const [credits,setCredits]=useState("4");
  const sems = useList(token,"/institute/semesters").data as any[] ?? [];
  const deps = useList(token,"/institute/departments").data as any[] ?? [];
  const rows = useList(token,`/institute/subjects${semId?`?semester_id=${semId}`:""}`).data as any[] ?? [];
  async function create(e:FormEvent){ e.preventDefault(); if(!semId||!name.trim()) return; await api("/institute/subjects",token,{method:"POST",body:JSON.stringify({semester_id:semId,department_id:depId||null,name:name.trim(),code:code||null,credits:parseInt(credits)||4})}); setName(""); setCode(""); setCredits("4"); qc.invalidateQueries({queryKey:[`/institute/subjects${semId?`?semester_id=${semId}`:""}`]}); }
  async function del(id:string){ await api(`/institute/subjects/${id}`,token,{method:"DELETE"}); qc.invalidateQueries({queryKey:[`/institute/subjects${semId?`?semester_id=${semId}`:""}`]}); }
  return (<>
    <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
      <Sel label="Term/Semester" value={semId} onChange={e=>setSemId(e.target.value)}><option value="">Select term</option>{sems.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}</Sel>
      <Sel label="Department" value={depId} onChange={e=>setDepId(e.target.value)}><option value="">- optional -</option>{deps.map((d:any)=><option key={d.id} value={d.id}>{d.name}</option>)}</Sel>
      <Field label="Subject" value={name} onChange={e=>setName(e.target.value)} placeholder="Data Structures" />
      <Field label="Code" value={code} onChange={e=>setCode(e.target.value)} placeholder="CS201" />
      <Field label="Credits" value={credits} onChange={e=>setCredits(e.target.value)} type="number" min={1} />
      <button className={btnCls}>Add</button>
    </form>
    <div className="bg-white border rounded-2xl p-4 shadow-xs"><table className="w-full text-xs"><thead><tr className="text-gray-400 border-b"><Th>Subject</Th><Th>Code</Th><Th>Credits</Th><Th>Term</Th><Th className="text-right">Actions</Th></tr></thead>
      <tbody>{rows.map((s:any)=>(<tr key={s.id} className="border-b last:border-0"><Td className="font-medium">{s.name}</Td><Td className="text-gray-500">{s.code ?? "-"}</Td><Td>{s.credits}</Td><Td className="text-gray-500">{sems.find((x:any)=>x.id===s.semester_id)?.name ?? "-"}</Td><Td className="text-right"><Confirm onYes={()=>del(s.id)} label="delete" /></Td></tr>))}</tbody></table>{rows.length===0 && <Empty msg="No subjects yet." />}</div>
  </>);
}

function TeacherMappings({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [teacherId,setTeacherId]=useState(""); const [subjectId,setSubjectId]=useState(""); const [divisionId,setDivisionId]=useState("");
  const teachers = useList(token,"/admin/users?role=teacher").data as any[] ?? [];
  const subjects = useList(token,"/institute/subjects").data as any[] ?? [];
  const divisions = useList(token,"/institute/divisions").data as any[] ?? [];
  const rows = useList(token,"/institute/teacher-subjects").data as any[] ?? [];
  async function create(e:FormEvent){ e.preventDefault(); if(!teacherId||!subjectId||!divisionId) return; await api("/institute/teacher-subjects",token,{method:"POST",body:JSON.stringify({teacher_id:teacherId,subject_id:subjectId,division_id:divisionId})}); qc.invalidateQueries({queryKey:["/institute/teacher-subjects"]}); }
  async function del(id:string){ await api(`/institute/teacher-subjects/${id}`,token,{method:"DELETE"}); qc.invalidateQueries({queryKey:["/institute/teacher-subjects"]}); }
  const tName=(id:string)=>{ const u=teachers.find((x:any)=>x.id===id); return u?.name || u?.email || id; };
  return (<>
    <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
      <Sel label="Teacher" value={teacherId} onChange={e=>setTeacherId(e.target.value)}><option value="">Select teacher</option>{teachers.map((u:any)=><option key={u.id} value={u.id}>{u.name || u.email}</option>)}</Sel>
      <Sel label="Subject" value={subjectId} onChange={e=>setSubjectId(e.target.value)}><option value="">Select subject</option>{subjects.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}</Sel>
      <Sel label="Division" value={divisionId} onChange={e=>setDivisionId(e.target.value)}><option value="">Select division</option>{divisions.map((d:any)=><option key={d.id} value={d.id}>{d.name}</option>)}</Sel>
      <button className={btnCls}>Map</button>
    </form>
    <div className="bg-white border rounded-2xl p-4 shadow-xs"><table className="w-full text-xs"><thead><tr className="text-gray-400 border-b"><Th>Teacher</Th><Th>Subject</Th><Th>Division</Th><Th className="text-right">Actions</Th></tr></thead>
      <tbody>{rows.map((r:any)=>(<tr key={r.id} className="border-b last:border-0"><Td>{tName(r.teacher_id)}</Td><Td>{subjects.find((s:any)=>s.id===r.subject_id)?.name ?? r.subject_id}</Td><Td>{divisions.find((d:any)=>d.id===r.division_id)?.name ?? r.division_id}</Td><Td className="text-right"><Confirm onYes={()=>del(r.id)} label="remove" /></Td></tr>))}</tbody></table>{rows.length===0 && <Empty msg="No teacher mappings yet." />}</div>
  </>);
}

function StudentEnrollments({ token, qc }: { token: string; qc: ReturnType<typeof useQueryClient> }) {
  const [studentId,setStudentId]=useState(""); const [divisionId,setDivisionId]=useState(""); const [yearId,setYearId]=useState(""); const [roll,setRoll]=useState("");
  const students = useList(token,"/admin/users?role=student").data as any[] ?? [];
  const divisions = useList(token,"/institute/divisions").data as any[] ?? [];
  const years = useList(token,"/institute/academic-years").data as any[] ?? [];
  const rows = useList(token,"/institute/enrollments").data as any[] ?? [];
  async function create(e:FormEvent){ e.preventDefault(); if(!studentId||!divisionId||!yearId) return; await api("/institute/enrollments",token,{method:"POST",body:JSON.stringify({student_id:studentId,division_id:divisionId,academic_year_id:yearId,roll_number:roll||null})}); setRoll(""); qc.invalidateQueries({queryKey:["/institute/enrollments"]}); }
  async function del(id:string){ await api(`/institute/enrollments/${id}`,token,{method:"DELETE"}); qc.invalidateQueries({queryKey:["/institute/enrollments"]}); }
  const sName=(id:string)=>{ const u=students.find((x:any)=>x.id===id); return u?.name || u?.email || id; };
  return (<>
    <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
      <Sel label="Student" value={studentId} onChange={e=>setStudentId(e.target.value)}><option value="">Select student</option>{students.map((u:any)=><option key={u.id} value={u.id}>{u.name || u.email}</option>)}</Sel>
      <Sel label="Division" value={divisionId} onChange={e=>setDivisionId(e.target.value)}><option value="">Select division</option>{divisions.map((d:any)=><option key={d.id} value={d.id}>{d.name}</option>)}</Sel>
      <Sel label="Academic year" value={yearId} onChange={e=>setYearId(e.target.value)}><option value="">Select year</option>{years.map((y:any)=><option key={y.id} value={y.id}>{y.name}</option>)}</Sel>
      <Field label="Roll no" value={roll} onChange={e=>setRoll(e.target.value)} placeholder="UG1-001" />
      <button className={btnCls}>Enroll</button>
    </form>
    <div className="bg-white border rounded-2xl p-4 shadow-xs"><table className="w-full text-xs"><thead><tr className="text-gray-400 border-b"><Th>Student</Th><Th>Division</Th><Th>Year</Th><Th>Roll</Th><Th className="text-right">Actions</Th></tr></thead>
      <tbody>{rows.map((r:any)=>(<tr key={r.id} className="border-b last:border-0"><Td>{sName(r.student_id)}</Td><Td>{divisions.find((d:any)=>d.id===r.division_id)?.name ?? r.division_id}</Td><Td>{years.find((y:any)=>y.id===r.academic_year_id)?.name ?? r.academic_year_id}</Td><Td>{r.roll_number ?? "-"}</Td><Td className="text-right"><Confirm onYes={()=>del(r.id)} label="remove" /></Td></tr>))}</tbody></table>{rows.length===0 && <Empty msg="No enrollments yet." />}</div>
  </>);
}

// --- Page / embedded content ---

export function InstituteContent({ tab }: { tab: InstituteTab }) {
  const { token } = useStore();
  const qc = useQueryClient();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-gray-900">{INSTITUTE_TABS.find((x) => x.key === tab)?.label ?? "Institute"}</h1>
      {tab === "departments" && <Departments token={token ?? ""} qc={qc} />}
      {tab === "courses" && <Courses token={token ?? ""} qc={qc} />}
      {tab === "years" && <AcademicYears token={token ?? ""} qc={qc} />}
      {tab === "semesters" && <Semesters token={token ?? ""} qc={qc} />}
      {tab === "divisions" && <Divisions token={token ?? ""} qc={qc} />}
      {tab === "subjects" && <Subjects token={token ?? ""} qc={qc} />}
      {tab === "teachers" && <TeacherMappings token={token ?? ""} qc={qc} />}
      {tab === "students" && <StudentEnrollments token={token ?? ""} qc={qc} />}
    </div>
  );
}

export default function InstituteManagement() {
  const { token, email, logout } = useStore();
  const [tab, setTab] = useState<InstituteTab>("departments");
  const me = useQuery({ queryKey: ["me", token], queryFn: () => api("/auth/me", token ?? ""), enabled: !!token });
  const roleLabel = (me.data as any)?.role === "admin" ? "Admin" : "HOD";
  return (
    <div className="flex h-screen text-sm bg-gray-50">
      <aside className="w-64 border-r bg-white p-4 flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">GF</div>
              <h2 className="font-bold text-gray-900">GradeForge</h2>
            </div>
            <button onClick={logout} className="text-xs text-gray-400 hover:text-red-600 underline">logout</button>
          </div>
          <p className="text-xs text-gray-500 mb-4 pb-2 border-b flex items-center justify-between">
            <span>{email} ? <span className="font-semibold text-blue-700">{roleLabel}</span></span>
            <NotificationBell token={token ?? ""} />
          </p>
          <div className="space-y-0.5">
            {INSTITUTE_TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition ${tab === t.key ? "bg-blue-50 text-blue-700 font-semibold border border-blue-200" : "text-gray-600 hover:bg-gray-100"}`}>{t.label}</button>
            ))}
          </div>
        </div>
        <div className="text-[11px] text-gray-400 pt-4 border-t">GradeForge v0.1.0 ? Institute Management</div>
      </aside>
      <main className="flex-1 overflow-y-auto p-6 space-y-5">
        <InstituteContent tab={tab} />
      </main>
    </div>
  );
}
