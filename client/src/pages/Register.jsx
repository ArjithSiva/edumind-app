import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "motion/react";
import { BookOpen, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCatalog } from "../hooks/useCatalog";
import { Banner, PasswordInput } from "../components/ui";
import {
  SearchableCombobox,
  SearchableSubjectPicker,
  ThemedSelect,
} from "../components/SearchableSelect";
import { TextField } from "../components/TextField";

const STYLES = [
  { id: "hands-on", label: "Hands-on", hint: "Practice and worked examples" },
  { id: "visual", label: "Visual", hint: "Diagrams and analogies" },
  { id: "reading", label: "Reading", hint: "Written explanations" },
  { id: "mixed", label: "Mixed", hint: "A bit of everything" },
];

export default function Register() {
  const { register, errMsg } = useAuth();
  const { catalog, loading: catalogLoading, error: catalogError, reload: reloadCatalog } = useCatalog();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    stream: "",
    programme: "",
    department: "",
    year: 1,
  });
  const [subjects, setSubjects] = useState([]);
  const [learningStyle, setStyle] = useState("mixed");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const streams = useMemo(() => catalog?.streams || [], [catalog]);
  const activeStream = streams.find((s) => s.id === form.stream) || streams[0] || null;
  const programmes = useMemo(() => activeStream?.programmes || [], [activeStream]);
  const activeProg = programmes.find((p) => p.id === form.programme) || programmes[0] || null;

  // Dynamic Year / Class / Stage / Level options driven purely by the server catalog
  const yearLabel = activeStream?.yearLabel || "Year / Class";
  const yearOptions = useMemo(() => {
    if (activeStream?.yearOptions?.length) return activeStream.yearOptions;
    return [
      { value: 1, label: "Year 1" },
      { value: 2, label: "Year 2" },
      { value: 3, label: "Year 3" },
      { value: 4, label: "Year 4" },
    ];
  }, [activeStream]);

  const catalogSubjects = useMemo(
    () => (activeProg?.subjects || []).map((s) => s.name),
    [activeProg]
  );

  // Course / Focus options loaded from the server catalog (active stream first)
  const courseOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    const push = (prog, stream) => {
      const k = prog.name.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push({
        label: prog.name,
        hint: stream.name,
        streamId: stream.id,
        programmeId: prog.id,
        subjects: (prog.subjects || []).map((s) => s.name),
      });
    };
    if (activeStream) {
      for (const p of activeStream.programmes || []) push(p, activeStream);
    }
    for (const s of streams) {
      for (const p of s.programmes || []) push(p, s);
    }
    return out;
  }, [streams, activeStream]);

  // All subjects loaded from the server catalog (active course first)
  const allSubjectOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    const push = (label, hint) => {
      const k = label.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ label, hint });
    };
    for (const s of activeProg?.subjects || []) {
      push(s.name, activeProg?.name);
    }
    for (const st of streams) {
      for (const p of st.programmes || []) {
        for (const s of p.subjects || []) {
          push(s.name, `${st.name} · ${p.name}`);
        }
      }
    }
    return out;
  }, [streams, activeProg]);

  // Initialize defaults once server catalog arrives
  useEffect(() => {
    if (!activeStream || !activeProg) return;
    setForm((f) => {
      const nextYearOptions = activeStream.yearOptions || [];
      const yearStillValid = nextYearOptions.some((o) => Number(o.value) === Number(f.year));
      const nextYear = yearStillValid || !nextYearOptions.length ? f.year : nextYearOptions[0].value;
      return {
        ...f,
        stream: f.stream || activeStream.id,
        programme: f.programme || activeProg.id,
        department: f.department || activeProg.name,
        year: nextYear,
      };
    });
    setSubjects((cur) => (cur.length ? cur : catalogSubjects.slice(0, 3)));
  }, [activeStream, activeProg, catalogSubjects]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function handleStreamChange(nextStreamId) {
    const nextStream = streams.find((s) => s.id === nextStreamId);
    const nextProg = nextStream?.programmes?.[0];
    const nextYears = nextStream?.yearOptions || [];
    const keepYear = nextYears.some((o) => Number(o.value) === Number(form.year));
    setForm((f) => ({
      ...f,
      stream: nextStreamId,
      programme: nextProg?.id || "",
      department: nextProg?.name || "",
      year: keepYear || !nextYears.length ? f.year : nextYears[0].value,
    }));
    setSubjects((nextProg?.subjects || []).slice(0, 3).map((s) => s.name));
  }

  function handleSelectCourse(opt) {
    const targetStream = streams.find((s) => s.id === opt.streamId);
    const nextYears = targetStream?.yearOptions || yearOptions;
    const keepYear = nextYears.some((o) => Number(o.value) === Number(form.year));
    setForm((f) => ({
      ...f,
      stream: opt.streamId || f.stream,
      programme: opt.programmeId || f.programme,
      department: opt.label,
      year: keepYear || !nextYears.length ? f.year : nextYears[0].value,
    }));
    if (opt.subjects?.length) {
      setSubjects(opt.subjects.slice(0, 3));
    }
  }

  const toggleSubject = (s) =>
    setSubjects((cur) => {
      if (cur.includes(s)) return cur.filter((x) => x !== s);
      if (cur.length >= 12) return cur;
      return [...cur, s];
    });

  function addSubject(val) {
    const clean = String(val || "").trim().slice(0, 60);
    if (!clean) return;
    setSubjects((cur) => {
      if (cur.some((x) => x.toLowerCase() === clean.toLowerCase())) return cur;
      if (cur.length >= 12) return cur;
      return [...cur, clean];
    });
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!subjects.length) {
      return setError("Pick at least one subject — your whole plan is built from these.");
    }
    setBusy(true);
    try {
      await register({
        ...form,
        stream: form.stream || activeStream?.id || "engineering",
        programme: form.programme || activeProg?.id || "",
        department: form.department.trim() || activeProg?.name || "General",
        year: Number(form.year),
        subjects,
        learningStyle,
      });
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setError(errMsg(err, "Couldn't create your account."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <aside className="auth-aside">
        <m.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          style={{ position: "relative", zIndex: 1 }}
        >
          <div className="row" style={{ gap: 10, marginBottom: 26 }}>
            <span
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: "rgba(255,255,255,.14)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <BookOpen size={17} />
            </span>
            <b style={{ fontFamily: "var(--display)", fontSize: 17 }}>EduMind AI</b>
          </div>
          <h2>Tell us what you&apos;re studying.</h2>
          <p>
            The stream, subjects and learning style you pick here shape every explanation,
            quiz and study block EduMind generates for you. You can change them later.
          </p>
        </m.div>
      </aside>

      <div className="auth-panel">
        <m.form
          className="auth-form auth-form-wide"
          onSubmit={submit}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <h1>Create your account</h1>
          <p>Takes about thirty seconds.</p>

          {error && <Banner kind="error">{error}</Banner>}
          {catalogError && (
            <Banner kind="warn">
              {catalogError}{" "}
              <button type="button" className="link-btn" onClick={reloadCatalog}>
                Retry
              </button>
            </Banner>
          )}

          <div className="field">
            <label htmlFor="name">Full name</label>
            <TextField
              id="name"
              autoComplete="name"
              value={form.name}
              onChange={set("name")}
              required
              placeholder="Full name"
            />
          </div>

          <div className="field">
            <label htmlFor="remail">Email</label>
            <input
              id="remail"
              type="email"
              value={form.email}
              onChange={set("email")}
              required
              autoComplete="email"
              spellCheck={false}
              placeholder="you@example.com"
            />
          </div>

          <div className="field">
            <label htmlFor="rpassword">Password</label>
            <PasswordInput
              id="rpassword"
              value={form.password}
              onChange={set("password")}
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Create a password"
            />
            <span className="hint">At least 8 characters.</span>
          </div>

          <div className="field">
            <label htmlFor="rstream">Stream</label>
            <ThemedSelect
              id="rstream"
              value={form.stream || activeStream?.id || ""}
              disabled={catalogLoading && !streams.length}
              placeholder={catalogLoading ? "Loading streams…" : "Select a stream…"}
              options={streams.map((s) => ({ value: s.id, label: s.name }))}
              onChange={handleStreamChange}
            />
          </div>

          <div className="grid course-year-grid">
            <div className="field">
              <label htmlFor="dept">Course / Focus</label>
              <SearchableCombobox
                id="dept"
                value={form.department}
                onChange={(val) => setForm((f) => ({ ...f, department: val }))}
                onSelectOption={handleSelectCourse}
                options={courseOptions}
                placeholder={catalogLoading ? "Loading courses…" : "Search or type course…"}
              />
            </div>
            <div className="field">
              <label htmlFor="year">{yearLabel}</label>
              <ThemedSelect
                id="year"
                value={form.year}
                options={yearOptions}
                onChange={(val) => setForm((f) => ({ ...f, year: val }))}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="subject-search" style={{ marginBottom: 10 }}>
              Subjects you&apos;re studying{" "}
              <span className="muted" style={{ fontWeight: 400 }}>
                ({subjects.length}/12)
              </span>
            </label>
            <div className="subject-chips-wrap">
              <AnimatePresence initial={false}>
                {[...new Set([...catalogSubjects, ...subjects])].map((s) => {
                  const isOn = subjects.includes(s);
                  return (
                    <m.button
                      key={s}
                      layout
                      type="button"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      whileTap={{ scale: 0.95 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className={`chip ${isOn ? "on" : ""}`}
                      onClick={() => toggleSubject(s)}
                    >
                      {s}
                      {isOn && <X size={12} style={{ marginLeft: 5, flexShrink: 0 }} />}
                    </m.button>
                  );
                })}
              </AnimatePresence>
            </div>
            <SearchableSubjectPicker
              id="subject-search"
              options={allSubjectOptions}
              selected={subjects}
              onAdd={addSubject}
              placeholder={catalogLoading ? "Loading subjects…" : "Search or add a subject…"}
            />
          </div>

          <div className="field">
            <label style={{ marginBottom: 10 }}>How do you learn best?</label>
            <div className="row wrap" style={{ gap: 8 }}>
              {STYLES.map((s) => (
                <m.button
                  key={s.id}
                  type="button"
                  title={s.hint}
                  whileTap={{ scale: 0.95 }}
                  className={`chip ${learningStyle === s.id ? "on" : ""}`}
                  onClick={() => setStyle(s.id)}
                >
                  {s.label}
                </m.button>
              ))}
            </div>
          </div>

          <button className="btn full" type="submit" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" /> Creating account…
              </>
            ) : (
              "Create account"
            )}
          </button>

          <p className="muted" style={{ textAlign: "center", marginTop: 18, fontSize: 13 }}>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </m.form>
      </div>
    </div>
  );
}
