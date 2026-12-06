import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { getAttendanceLogs } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useIsPhone } from "./ui/useMediaQuery";
import {
  Clock,
  MapPin,
  Eye,
  Search,
  RefreshCw,
  Filter,
  ShieldAlert,
  CheckCircle2,
  UserCheck,
  ExternalLink,
} from "lucide-react";
import { MEDIA_BASE_URL as MEDIA_ROOT } from '../config';
import ForgottenShifts from './ForgottenShifts';

/* ─── Design tokens ───────────────────────────────────────────────────── */
const GREEN      = "#2A4F3A";
const GREEN_DARK = "#1F3D2C";
const GREEN_BG   = "#ECEEE4";
const GREEN_BORDER = "#C9D0BE";

/* ─── Primitives ──────────────────────────────────────────────────────── */
const Card = ({ children, style = {} }) => (
  <div
    style={{
      background: "#ffffff",
      border: "0.5px solid #E3D9C6",
      borderRadius: 12,
      overflow: "hidden",
      ...style,
    }}
  >
    {children}
  </div>
);

const CardHeader = ({ children }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "14px 20px",
      borderBottom: "0.5px solid #E3D9C6",
    }}
  >
    {children}
  </div>
);

const CardTitle = ({ icon: Icon, children }) => (
  <span
    style={{
      display: "flex",
      alignItems: "center",
      gap: 8,
      fontSize: 14,
      fontWeight: 600,
      color: "#1E1A16",
    }}
  >
    {Icon && <Icon size={16} color={GREEN} />}
    {children}
  </span>
);

const StatCard = ({ label, value, valueColor = "#1E1A16", accent }) => (
  <div
    style={{
      background: "#F5EFE3",
      borderRadius: 8,
      padding: "14px 16px",
      borderLeft: `3px solid ${accent}`,
    }}
  >
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: "#5E554A",
        letterSpacing: "0.05em",
        marginBottom: 6,
      }}
    >
      {label}
    </div>
    <div style={{ fontSize: 24, fontWeight: 700, color: valueColor }}>
      {value}
    </div>
  </div>
);

const Badge = ({ children, color = "gray" }) => {
  const map = {
    amber:  { bg: "#F7ECD2", text: "#5E3C00", border: "#EBD3A0" },
    green:  { bg: GREEN_BG,  text: GREEN_DARK, border: GREEN_BORDER },
    gray:   { bg: "#EFE8DA", text: "#3A332C",  border: "#E3D9C6" },
  };
  const c = map[color] || map.gray;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 11,
        fontWeight: 600,
        background: c.bg,
        color: c.text,
        border: `0.5px solid ${c.border}`,
      }}
    >
      {children}
    </span>
  );
};

/* ─── Periods: one at a time, so the screen never downloads every shift ever recorded ─── */
// Shifts under a header per day, newest first ("Today · 3 shifts"), as the Activity Log reads
const dayKey = (iso) => new Date(iso).toDateString();
const dayHeading = (iso) => {
  const d = new Date(iso), today = new Date(), yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" });
};
const dayHeaderStyle = { padding: "8px 14px", background: "#F5EFE3", borderTop: "0.5px solid #E3D9C6", fontSize: 11.5,
  fontWeight: 700, color: "#3A332C", letterSpacing: "0.05em" };

const PERIODS = [["week", "This week"], ["last_week", "Last week"], ["month", "This month"], ["last_month", "Last month"]];

const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function periodRange(key, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  if (key === "last_week") {
    const start = new Date(monday); start.setDate(monday.getDate() - 7);
    const end = new Date(monday); end.setDate(monday.getDate() - 1);
    return [start, end];
  }
  if (key === "month") return [new Date(today.getFullYear(), today.getMonth(), 1), today];
  if (key === "last_month") return [new Date(today.getFullYear(), today.getMonth() - 1, 1), new Date(today.getFullYear(), today.getMonth(), 0)];
  return [monday, today];
}

/* ─── Main component ──────────────────────────────────────────────────── */
const AdminAttendance = () => {
  const { authTokens } = useAuth();
  const [logs, setLogs]                         = useState([]);
  const [loading, setLoading]                   = useState(true);
  const [errorMsg, setErrorMsg]                 = useState("");
  const [selectedAttendance, setSelectedAttendance] = useState(null);
  const [searchTerm, setSearchTerm]             = useState("");
  const [filterProject, setFilterProject]       = useState("all");
  const [params, setParams] = useSearchParams();
  const period = PERIODS.some(([k]) => k === params.get("period")) ? params.get("period") : "week";
  const [from, to] = periodRange(period);
  const isPhone = useIsPhone();
  const setPeriod = (k) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (k === "week") next.delete("period"); else next.set("period", k);
    return next;
  }, { replace: true });

  const loadLogs = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const data = await getAttendanceLogs({ from: isoDay(from), to: isoDay(to) });
      setLogs(data);
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to load attendance logs. Please verify permissions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authTokens) loadLogs();
  }, [authTokens, period]); // eslint-disable-line react-hooks/exhaustive-deps -- reload when the period changes

  const getPhotoUrl = (url) => {
    if (!url) return null;
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    return `${MEDIA_ROOT}${url}`;
  };

  const filteredLogs = logs.filter((log) => {
    const matchesName = log.staff_name
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    let matchesProject = true;
    if (filterProject === "general")  matchesProject = !log.booking;
    if (filterProject === "assigned") matchesProject = !!log.booking;
    return matchesName && matchesProject;
  });

  // The first shift of each day starts a header; how many shifts that day has (after the filters)
  const perDay = filteredLogs.reduce((m, l) => m.set(dayKey(l.clock_in_time), (m.get(dayKey(l.clock_in_time)) || 0) + 1), new Map());
  const startsDay = (idx) => idx === 0 || dayKey(filteredLogs[idx - 1].clock_in_time) !== dayKey(filteredLogs[idx].clock_in_time);
  const dayLine = (log) => {
    const n = perDay.get(dayKey(log.clock_in_time)) || 0;
    return <>{dayHeading(log.clock_in_time)} <span style={{ fontWeight: 600, color: "#5E554A", textTransform: "none", letterSpacing: 0 }}>· {n} shift{n === 1 ? "" : "s"}</span></>;
  };

  const totalShifts      = logs.length;
  const activeShifts     = logs.filter((l) => !l.clock_out_time).length;
  const completedShifts  = totalShifts - activeShifts;
  const totalHours       = logs
    .reduce((s, l) => s + (parseFloat(l.total_hours) || 0), 0)
    .toFixed(1);

  // Hours per person for the period (what payroll needs), most hours first
  const perPerson = Object.values(logs.reduce((acc, l) => {
    const p = acc[l.staff] || (acc[l.staff] = { id: l.staff, name: l.staff_name, shifts: 0, hours: 0, onShift: false });
    p.shifts += 1;
    p.hours += parseFloat(l.total_hours) || 0;
    if (!l.clock_out_time) p.onShift = true;
    return acc;
  }, {})).sort((a, b) => b.hours - a.hours);
  const periodLabel = `${from.toLocaleDateString([], { month: "short", day: "numeric" })} – ${to.toLocaleDateString([], { month: "short", day: "numeric" })}`;

  const fmtTime = (iso) =>
    iso
      ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : "—";
  const fmtDate = (iso) =>
    iso ? new Date(iso).toLocaleDateString() : "—";
  const fmtDateTime = (iso) =>
    iso ? new Date(iso).toLocaleString() : "—";

  /* ── RENDER ────────────────────────────────────────────────────────── */
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#EFE8DA",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        color: "#1E1A16",
      }}
    >
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "clamp(4px, 4vw, 28px) clamp(0px, 4vw - 8px, 24px)" }}>

        {/* ── Page header ── */}
        <div
          className="rs-wrap"
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            marginBottom: 24,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 8,
                background: GREEN_BG,
                border: `0.5px solid ${GREEN_BORDER}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UserCheck size={20} color={GREEN} />
            </div>
            <div>
              <h1 className="ui-page-title">
                Attendance Tracking
              </h1>
              <p style={{ fontSize: 13, color: "#5E554A", marginTop: 2 }}>
                Verify staff presence, review photo proof, and audit shift hours
              </p>
            </div>
          </div>

          <button
            onClick={loadLogs}
            disabled={loading}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              color: "#5E554A",
              border: "0.5px solid #E3D9C6",
              background: "#ffffff",
              padding: "7px 14px",
              borderRadius: 8,
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.6 : 1,
            }}
          >
            <RefreshCw
              size={14}
              style={{ animation: loading ? "spin 1s linear infinite" : "none" }}
            />
            Refresh logs
          </button>
        </div>

        {/* ── Shifts nobody clocked out of: their hours are wrong until the owner closes them ── */}
        <ForgottenShifts onClosed={loadLogs} highlight={params.get("forgotten") === "1"} />

        {/* ── Period ── */}
        <div role="tablist" aria-label="Period" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, overflowX: "auto" }}>
          {PERIODS.map(([k, label]) => {
            const on = period === k;
            return (
              <button key={k} role="tab" aria-selected={on} onClick={() => setPeriod(k)}
                style={{ flexShrink: 0, minHeight: isPhone ? 44 : 36, padding: "0 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit",
                  fontSize: 13, fontWeight: 600, border: `1px solid ${on ? "#1E1A16" : "#E3D9C6"}`,
                  background: on ? "#1E1A16" : "#ffffff", color: on ? "#ffffff" : "#5E554A" }}>
                {label}
              </button>
            );
          })}
          <span style={{ flexShrink: 0, fontSize: 12, color: "#5E554A", marginLeft: 4 }}>{periodLabel}</span>
        </div>

        {/* ── Stat row ── */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 12,
            marginBottom: 20,
          }}
        >
          <StatCard label="Shifts"              value={totalShifts}           accent={GREEN}     valueColor="#1E1A16" />
          <StatCard label="On shift now"        value={activeShifts}          accent="#B7791F"   valueColor="#7A4E00" />
          <StatCard label="Completed shifts"    value={completedShifts}       accent="#2A4F3A"   valueColor="#1F3D2C" />
          <StatCard label="Hours worked"        value={`${totalHours} hrs`}   accent="#2C5470"   valueColor="#2C5470" />
        </div>

        {/* ── Error ── */}
        {errorMsg && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "12px 16px",
              background: "#F8E6DF",
              border: "0.5px solid #EBC9BC",
              borderRadius: 8,
              marginBottom: 20,
              fontSize: 13,
              color: "#9C3424",
              fontWeight: 500,
            }}
          >
            <ShieldAlert size={16} color="#9C3424" />
            {errorMsg}
          </div>
        )}

        {/* ── Hours per person ── */}
        {!loading && perPerson.length > 0 && (
          <Card style={{ marginBottom: 16 }}>
            <div style={{ padding: "12px 16px", borderBottom: "0.5px solid #EFE8DA", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#1E1A16" }}>Hours per person</h2>
              <span style={{ fontSize: 12, color: "#5E554A" }}>{periodLabel}</span>
            </div>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {perPerson.map((p, i) => (
                <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderTop: i ? "0.5px solid #EFE8DA" : "none" }}>
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 600, color: "#1E1A16", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.name}
                    {p.onShift && <span style={{ marginLeft: 8 }}><Badge color="amber">On shift</Badge></span>}
                  </span>
                  <span style={{ fontSize: 12, color: "#5E554A", flexShrink: 0 }}>{p.shifts} shift{p.shifts === 1 ? "" : "s"}</span>
                  <span style={{ fontWeight: 700, color: GREEN_DARK, flexShrink: 0, minWidth: 64, textAlign: "right" }}>{p.hours.toFixed(1)} hrs</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {/* ── Filter bar ── */}
        <Card style={{ marginBottom: 16 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 16px",
              flexWrap: "wrap",
            }}
          >
            {/* Search */}
            <div style={{ position: "relative", flex: "1 1 240px", minWidth: 200 }}>
              <Search
                size={14}
                color="#6B6155"
                style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }}
              />
              <input
                type="text"
                placeholder="Search staff by name…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px 8px 32px",
                  border: "0.5px solid #E3D9C6",
                  borderRadius: 8,
                  fontSize: 13,
                  color: "#1E1A16",
                  background: "#F5EFE3",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            {/* Project filter */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Filter size={14} color="#6B6155" />
              <select aria-label="Filter by project"
                value={filterProject}
                onChange={(e) => setFilterProject(e.target.value)}
                style={{
                  padding: "8px 12px",
                  border: "0.5px solid #E3D9C6",
                  borderRadius: 8,
                  fontSize: 13,
                  color: "#3A332C",
                  background: "#F5EFE3",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="all">All assignments</option>
                <option value="assigned">Assigned to booking</option>
                <option value="general">General attendance</option>
              </select>
            </div>

            <span style={{ fontSize: 12, color: "#6B6155", marginLeft: "auto" }}>
              {filteredLogs.length} result{filteredLogs.length !== 1 ? "s" : ""}
            </span>
          </div>
        </Card>

        {/* ── Table ── */}
        {loading ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: 80,
              color: "#5E554A",
              gap: 12,
            }}
          >
            <RefreshCw
              size={28}
              color={GREEN}
              style={{ animation: "spin 1s linear infinite" }}
            />
            <p style={{ fontSize: 13 }}>Loading attendance logs…</p>
          </div>
        ) : (
          <Card>
            {filteredLogs.length === 0 ? (
              <div
                style={{
                  padding: "48px 20px",
                  textAlign: "center",
                  color: "#6B6155",
                  fontSize: 13,
                }}
              >
                No shifts in this period{searchTerm || filterProject !== "all" ? " match these filters" : ""}.
              </div>
            ) : isPhone ? (
              /* Phones: one card per shift, everything visible without sideways scrolling */
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {filteredLogs.map((log, idx) => (
                  <React.Fragment key={log.id}>
                  {startsDay(idx) && <li style={dayHeaderStyle}>{dayLine(log)}</li>}
                  <li style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px",
                    borderTop: idx && !startsDay(idx) ? "0.5px solid #EFE8DA" : "none" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, color: "#1E1A16" }}>{log.staff_name}</span>
                        {log.booking ? (
                          <span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 600, color: "#2C5470", background: "#E2EBF0",
                            border: "0.5px solid #C3D5E0", borderRadius: 6, padding: "1px 6px" }}>#{log.booking}</span>
                        ) : <Badge color="gray">General</Badge>}
                      </div>
                      <div style={{ marginTop: 3, fontSize: 13, color: "#5E554A" }}>
                        {fmtDate(log.clock_in_time)} · {fmtTime(log.clock_in_time)} – {log.clock_out_time ? fmtTime(log.clock_out_time) : <Badge color="amber">On shift</Badge>}
                        {log.clock_out_time && log.total_hours != null && (
                          <b style={{ color: Number(log.total_hours || 0) === 0 ? "#6B6155" : GREEN_DARK, marginLeft: 6 }}>{log.total_hours} hrs</b>
                        )}
                      </div>
                    </div>
                    <button onClick={() => setSelectedAttendance(log)}
                      style={{ flexShrink: 0, minHeight: 44, padding: "0 14px", borderRadius: 10, border: `1px solid ${GREEN_BORDER}`,
                        background: GREEN_BG, color: GREEN_DARK, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                      Proof
                    </button>
                  </li>
                  </React.Fragment>
                ))}
              </ul>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 13,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#F5EFE3", borderBottom: "0.5px solid #E3D9C6" }}>
                      {["Staff member", "Date", "Booking / project", "Time in", "Time out", "Hours", "Action"].map(
                        (h) => (
                          <th
                            key={h}
                            style={{
                              padding: "10px 16px",
                              textAlign: "left",
                              fontSize: 11,
                              fontWeight: 600,
                              color: "#5E554A",
                              letterSpacing: "0.05em",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((log, idx) => (
                      <React.Fragment key={log.id}>
                      {startsDay(idx) && <tr><td colSpan={7} style={dayHeaderStyle}>{dayLine(log)}</td></tr>}
                      <tr
                        style={{
                          borderBottom:
                            idx < filteredLogs.length - 1
                              ? "0.5px solid #EFE8DA"
                              : "none",
                          transition: "background 0.1s",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#F5EFE3")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = "transparent")
                        }
                      >
                        {/* Staff */}
                        <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <div
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: "50%",
                                background: GREEN_BG,
                                border: `0.5px solid ${GREEN_BORDER}`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 11,
                                fontWeight: 700,
                                color: GREEN_DARK,
                                flexShrink: 0,
                              }}
                            >
                              {log.staff_name?.charAt(0)?.toUpperCase() || "?"}
                            </div>
                            <span style={{ fontWeight: 600, color: "#1E1A16" }}>
                              {log.staff_name}
                            </span>
                          </div>
                        </td>

                        {/* Date */}
                        <td style={{ padding: "12px 16px", color: "#3A332C", whiteSpace: "nowrap" }}>
                          {fmtDate(log.clock_in_time)}
                        </td>

                        {/* Booking */}
                        <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                          {log.booking ? (
                            <span
                              style={{
                                fontFamily: "monospace",
                                fontSize: 12,
                                fontWeight: 600,
                                color: "#2C5470",
                                background: "#E2EBF0",
                                border: "0.5px solid #C3D5E0",
                                borderRadius: 6,
                                padding: "2px 8px",
                              }}
                            >
                              #{log.booking}
                            </span>
                          ) : (
                            <Badge color="gray">General</Badge>
                          )}
                        </td>

                        {/* Time in */}
                        <td style={{ padding: "12px 16px", color: "#3A332C", whiteSpace: "nowrap" }}>
                          {fmtTime(log.clock_in_time)}
                        </td>

                        {/* Time out */}
                        <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                          {log.clock_out_time ? (
                            <span style={{ color: "#3A332C" }}>
                              {fmtTime(log.clock_out_time)}
                            </span>
                          ) : (
                            <Badge color="amber">Active shift</Badge>
                          )}
                        </td>

                        {/* Hours */}
                        <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                          {log.total_hours != null ? (
                            <span 
                              className={Number(log.total_hours || 0) === 0 ? "text-ink-subtle font-semibold" : "text-accent font-semibold"}
                            >
                              {log.total_hours} hrs
                            </span>
                          ) : (
                            <span className="text-ink-subtle">—</span>
                          )}
                        </td>

                        {/* Action */}
                        <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                          <button
                            onClick={() => setSelectedAttendance(log)}
                            className="text-sm font-medium text-accent hover:text-accent hover:underline"
                            style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
                          >
                            View Proof
                          </button>
                        </td>
                      </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </div>

      {/* ── Proof modal ── */}
      {selectedAttendance && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17,24,39,0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            zIndex: 999,
            overflowY: "auto",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              border: "0.5px solid #E3D9C6",
              borderRadius: 14,
              width: "100%",
              maxWidth: 540,
              overflow: "hidden",
              boxShadow: "0 20px 60px rgba(0,0,0,0.15)",
            }}
          >
            {/* Modal header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "16px 20px",
                borderBottom: "0.5px solid #E3D9C6",
              }}
            >
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 15,
                  fontWeight: 600,
                  color: "#1E1A16",
                }}
              >
                <UserCheck size={16} color={GREEN} />
                Shift proof verification
              </span>
              <button
                onClick={() => setSelectedAttendance(null)}
                style={{
                  fontSize: 18,
                  lineHeight: 1,
                  color: "#6B6155",
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  padding: "2px 6px",
                  borderRadius: 4,
                }}
              >
                ×
              </button>
            </div>

            <div style={{ padding: "20px" }}>

              {/* Details grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 1,
                  background: "#E3D9C6",
                  border: "0.5px solid #E3D9C6",
                  borderRadius: 10,
                  overflow: "hidden",
                  marginBottom: 20,
                  fontSize: 13,
                }}
              >
                {[
                  { label: "Staff member",      value: selectedAttendance.staff_name },
                  { label: "Booking reference", value: selectedAttendance.booking_label },
                  { label: "Clock in",          value: fmtDateTime(selectedAttendance.clock_in_time) },
                  { label: "Clock out",         value: selectedAttendance.clock_out_time ? fmtDateTime(selectedAttendance.clock_out_time) : "Active shift" },
                  // A shift the owner ended for someone who forgot to clock out (ForgottenShifts)
                  ...(selectedAttendance.closed_by_name ? [{ label: "Closed by", value: `${selectedAttendance.closed_by_name}: ${selectedAttendance.close_note}` }] : []),
                ].map(({ label, value }) => (
                  <div
                    key={label}
                    style={{ background: "#ffffff", padding: "12px 14px" }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#6B6155",
                        letterSpacing: "0.04em",
                        marginBottom: 4,
                      }}
                    >
                      {label}
                    </div>
                    <div style={{ fontWeight: 600, color: "#1E1A16" }}>{value}</div>
                  </div>
                ))}
              </div>

              {/* Photo proofs */}
              <div style={{ marginBottom: 20 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: "#6B6155",
                    letterSpacing: "0.05em",
                    marginBottom: 10,
                  }}
                >
                  Photo proofs
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  {[
                    { label: "Clock-in photo",  url: selectedAttendance.clock_in_photo_url },
                    { label: "Clock-out photo", url: selectedAttendance.clock_out_photo_url },
                  ].map(({ label, url }) => (
                    <div
                      key={label}
                      style={{
                        border: "0.5px solid #E3D9C6",
                        borderRadius: 8,
                        overflow: "hidden",
                        background: "#F5EFE3",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: "#5E554A",
                          padding: "6px 10px",
                          borderBottom: "0.5px solid #E3D9C6",
                          letterSpacing: "0.04em",
                        }}
                      >
                        {label}
                      </div>
                      {getPhotoUrl(url) ? (
                        <img
                          src={getPhotoUrl(url)}
                          alt={label}
                          style={{
                            width: "100%",
                            aspectRatio: "4/3",
                            objectFit: "cover",
                            display: "block",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            aspectRatio: "4/3",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 12,
                            color: "#6B6155",
                          }}
                        >
                          No image uploaded
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* GPS block */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "12px 14px",
                  background: selectedAttendance.latitude ? GREEN_BG : "#F8E6DF",
                  border: `0.5px solid ${selectedAttendance.latitude ? GREEN_BORDER : "#EBC9BC"}`,
                  borderRadius: 8,
                  marginBottom: 16,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 13,
                      fontWeight: 600,
                      color: selectedAttendance.latitude ? GREEN_DARK : "#9C3424",
                      marginBottom: 4,
                    }}
                  >
                    <MapPin size={14} />
                    Tracked site location
                  </div>
                  {selectedAttendance.latitude && selectedAttendance.longitude ? (
                    <>
                      <p style={{ fontSize: 12, color: "#5E554A", margin: "0 0 6px 0" }}>
                        Coordinates: {selectedAttendance.latitude.toFixed(6)}, {selectedAttendance.longitude.toFixed(6)}
                      </p>
                      {selectedAttendance.clock_in_address && (
                        <p style={{ fontSize: 12, color: "#3A332C", margin: "4px 0 0 0", wordBreak: "break-word", lineHeight: 1.4 }}>
                          <strong>Clock In:</strong> {selectedAttendance.clock_in_address}
                        </p>
                      )}
                      {selectedAttendance.clock_out_address && (
                        <p style={{ fontSize: 12, color: "#3A332C", margin: "4px 0 0 0", wordBreak: "break-word", lineHeight: 1.4 }}>
                          <strong>Clock Out:</strong> {selectedAttendance.clock_out_address}
                        </p>
                      )}
                      {!selectedAttendance.clock_in_address && !selectedAttendance.clock_out_address && (
                        <p style={{ fontSize: 12, color: "#6B6155", margin: "4px 0 0 0", fontStyle: "italic" }}>
                          Address not recorded
                        </p>
                      )}
                    </>
                  ) : (
                    <p style={{ fontSize: 12, color: "#9C3424", margin: 0 }}>
                      No GPS coordinates recorded
                    </p>
                  )}
                </div>
                {selectedAttendance.latitude && selectedAttendance.longitude && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${selectedAttendance.latitude},${selectedAttendance.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "7px 14px",
                      background: GREEN,
                      color: "#ffffff",
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      textDecoration: "none",
                      flexShrink: 0,
                      transition: "background 0.15s",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = GREEN_DARK)}
                    onMouseLeave={(e) => (e.currentTarget.style.background = GREEN)}
                  >
                    <ExternalLink size={12} />
                    Open in Maps
                  </a>
                )}
              </div>

              {/* Close */}
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  onClick={() => setSelectedAttendance(null)}
                  style={{
                    padding: "8px 20px",
                    background: "#EFE8DA",
                    border: "0.5px solid #E3D9C6",
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    color: "#3A332C",
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};

export default AdminAttendance;
