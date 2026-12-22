import { useEffect, useMemo, useState } from "react";
import type { FormEvent, CSSProperties } from "react";
import { supabase, configured } from "./lib/supabase";
import {
  LayoutDashboard, Users, ClipboardCheck, Package, ShoppingCart, FileBarChart,
  Settings, LogOut, Menu, Plus, Search, RefreshCw, ShieldCheck, AlertTriangle,
  Download, Archive, Save, X
} from "lucide-react";

type Role = "master_admin" | "floor_manager" | "section_supervisor";
type Profile = { id: string; full_name: string; role: Role; floor_id: string | null; section_id: string | null; active: boolean };
type Employee = { id: string; emp_code: string | null; full_name: string; phone: string | null; gender: string | null; shift: string | null; section_id: string | null; floor_id: string | null; designation: string | null; department: string | null; active: boolean };
type Floor = { id: string; name: string; sort_order?: number };
type Section = { id: string; name: string; floor_id: string | null };
type Task = { id: string; floor_id: string | null; department: string; task_text: string; shift_type: "opening" | "closing" | "both"; sort_order: number; active: boolean };
type Result = "pending" | "compliant" | "need_action" | "na";
const nav = [["Overview", LayoutDashboard], ["Employees", Users], ["Attendance", ClipboardCheck], ["Daily Checklist", ClipboardCheck], ["Stock", Package], ["Sales", ShoppingCart], ["Reports", FileBarChart], ["Settings", Settings]] as const;
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);
const btn: CSSProperties = { border: "1px solid #d8c99f", borderRadius: 9, padding: "9px 13px", background: "#fffefa", cursor: "pointer", color: "#07543f", fontWeight: 700 };
const field: CSSProperties = { width: "100%", padding: "10px 12px", border: "1px solid #dedfd4", borderRadius: 8, background: "white", color: "#18382f", accentColor: "#c6a45c" };
const panel: CSSProperties = { background: "#fffefa", border: "1px solid #e8e5da", borderRadius: 14, padding: 20, marginBottom: 16, color: "#18382f" };
const tableStyle: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 14 };

function timeMinutes(value: string) {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}
function timeFromMinutes(value: number) {
  const n = ((value % 1440) + 1440) % 1440;
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
}
function defaultGroomingDraft(employee: Employee) {
  const gender = (employee.gender || "").toLowerCase();
  const isFemale = gender === "female" || gender === "f" || gender === "ladies";
  const shiftText = (employee.shift || "").toLowerCase();
  const start = shiftText.includes("11:00") || shiftText.includes("11 am") ? "11:00" : shiftText.includes("10:30") ? "10:30" : "10:00";
  const end = isFemale ? (start === "11:00" ? "21:00" : start === "10:30" ? "20:30" : "20:00") : (start === "11:00" ? "" : start === "10:30" ? "21:30" : "21:00");
  return { hair_tied: !isFemale, shoes: false, decent_dress: false, phone_clear: false, chocolate_clear: false,
    arrival_time: start, shift_start_time: start, scheduled_leave_time: end, closing_time: "",
    attendance_status: "", half_day_approved: false, half_day_approval_note: "" };
}

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [page, setPage] = useState("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [stock, setStock] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [employeeFloorFilter, setEmployeeFloorFilter] = useState("all");
  const [employeeSectionFilter, setEmployeeSectionFilter] = useState("all");
  const [employeeDesignationFilter, setEmployeeDesignationFilter] = useState("all");
  const [attendanceFloorFilter, setAttendanceFloorFilter] = useState("all");
  const [attendanceSectionFilter, setAttendanceSectionFilter] = useState("all");
  const [attendanceDesignationFilter, setAttendanceDesignationFilter] = useState("all");
  const [attendanceDate, setAttendanceDate] = useState(todayISO());
  const [attendanceMarks, setAttendanceMarks] = useState<Record<string, "P" | "A" | "H">>({});
  const [groomingDraft, setGroomingDraft] = useState<Record<string, any>>({});
  const [stockDate, setStockDate] = useState(todayISO());
  const [salesDate, setSalesDate] = useState(todayISO());
  const [fromDate, setFromDate] = useState(todayISO());
  const [toDate, setToDate] = useState(todayISO());
  const [form, setForm] = useState<any>({});
  const [showForm, setShowForm] = useState(false);
  const [checkFloor, setCheckFloor] = useState("");
  const [checkShift, setCheckShift] = useState<"opening" | "closing">("opening");
  const [checkDepartment, setCheckDepartment] = useState("All Departments");
  const [checkResults, setCheckResults] = useState<Record<string, { result: Result; note: string }>>({});
  const [checkManager, setCheckManager] = useState("");
  const [showArchive, setShowArchive] = useState(false);
  const [reportType, setReportType] = useState("attendance");

  const today = todayISO();
  const isAdmin = profile?.role === "master_admin";
  const isSupervisor = profile?.role === "section_supervisor";
  const allowedFloors = useMemo(() => isAdmin ? floors : floors.filter(f => f.id === profile?.floor_id || (isSupervisor && employees.some(e => e.section_id === profile?.section_id && e.floor_id === f.id))), [floors, profile, isAdmin, isSupervisor, employees]);

  async function loadAll() {
    if (!supabase || !session) return;
    setBusy(true); setError("");
    try {
      const p = await supabase.from("profiles").select("*").eq("id", session.user.id).single();
      if (p.error) throw new Error(`Profile: ${p.error.message}`);
      if (!p.data?.active) throw new Error("Your account is inactive. Contact the Master Admin.");
      setProfile(p.data as Profile);
      const [e, f, s, a, g, st, sa, tl, ci] = await Promise.all([
        supabase.from("employees").select("*").order("full_name"),
        supabase.from("floors").select("*").order("sort_order"),
        supabase.from("sections").select("*").order("name"),
        supabase.from("attendance_daily").select("*").eq("work_date", attendanceDate),
        supabase.from("grooming_checks").select("*").eq("work_date", attendanceDate),
        supabase.from("stock_entries").select("*").eq("entry_date", stockDate),
        supabase.from("sales_entries").select("*").eq("entry_date", salesDate),
        supabase.from("checklist_task_library").select("*").eq("active", true).order("sort_order"),
        supabase.from("checklist_inspections").select("*").order("created_at", { ascending: false }).limit(100)
      ]);
      for (const r of [e, f, s, a, g, st, sa, tl, ci]) if (r.error) throw new Error(r.error.message);
      setEmployees((e.data || []) as Employee[]); setFloors((f.data || []) as Floor[]); setSections((s.data || []) as Section[]);
      setAttendance(a.data || []); setStock(st.data || []); setSales(sa.data || []); setTasks((tl.data || []) as Task[]); setInspections(ci.data || []);
      const marks: Record<string, "P" | "A" | "H"> = {};
      (a.data || []).forEach((r: any) => { marks[r.employee_id] = r.status; });
      setAttendanceMarks(marks);
      const attendanceStatusByEmployee: Record<string, string> = {};
      (a.data || []).forEach((r: any) => { attendanceStatusByEmployee[r.employee_id] = r.status || ""; });
      const drafts: Record<string, any> = {};
      (g.data || []).forEach((r: any) => {
        const savedItems = r.grooming_items || {};
        drafts[r.employee_id] = {
          hair_tied: !!savedItems.hair_tied,
          shoes: !!savedItems.shoes,
          decent_dress: !!savedItems.decent_dress,
          phone_clear: !!(savedItems.phone_not_used ?? savedItems.phone_clear),
          chocolate_clear: !!(savedItems.no_chocolate ?? savedItems.chocolate_clear),
          arrival_time: r.arrival_time || "", shift_start_time: r.shift_start_time || "",
          scheduled_leave_time: r.scheduled_leave_time || "", closing_time: r.closing_time || "",
          attendance_status: attendanceStatusByEmployee[r.employee_id] || r.attendance_status || "",
          half_day_approved: !!r.half_day_approved,
          half_day_approval_note: r.half_day_approval_note || ""
        };
      });
      setGroomingDraft(drafts);
      if (!checkFloor && p.data.floor_id) setCheckFloor(p.data.floor_id);
      if (!checkManager) setCheckManager(p.data.full_name || session.user.email || "");
    } catch (err: any) { setError(err.message || "Unable to load data."); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!configured || !supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => { if (session) loadAll(); }, [session, attendanceDate, stockDate, salesDate]);

  const activeEmployees = useMemo(() => employees.filter(e => e.active).filter(e => (e.full_name + " " + (e.emp_code || "") + " " + (e.phone || "")).toLowerCase().includes(search.toLowerCase())), [employees, search]);
  const designationOptions = useMemo(() => Array.from(new Set(employees.filter(e => e.active).map(e => (e.designation || "").trim()).filter(Boolean))).sort(), [employees]);
  const employeeFilteredEmployees = useMemo(() => activeEmployees.filter(e =>
    (employeeFloorFilter === "all" || (employeeFloorFilter === "unassigned" ? !e.floor_id : e.floor_id === employeeFloorFilter)) &&
    (employeeSectionFilter === "all" || (employeeSectionFilter === "unassigned" ? !e.section_id : e.section_id === employeeSectionFilter)) &&
    (employeeDesignationFilter === "all" || (employeeDesignationFilter === "unassigned" ? !(e.designation || "").trim() : (e.designation || "").trim() === employeeDesignationFilter))
  ), [activeEmployees, employeeFloorFilter, employeeSectionFilter, employeeDesignationFilter]);
  const attendanceFilteredEmployees = useMemo(() => activeEmployees.filter(e =>
    (attendanceFloorFilter === "all" || (attendanceFloorFilter === "unassigned" ? !e.floor_id : e.floor_id === attendanceFloorFilter)) &&
    (attendanceSectionFilter === "all" || (attendanceSectionFilter === "unassigned" ? !e.section_id : e.section_id === attendanceSectionFilter)) &&
    (attendanceDesignationFilter === "all" || (attendanceDesignationFilter === "unassigned" ? !(e.designation || "").trim() : (e.designation || "").trim() === attendanceDesignationFilter))
  ), [activeEmployees, attendanceFloorFilter, attendanceSectionFilter, attendanceDesignationFilter]);
  const attendancePresent = Object.values(attendanceMarks).filter(x => x === "P").length;
  const attendanceAbsent = Object.values(attendanceMarks).filter(x => x === "A").length;
  const attendanceHalfDay = Object.values(attendanceMarks).filter(x => x === "H").length;
  const totalSales = sales.reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const totalStock = stock.reduce((sum, x) => sum + Number(x.stock_value || 0), 0);
  const floorName = (id: string | null) => floors.find(x => x.id === id)?.name || "Unassigned";
  const sectionName = (id: string | null) => sections.find(x => x.id === id)?.name || "Unassigned";

  async function signIn(e: FormEvent) { e.preventDefault(); if (!supabase) return; setBusy(true); setError(""); const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) setError(error.message); setBusy(false); }
  async function sendPasswordReset(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    if (!email.trim()) { setError("Enter your registered email address first."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      if (error) throw error;
      setNotice("Password reset email requested. Check your inbox and spam folder, then open the reset link on this device.");
    } catch (err: any) { setError(err.message || "Could not send the password reset email."); }
    finally { setBusy(false); }
  }
  async function saveNewPassword(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    if (newPassword.length < 8) { setError("Use at least 8 characters for your new password."); return; }
    if (newPassword !== confirmPassword) { setError("The passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setRecoveryMode(false); setNewPassword(""); setConfirmPassword(""); setPassword("");
      setNotice("Your password has been updated. You can now continue to the application.");
    } catch (err: any) { setError(err.message || "Could not update the password."); }
    finally { setBusy(false); }
  }
  async function signOut() { await supabase?.auth.signOut(); setSession(null); setProfile(null); }
  function exportCsv(filename: string, rows: any[]) {
    if (!rows.length) { setNotice("There are no records to export for this selection."); return; }
    const keys = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
    const csv = [keys.join(","), ...rows.map(r => keys.map(k => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
  }
  function updateGroomingDraft(employee: Employee, patch: Record<string, any>) {
    setGroomingDraft(v => ({ ...v, [employee.id]: { ...defaultGroomingDraft(employee), ...(v[employee.id] || {}), ...patch } }));
  }

  async function saveAllGroomingAndAttendance() {
    if (!supabase || !session || !profile) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const attendancePayload: any[] = [];
      const groomingPayload: any[] = [];
      const validationErrors: string[] = [];
      let selectedCount = 0;

      for (const employee of attendanceFilteredEmployees) {
        const draft = { ...defaultGroomingDraft(employee), ...(groomingDraft[employee.id] || {}) };
        const status = draft.attendance_status || "";
        if (!status) continue;
        selectedCount++;

        if (status === "A") {
          attendancePayload.push({
            employee_id: employee.id, work_date: attendanceDate, status: "A",
            marked_by: session.user.id,
            note: "Absent marked by supervisor/floor-in-charge."
          });
          continue;
        }

        const isFemale = ["female", "f", "ladies"].includes((employee.gender || "").toLowerCase());
        const items = {
          ...(isFemale ? { hair_tied: !!draft.hair_tied } : {}),
          shoes: !!draft.shoes,
          decent_dress: !!draft.decent_dress,
          phone_not_used: !!draft.phone_clear,
          no_chocolate: !!draft.chocolate_clear
        };
        const missing = Object.entries(items).filter(([, passed]) => !passed).map(([key]) => ({
          hair_tied: "Hair tied", shoes: "Shoes", decent_dress: "Decent dress",
          phone_not_used: "No phone", no_chocolate: "No chocolate"
        } as Record<string, string>)[key] || key);
        if (missing.length) {
          validationErrors.push(`${employee.full_name}: ${missing.join(", ")}`);
          continue;
        }
        if (status === "H" && !draft.half_day_approved) {
          validationErrors.push(`${employee.full_name}: Half Day needs supervisor approval`);
          continue;
        }
        if (!draft.arrival_time || !draft.shift_start_time) {
          validationErrors.push(`${employee.full_name}: enter arrival time and shift start`);
          continue;
        }

        const isMaleEleven = !isFemale && draft.shift_start_time === "11:00";
        const scheduledLeave = status === "H"
          ? (isFemale ? "15:40" : "16:10")
          : (isMaleEleven ? draft.closing_time : draft.scheduled_leave_time);
        if (!scheduledLeave) {
          validationErrors.push(`${employee.full_name}: enter ${isMaleEleven ? "today's closing time" : "scheduled leaving time"}`);
          continue;
        }
        const startMins = timeMinutes(draft.shift_start_time);
        const arrivalMins = timeMinutes(draft.arrival_time);
        const leaveMins = timeMinutes(scheduledLeave);
        if (startMins === null || arrivalMins === null || leaveMins === null) {
          validationErrors.push(`${employee.full_name}: enter valid arrival and leaving times`);
          continue;
        }
        const lateMinutes = Math.max(0, arrivalMins - startMins);
        const expectedLeave = timeFromMinutes(leaveMins + lateMinutes);

        groomingPayload.push({
          employee_id: employee.id, work_date: attendanceDate, gender: employee.gender || "",
          grooming_items: items, grooming_passed: true,
          arrival_time: draft.arrival_time, shift_start_time: draft.shift_start_time,
          scheduled_leave_time: scheduledLeave, expected_leave_time: expectedLeave,
          closing_time: isMaleEleven ? draft.closing_time : null,
          attendance_status: status,
          half_day_approved: status === "H" && !!draft.half_day_approved,
          half_day_approved_by: status === "H" && draft.half_day_approved ? session.user.id : null,
          half_day_approval_note: draft.half_day_approval_note || null,
          checked_by: session.user.id, updated_at: new Date().toISOString()
        });
        attendancePayload.push({
          employee_id: employee.id, work_date: attendanceDate,
          status: status === "H" ? "H" : "P", marked_by: session.user.id,
          note: status === "H"
            ? (draft.half_day_approval_note || "Half Day approved by supervisor/floor-in-charge")
            : `Grooming cleared. Expected leaving time ${expectedLeave}.`
        });
      }

      if (!selectedCount) {
        setError("No attendance statuses are selected. Select Present, Absent or Half Day for the employees you want to save.");
        return;
      }
      if (validationErrors.length) {
        setError(`Please correct these employees before saving. No records were saved:\n${validationErrors.slice(0, 12).join("\n")}${validationErrors.length > 12 ? `\n…and ${validationErrors.length - 12} more.` : ""}`);
        return;
      }

      if (groomingPayload.length) {
        const { error: groomingError } = await supabase.from("grooming_checks").upsert(groomingPayload, { onConflict: "employee_id,work_date" });
        if (groomingError) throw groomingError;
      }
      const { error: attendanceError } = await supabase.from("attendance_daily").upsert(attendancePayload, { onConflict: "employee_id,work_date" });
      if (attendanceError) throw attendanceError;

      setNotice(`Successfully saved attendance for ${attendancePayload.length} employee(s), including ${groomingPayload.length} grooming check(s).`);
      await loadAll();
    } catch (err: any) {
      setError(err.message || "Could not save all attendance records.");
    } finally {
      setBusy(false);
    }
  }

  async function addStockOrSales(e: FormEvent, table: "stock_entries" | "sales_entries") {
    e.preventDefault(); if (!supabase) return; setBusy(true); setError("");
    try {
      const payload = { ...form, entry_date: form.entry_date || (table === "stock_entries" ? stockDate : salesDate), created_by: session.user.id };
      delete payload.id;
      const { error } = await supabase.from(table).insert(payload);
      if (error) throw error;
      setShowForm(false); setForm({}); setNotice("Entry saved successfully."); await loadAll();
    } catch (e: any) { setError(e.message || "Unable to save entry."); }
    finally { setBusy(false); }
  }
  async function addTask(e: FormEvent) {
    e.preventDefault(); if (!supabase) return; setBusy(true); setError("");
    try {
      const { error } = await supabase.from("checklist_task_library").insert({ floor_id: form.floor_id || null, department: form.department, task_text: form.task_text, shift_type: form.shift_type || "both", sort_order: Number(form.sort_order || 0), created_by: session.user.id });
      if (error) throw error; setShowForm(false); setForm({}); setNotice("Checklist task added to the task library."); await loadAll();
    } catch (e: any) { setError(e.message || "Unable to add task."); }
    finally { setBusy(false); }
  }
  const checklistTasks = useMemo(() => tasks.filter(t => (!t.floor_id || t.floor_id === checkFloor) && (t.shift_type === "both" || t.shift_type === checkShift)), [tasks, checkFloor, checkShift]);
  const departments = useMemo(() => ["All Departments", ...Array.from(new Set(checklistTasks.map(t => t.department))).sort()], [checklistTasks]);
  const visibleChecklistTasks = checklistTasks.filter(t => checkDepartment === "All Departments" || t.department === checkDepartment);
  const checkCount = (result: Result) => checklistTasks.filter(t => (checkResults[t.id]?.result || "pending") === result).length;
  const checkDone = checklistTasks.filter(t => ["compliant", "need_action", "na"].includes(checkResults[t.id]?.result || "pending")).length;
  const checkScore = checklistTasks.length ? Math.round((checkCount("compliant") / Math.max(1, checklistTasks.length - checkCount("na"))) * 100) : 0;

  async function submitChecklist() {
    if (!supabase || !profile) return;
    if (!checkFloor) { setError("Choose a floor before starting the checklist."); return; }
    if (!checklistTasks.length) { setError("No SOP tasks are configured for this floor and shift. Master Admin must add the official tasks in Settings → Checklist Task Library."); return; }
    if (checkDone !== checklistTasks.length) { setError(`Complete every task first. ${checklistTasks.length - checkDone} task(s) are still pending.`); return; }
    if (!window.confirm("Submit this checklist as an official archived report? Submitted reports are retained in Saved Reports.")) return;
    setBusy(true); setError("");
    try {
      const totals = { total_tasks: checklistTasks.length, compliant_count: checkCount("compliant"), action_count: checkCount("need_action"), na_count: checkCount("na") };
      const { data: insp, error: ie } = await supabase.from("checklist_inspections").insert({ floor_id: checkFloor, section_id: profile.section_id, shift_type: checkShift, work_date: today, manager_name: checkManager || profile.full_name, status: "submitted", ...totals, compliance_score: checkScore, declaration: true, submitted_at: new Date().toISOString(), created_by: session.user.id }).select().single();
      if (ie) throw ie;
      const rows = checklistTasks.map(t => ({ inspection_id: insp.id, task_library_id: t.id, department: t.department, task_text: t.task_text, result: checkResults[t.id]?.result || "pending", note: checkResults[t.id]?.note || "", sort_order: t.sort_order }));
      const { error: itemError } = await supabase.from("checklist_inspection_items").insert(rows);
      if (itemError) { await supabase.from("checklist_inspections").delete().eq("id", insp.id); throw itemError; }
      setCheckResults({}); setShowArchive(true); setNotice("Checklist submitted and archived successfully."); await loadAll();
    } catch (e: any) { setError(e.message || "Checklist submission failed."); }
    finally { setBusy(false); }
  }
  async function loadInspection(id: string) {
    if (!supabase) return; setBusy(true); setError("");
    try {
      const { data, error } = await supabase.from("checklist_inspection_items").select("*").eq("inspection_id", id).order("sort_order");
      if (error) throw error;
      const next: Record<string, { result: Result; note: string }> = {};
      (data || []).forEach((x: any) => { next[x.task_library_id || x.id] = { result: x.result, note: x.note || "" }; });
      setCheckResults(next); setShowArchive(false); setPage("Daily Checklist");
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function loadReports() {
    if (!supabase) return [];
    const table = reportType === "attendance" ? "attendance_daily" : reportType === "stock" ? "stock_entries" : reportType === "sales" ? "sales_entries" : "checklist_inspections";
    const dateCol = reportType === "attendance" ? "work_date" : reportType === "checklist" ? "work_date" : "entry_date";
    const { data, error } = await supabase.from(table).select("*").gte(dateCol, fromDate).lte(dateCol, toDate).order(dateCol, { ascending: false });
    if (error) throw error; return data || [];
  }

  if (!configured || !supabase) return <main className="setup"><div className="login-card"><div className="brand">BSC</div><p className="eyebrow">TEXTILES MALL · SHIVAMOGGA</p><h1>Mall Management</h1><div className="notice">Supabase configuration is missing. Check the .env file in the project root.</div></div></main>;
  if (recoveryMode) return <main className="setup"><form className="login-card" onSubmit={saveNewPassword}><div className="brand">BSC</div><p className="eyebrow">TEXTILES MALL · SHIVAMOGGA</p><h1>Set a New Password</h1><p className="muted">Choose a new password for your Master Admin account.</p><label>New password<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={8} required /></label><label>Confirm new password<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength={8} required /></label>{error && <p className="error">{error}</p>}<button className="primary full" disabled={busy}>{busy ? "Updating…" : "Update password"}</button></form></main>;
  if (!session) return <main className="setup"><form className="login-card" onSubmit={forgotMode ? sendPasswordReset : signIn}><div className="brand">BSC</div><p className="eyebrow">TEXTILES MALL · SHIVAMOGGA</p><h1>Mall Management</h1><p className="muted">{forgotMode ? "Reset your account password" : "Secure workspace for your team"}</p><label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>{!forgotMode && <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>}{error && <p className="error">{error}</p>}{notice && <p className="notice">{notice}</p>}<button className="primary full" disabled={busy}>{busy ? (forgotMode ? "Sending…" : "Signing in…") : (forgotMode ? "Send reset link" : "Sign in")}</button><button type="button" className="secondary full" style={{ marginTop: 10 }} onClick={() => { setForgotMode(!forgotMode); setError(""); setNotice(""); }}>{forgotMode ? "Back to Sign in" : "Forgot Password?"}</button>{!forgotMode && <p className="foot">Access is controlled by your assigned role, floor and section.</p>}</form></main>;

  return <div className="app">
    <aside className={`sidebar ${mobileNav ? "open" : ""}`}><div className="sidebrand"><span className="brand small">BSC</span><div><b>BSC Textiles</b><small>Mall Management</small></div></div><nav>{nav.map(([name, Icon]) => <button key={name} className={page === name ? "active" : ""} onClick={() => { setPage(name); setMobileNav(false); }}><Icon size={18} />{name}</button>)}</nav><div className="sidebottom"><span className="role"><ShieldCheck size={15} />{profile?.role?.replaceAll("_", " ") || "Loading role"}</span><button onClick={signOut}><LogOut size={17} />Sign out</button></div></aside>
    <main className="main"><header><button className="mobile-menu" onClick={() => setMobileNav(!mobileNav)}><Menu /></button><div><span className="eyebrow">BSC TEXTILES MALL</span><h2>{page}</h2></div><div className="user"><span>{profile?.full_name || session.user.email}</span><button className="icon-btn" onClick={loadAll}><RefreshCw size={17} /></button></div></header>
      {error && <div className="alert"><AlertTriangle size={17} />{error}<button onClick={() => setError("")}>×</button></div>}
      {notice && <div style={{ ...panel, padding: 12, borderColor: "#a8d9bd", color: "#17633b" }}>{notice}<button style={{ ...btn, float: "right", padding: "2px 8px" }} onClick={() => setNotice("")}>×</button></div>}
      {page === "Overview" && <><section className="welcome"><div><p className="eyebrow">LIVE OPERATIONS</p><h1>Good day, {profile?.full_name?.split(" ")[0] || "Team"}.</h1><p className="muted">Today's operational snapshot · {today}</p></div><span className="role"><ShieldCheck size={16} />{profile?.role?.replaceAll("_", " ")}</span></section><section className="stats"><Stat title="Active Employees" value={employees.filter(x => x.active).length.toString()} hint="Employee master" /><Stat title="Attendance Today" value={attendance.filter(x => x.work_date === today).length.toString()} hint="Grooming-linked attendance" /><Stat title="Today's Sales" value={money(totalSales)} hint="Sales entries" /><Stat title="Today's Stock Value" value={money(totalStock)} hint="Stock entries" /></section><section className="panel"><h3>Quick actions</h3><p className="muted">Select an operational module.</p><div className="quick">{["Employees", "Attendance", "Daily Checklist", "Stock", "Sales", "Reports"].map(x => <button key={x} onClick={() => setPage(x)}>{x}<span>→</span></button>)}</div></section></>}

      {page === "Employees" && <section className="panel"><div className="panel-head"><div><h3>Employee master</h3><p className="muted">{employeeFilteredEmployees.length} of {activeEmployees.length} active employees shown within your assigned access.</p></div></div><div className="search"><Search size={17} /><input placeholder="Search name, employee code or phone" value={search} onChange={e => setSearch(e.target.value)} /></div><div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "12px 0 16px" }}><label style={{ minWidth: 190, flex: "1 1 190px" }}>Filter by Floor<select style={field} value={employeeFloorFilter} onChange={e => setEmployeeFloorFilter(e.target.value)}><option value="all">All Floors</option><option value="unassigned">Unassigned Floor</option>{floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label><label style={{ minWidth: 190, flex: "1 1 190px" }}>Filter by Section<select style={field} value={employeeSectionFilter} onChange={e => setEmployeeSectionFilter(e.target.value)}><option value="all">All Sections</option><option value="unassigned">Unassigned Section</option>{sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label style={{ minWidth: 190, flex: "1 1 190px" }}>Filter by Designation<select style={field} value={employeeDesignationFilter} onChange={e => setEmployeeDesignationFilter(e.target.value)}><option value="all">All Designations</option><option value="unassigned">Unassigned Designation</option>{designationOptions.map(d => <option key={d} value={d}>{d}</option>)}</select></label><button style={{ ...btn, alignSelf: "end" }} onClick={() => { setEmployeeFloorFilter("all"); setEmployeeSectionFilter("all"); setEmployeeDesignationFilter("all"); setSearch(""); }}>Clear filters</button></div><div className="table-wrap"><table><thead><tr>{["Employee ID", "Name", "Phone", "Floor", "Section", "Designation", "Status"].map(x => <th key={x}>{x}</th>)}</tr></thead><tbody>{employeeFilteredEmployees.map(e => <tr key={e.id}><td>{e.emp_code || "—"}</td><td><b>{e.full_name}</b></td><td>{e.phone || "—"}</td><td>{floorName(e.floor_id)}</td><td>{sectionName(e.section_id)}</td><td>{e.designation || "—"}</td><td>{e.active ? "Active" : "Inactive"}</td></tr>)}</tbody></table>{!employeeFilteredEmployees.length && <p className="empty">No employees match the selected search and filters.</p>}</div></section>}

      {page === "Attendance" && <section style={panel}>
        <div className="panel-head"><div><h3>Employee Grooming &amp; Attendance</h3><p className="muted">Complete grooming checks for each employee. Attendance is updated automatically only when all required checks pass. Half Day requires supervisor confirmation.</p></div></div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", margin: "10px 0 18px" }}>
          <label>Date <input style={{ ...field, width: 180 }} type="date" value={attendanceDate} onChange={e => setAttendanceDate(e.target.value)} /></label>
          <div style={{ alignSelf: "end" }}>Present: <b style={{ color: "#17824b" }}>{attendancePresent}</b> &nbsp; Absent: <b style={{ color: "#bd3d3d" }}>{attendanceAbsent}</b> &nbsp; Half Day: <b style={{ color: "#a36b12" }}>{attendanceHalfDay}</b> &nbsp; Not marked: <b>{Math.max(0, activeEmployees.length - attendancePresent - attendanceAbsent - attendanceHalfDay)}</b></div>
        </div>
        <div className="search"><Search size={17} /><input placeholder="Search employee name or ID" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "12px 0 16px" }}>
          <label style={{ minWidth: 190, flex: "1 1 190px" }}>Filter by Floor<select style={field} value={attendanceFloorFilter} onChange={e => setAttendanceFloorFilter(e.target.value)}><option value="all">All Floors</option><option value="unassigned">Unassigned Floor</option>{floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <label style={{ minWidth: 190, flex: "1 1 190px" }}>Filter by Section<select style={field} value={attendanceSectionFilter} onChange={e => setAttendanceSectionFilter(e.target.value)}><option value="all">All Sections</option><option value="unassigned">Unassigned Section</option>{sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label style={{ minWidth: 190, flex: "1 1 190px" }}>Filter by Designation<select style={field} value={attendanceDesignationFilter} onChange={e => setAttendanceDesignationFilter(e.target.value)}><option value="all">All Designations</option><option value="unassigned">Unassigned Designation</option>{designationOptions.map(d => <option key={d} value={d}>{d}</option>)}</select></label>
          <button style={{ ...btn, alignSelf: "end" }} onClick={() => { setAttendanceFloorFilter("all"); setAttendanceSectionFilter("all"); setAttendanceDesignationFilter("all"); setSearch(""); }}>Clear filters</button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", margin: "12px 0" }}><p className="muted" style={{ margin: 0 }}>One save applies to all selected attendance statuses in the employee list below. Employees left as Not marked are skipped.</p><button className="primary" disabled={busy || attendanceFilteredEmployees.length === 0} onClick={saveAllGroomingAndAttendance}><Save size={15}/> {busy ? "Saving…" : "Save All Attendance"}</button></div><div className="table-wrap"><table><thead><tr><th>Employee</th><th>Gender / Shift</th><th>Arrival</th><th>Shift start</th><th>Scheduled leave / Closing</th><th>Grooming checklist</th><th>Attendance</th></tr></thead><tbody>
          {attendanceFilteredEmployees.map(e => {
            const d = { ...defaultGroomingDraft(e), ...(groomingDraft[e.id] || {}) };
            const female = ["female", "f", "ladies"].includes((e.gender || "").toLowerCase());
            const elevenMale = !female && d.shift_start_time === "11:00";
            const checks = [ ...(female ? [{ key: "hair_tied", label: "Hair tied" }] : []), { key: "shoes", label: "Shoes" }, { key: "decent_dress", label: "Decent dress" }, { key: "phone_clear", label: "No phone" }, { key: "chocolate_clear", label: "No chocolate" } ];
            const existing = attendance.find(a => a.employee_id === e.id);
            const selectedAttendanceStatus = d.attendance_status || existing?.status || "";
            return <tr key={e.id}>
              <td><b>{e.full_name}</b><br/><small>{e.emp_code || "—"} · {floorName(e.floor_id)} / {sectionName(e.section_id)}</small><br/><small>Current attendance: {existing?.status === "P" ? "Present" : existing?.status === "A" ? "Absent" : existing?.status === "H" ? "Half Day" : "Not marked"}</small></td>
              <td>{e.gender || "Not set"}<br/><small>{e.shift || "Shift not set"}</small></td>
              <td><input style={{ ...field, minWidth: 105 }} type="time" value={d.arrival_time || ""} onChange={ev => updateGroomingDraft(e, { arrival_time: ev.target.value })}/></td>
              <td><select style={{ ...field, minWidth: 105 }} value={d.shift_start_time || "10:00"} onChange={ev => { const v = ev.target.value; const end = female ? (v === "10:00" ? "20:00" : v === "10:30" ? "20:30" : "21:00") : (v === "10:00" ? "21:00" : v === "10:30" ? "21:30" : ""); updateGroomingDraft(e, { shift_start_time: v, scheduled_leave_time: end }); }}><option value="10:00">10:00 AM</option><option value="10:30">10:30 AM</option><option value="11:00">11:00 AM</option></select></td>
              <td>{elevenMale ? <label>Today's closing<input style={{ ...field, minWidth: 110 }} type="time" value={d.closing_time || ""} onChange={ev => updateGroomingDraft(e, { closing_time: ev.target.value })}/></label> : <input style={{ ...field, minWidth: 110 }} type="time" value={d.scheduled_leave_time || ""} onChange={ev => updateGroomingDraft(e, { scheduled_leave_time: ev.target.value })}/>}</td>
              <td><div style={{ display: "grid", gap: 5 }}>{checks.map(c => <label key={c.key} style={{ display: "flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}><input type="checkbox" checked={!!d[c.key]} onChange={ev => updateGroomingDraft(e, { [c.key]: ev.target.checked })}/><small>{c.label}</small></label>)}</div></td>
              <td><select style={{ ...field, minWidth: 105 }} value={selectedAttendanceStatus} onChange={ev => updateGroomingDraft(e, { attendance_status: ev.target.value, half_day_approved: ev.target.value === "H" ? !!d.half_day_approved : false })}><option value="">Not marked</option><option value="P">Present</option><option value="A">Absent</option><option value="H">Half Day</option></select>{selectedAttendanceStatus === "H" && <label style={{ display: "flex", gap: 5, marginTop: 6, alignItems: "center" }}><input type="checkbox" checked={!!d.half_day_approved} onChange={ev => updateGroomingDraft(e, { half_day_approved: ev.target.checked })}/><small>Supervisor approved</small></label>}{selectedAttendanceStatus === "H" && <><small>{female ? "Half-day scheduled leave: 3:40 PM" : "Half-day scheduled leave: 4:10 PM"}</small><input style={{ ...field, marginTop: 5, minWidth: 130 }} placeholder="Approval note" value={d.half_day_approval_note || ""} onChange={ev => updateGroomingDraft(e, { half_day_approval_note: ev.target.value })}/></>}</td>
            </tr>;
          })}
        </tbody></table>{!attendanceFilteredEmployees.length && <p className="empty">No active employees match the selected search and filters.</p>}</div>
        <p className="muted" style={{ marginTop: 12 }}>Late arrival is added minute-for-minute to the scheduled leaving time. For Gents on the 11:00 AM shift, enter the actual closing time for the day.</p>
      </section>}

      {page === "Daily Checklist" && <><section style={panel}><div className="panel-head"><div><h3>{showArchive ? "Saved & Archived Checklist Reports" : "Daily Floor Audit Checklist"}</h3><p className="muted">Morning Opening SOP / Night Closing SOP · Task results and notes are saved in the official report.</p></div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button style={btn} onClick={() => { setShowArchive(!showArchive); }}>{showArchive ? "Back to Active Audit" : <><Archive size={15} /> Saved Reports</>}</button>{isAdmin && <button className="primary" onClick={() => { setForm({ department: "General", shift_type: "both", sort_order: tasks.length + 1 }); setShowForm(true); }}><Plus size={15} /> Add SOP Task</button>}</div></div>
        {!showArchive ? <><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginBottom: 16 }}><label>Assigned Floor<select style={field} value={checkFloor} disabled={!isAdmin} onChange={e => { setCheckFloor(e.target.value); setCheckResults({}); }}><option value="">Choose floor</option>{allowedFloors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label><label>Shift SOP<select style={field} value={checkShift} onChange={e => { setCheckShift(e.target.value as any); setCheckResults({}); }}><option value="opening">☀ Morning Opening SOP</option><option value="closing">☾ Night Closing SOP</option></select></label><label>Floor Manager<input style={field} value={checkManager} onChange={e => setCheckManager(e.target.value)} /></label><label>Audit Date<input style={field} type="date" value={today} readOnly /></label></div><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 10, marginBottom: 12 }}><Metric label="Total Tasks" value={`${checkDone} / ${checklistTasks.length}`} /><Metric label="Compliant" value={String(checkCount("compliant"))} /><Metric label="Need Action" value={String(checkCount("need_action"))} /><Metric label="Compliance Score" value={`${checkScore}%`} /></div><div style={{ background: "#edf1f5", height: 9, borderRadius: 20, overflow: "hidden", marginBottom: 14 }}><div style={{ width: `${checklistTasks.length ? checkDone / checklistTasks.length * 100 : 0}%`, background: "#198754", height: "100%" }} /></div><div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 14 }}><button style={btn} onClick={() => setCheckDepartment("All Departments")}>All Departments</button>{departments.filter(x => x !== "All Departments").map(d => <button key={d} style={{ ...btn, background: checkDepartment === d ? "#c6a45c" : "white", color: checkDepartment === d ? "#18382f" : "#07543f" }} onClick={() => setCheckDepartment(d)}>{d}</button>)}</div><div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}><button style={btn} onClick={() => setCheckResults(v => { const n = { ...v }; checklistTasks.forEach(t => n[t.id] = { result: "compliant", note: n[t.id]?.note || "" }); return n; })}>Fill Rest Compliant</button><button style={btn} onClick={() => setCheckResults({})}>Reset current answers</button><button style={btn} onClick={() => setCheckDepartment("All Departments")}>Show All Departments</button></div>
        {visibleChecklistTasks.map((t, i) => <div key={t.id} style={{ border: "1px solid #e3e9ef", borderRadius: 10, padding: 13, marginBottom: 9 }}><div style={{ display: "flex", gap: 10, alignItems: "start" }}><b style={{ color: "#8d1e36" }}>{i + 1}.</b><div style={{ flex: 1 }}><b>{t.department}</b><div style={{ margin: "5px 0 10px" }}>{t.task_text}</div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{(["compliant", "need_action", "na"] as Result[]).map(r => <button key={r} style={{ ...btn, background: (checkResults[t.id]?.result || "pending") === r ? (r === "compliant" ? "#e2f5e9" : r === "need_action" ? "#fff1df" : "#edf1f5") : "white", borderColor: (checkResults[t.id]?.result || "pending") === r ? "#8fa6b9" : "#dbe3ec" }} onClick={() => setCheckResults(v => ({ ...v, [t.id]: { result: r, note: v[t.id]?.note || "" } }))}>{r === "compliant" ? "✓ Compliant" : r === "need_action" ? "⚠ Need Action" : "— N/A"}</button>)}</div>{checkResults[t.id]?.result === "need_action" && <textarea style={{ ...field, marginTop: 9 }} placeholder="Add observation / action required" value={checkResults[t.id]?.note || ""} onChange={e => setCheckResults(v => ({ ...v, [t.id]: { result: v[t.id]?.result || "need_action", note: e.target.value } }))} />}</div></div></div>)}
        {!checklistTasks.length && <div className="empty">No official SOP tasks have been added for this floor/shift yet. Master Admin: use “Add SOP Task” to enter the approved task wording from your reference checklist.</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}><button className="primary" disabled={busy || !checklistTasks.length} onClick={submitChecklist}>Submit Checklist &amp; Archive Report</button></div></> : <><div className="search"><Search size={16} /><input placeholder="Search reports by manager or floor" value={search} onChange={e => setSearch(e.target.value)} /></div><div className="table-wrap"><table><thead><tr><th>Report ID</th><th>Date</th><th>Floor</th><th>Shift</th><th>Manager</th><th>Score</th><th>Actions</th></tr></thead><tbody>{inspections.filter(r => `${r.manager_name} ${floorName(r.floor_id)}`.toLowerCase().includes(search.toLowerCase())).map(r => <tr key={r.id}><td>{r.id.slice(0, 12).toUpperCase()}</td><td>{r.work_date}</td><td>{floorName(r.floor_id)}</td><td>{r.shift_type}</td><td>{r.manager_name}</td><td>{r.compliance_score}%</td><td><button style={btn} onClick={() => loadInspection(r.id)}>View</button></td></tr>)}</tbody></table>{!inspections.length && <p className="empty">No submitted checklist reports yet.</p>}</div></>}</section>
        {isAdmin && <section style={panel}><h3>Checklist Task Library</h3><p className="muted">Add the exact approved SOP wording and department labels. Tasks are reusable in future opening/closing audits.</p><p>{tasks.length} active tasks configured.</p><button style={btn} onClick={() => { setForm({ department: "General", shift_type: "both", sort_order: tasks.length + 1 }); setShowForm(true); }}><Plus size={15} /> Add task</button></section>}</>}

      {page === "Stock" && <section style={panel}><div className="panel-head"><div><h3>Stock Entries</h3><p className="muted">{stock.length} entries for selected date · Total stock value {money(totalStock)}</p></div><button className="primary" onClick={() => { setForm({ entry_date: stockDate, quantity: 0, stock_value: 0 }); setShowForm(true); }}> <Plus size={16} /> Add Stock</button></div><label>Date <input style={{ ...field, maxWidth: 210 }} type="date" value={stockDate} onChange={e => setStockDate(e.target.value)} /></label><div className="table-wrap"><table><thead><tr>{["Section", "Item", "Quantity", "Stock Value", "Date"].map(x => <th key={x}>{x}</th>)}</tr></thead><tbody>{stock.map((r, i) => <tr key={r.id || i}><td>{r.section_name || "—"}</td><td>{r.item_name}</td><td>{r.quantity}</td><td>{money(Number(r.stock_value || 0))}</td><td>{r.entry_date}</td></tr>)}</tbody></table>{!stock.length && <p className="empty">No stock entries recorded for this date. Import or enter actual stock data.</p>}</div></section>}

      {page === "Sales" && <section style={panel}><div className="panel-head"><div><h3>Sales Entries</h3><p className="muted">{sales.length} entries for selected date · Total sales {money(totalSales)}</p></div><button className="primary" onClick={() => { setForm({ entry_date: salesDate, quantity: 0, amount: 0 }); setShowForm(true); }}> <Plus size={16} /> Add Sale</button></div><label>Date <input style={{ ...field, maxWidth: 210 }} type="date" value={salesDate} onChange={e => setSalesDate(e.target.value)} /></label><div className="table-wrap"><table><thead><tr>{["Section", "Brand", "Quantity", "Sale Value", "Date"].map(x => <th key={x}>{x}</th>)}</tr></thead><tbody>{sales.map((r, i) => <tr key={r.id || i}><td>{r.section_name || "—"}</td><td>{r.brand || "—"}</td><td>{r.quantity}</td><td>{money(Number(r.amount || 0))}</td><td>{r.entry_date}</td></tr>)}</tbody></table>{!sales.length && <p className="empty">No sales entries recorded for this date. Import or enter actual sales data.</p>}</div></section>}

      {page === "Reports" && <ReportsPanel fromDate={fromDate} toDate={toDate} setFromDate={setFromDate} setToDate={setToDate} reportType={reportType} setReportType={setReportType} onLoad={async () => { setBusy(true); try { const rows = await loadReports(); exportCsv(`BSC_${reportType}_${fromDate}_to_${toDate}.csv`, rows); } catch (e: any) { setError(e.message); } finally { setBusy(false); } }} busy={busy} />}

      {page === "Settings" && <section style={panel}><h3>Settings & Access</h3><p>Your role: <b>{profile?.role}</b></p><p>Floors: {floors.map(x => x.name).join(", ") || "Not configured"}</p><p>Sections configured: {sections.length}</p><p>Active employees visible: {employees.length}</p><p>Checklist tasks configured: {tasks.length}</p><p className="muted">Only Master Admin, Floor Manager and Section Supervisor accounts can sign in. Employee master records do not automatically receive login accounts.</p>{isAdmin && <button className="primary" onClick={() => setPage("Daily Checklist")}>Manage Checklist Task Library</button>}</section>}

      {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={page === "Stock" ? e => addStockOrSales(e, "stock_entries") : page === "Sales" ? e => addStockOrSales(e, "sales_entries") : addTask}><div className="panel-head"><h3>{page === "Stock" ? "Add Stock Entry" : page === "Sales" ? "Add Sales Entry" : "Add SOP Task"}</h3><button type="button" className="icon-btn" onClick={() => setShowForm(false)}><X size={18} /></button></div>{page === "Stock" ? <><Field label="Section name" value={form.section_name || ""} set={v => setForm({ ...form, section_name: v })} required /><Field label="Item name" value={form.item_name || ""} set={v => setForm({ ...form, item_name: v })} required /><Field label="Quantity" type="number" value={form.quantity ?? 0} set={v => setForm({ ...form, quantity: Number(v) })} /><Field label="Stock value (₹)" type="number" value={form.stock_value ?? 0} set={v => setForm({ ...form, stock_value: Number(v) })} /><Field label="Date" type="date" value={form.entry_date || stockDate} set={v => setForm({ ...form, entry_date: v })} /></> : page === "Sales" ? <><Field label="Section name" value={form.section_name || ""} set={v => setForm({ ...form, section_name: v })} required /><Field label="Brand" value={form.brand || ""} set={v => setForm({ ...form, brand: v })} /><Field label="Quantity" type="number" value={form.quantity ?? 0} set={v => setForm({ ...form, quantity: Number(v) })} /><Field label="Sale value (₹)" type="number" value={form.amount ?? 0} set={v => setForm({ ...form, amount: Number(v) })} /><Field label="Date" type="date" value={form.entry_date || salesDate} set={v => setForm({ ...form, entry_date: v })} /></> : <><label>Floor<select style={field} value={form.floor_id || ""} onChange={e => setForm({ ...form, floor_id: e.target.value || null })}><option value="">All floors / common task</option>{floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label><Field label="Department tab" value={form.department || ""} set={v => setForm({ ...form, department: v })} required /><label>Shift<select style={field} value={form.shift_type || "both"} onChange={e => setForm({ ...form, shift_type: e.target.value })}><option value="both">Both opening and closing</option><option value="opening">Morning opening only</option><option value="closing">Night closing only</option></select></label><label>Task wording<textarea style={{ ...field, minHeight: 90 }} value={form.task_text || ""} onChange={e => setForm({ ...form, task_text: e.target.value })} required /></label><Field label="Display order" type="number" value={form.sort_order ?? 0} set={v => setForm({ ...form, sort_order: Number(v) })} /></>}<div className="modal-actions"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Cancel</button><button className="primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div></form></div>}
    </main>
  </div>;
}

function Stat({ title, value, hint }: { title: string; value: string; hint: string }) { return <div className="stat"><span>{title}</span><strong>{value}</strong><small>{hint}</small></div>; }
function Metric({ label, value }: { label: string; value: string }) { return <div style={{ border: "1px solid #e1e7ee", borderRadius: 10, padding: 12, background: "#fff" }}><small style={{ color: "#73869a" }}>{label}</small><div style={{ fontSize: 23, fontWeight: 700, color: "#142b43" }}>{value}</div></div>; }
function Field({ label, value, set, type = "text", required = false }: { label: string; value: any; set: (v: string) => void; type?: string; required?: boolean }) { return <label style={{ display: "block", margin: "10px 0" }}>{label}<input style={field} type={type} value={value} required={required} onChange={e => set(e.target.value)} /></label>; }
function ReportsPanel({ fromDate, toDate, setFromDate, setToDate, reportType, setReportType, onLoad, busy }: any) { return <section style={panel}><div className="panel-head"><div><h3>Reports & Exports</h3><p className="muted">Choose a report and date range. Export downloads the filtered rows as CSV.</p></div><Download /></div><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}><label>Report type<select style={field} value={reportType} onChange={e => setReportType(e.target.value)}><option value="attendance">Attendance</option><option value="stock">Stock</option><option value="sales">Sales</option><option value="checklist">Submitted Checklists</option></select></label><label>From date<input style={field} type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></label><label>To date<input style={field} type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></label></div><button className="primary" style={{ marginTop: 16 }} disabled={busy} onClick={onLoad}><Download size={16} /> {busy ? "Preparing…" : "Export CSV"}</button><p className="muted" style={{ marginTop: 14 }}>PDF formatting, combined stock-versus-sales analysis and Excel workbook exports are the next reporting enhancements. This first version exports the selected source rows without inventing missing values.</p></section>; }

