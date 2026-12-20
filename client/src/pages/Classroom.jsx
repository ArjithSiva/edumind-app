import { useEffect, useState } from "react";
import { GraduationCap, Plus, Users, UserPlus } from "lucide-react";
import { api, errMsg } from "../api";
import { Banner, Empty, Page, Skeleton } from "../components/ui";

export default function Classroom() {
  const [data, setData] = useState({ role: "student", teaching: [], enrolled: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [subjectId, setSubjectId] = useState("general");
  const [inviteCode, setInviteCode] = useState("");
  const [roster, setRoster] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/api/classroom");
      setData(res.data);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createClassroom = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post("/api/classroom", { name: name.trim(), subjectId: subjectId.trim() || "general" });
      setName("");
      await load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const joinClassroom = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    try {
      await api.post("/api/classroom/join", { inviteCode: inviteCode.trim() });
      setInviteCode("");
      await load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const viewRoster = async (id) => {
    try {
      const res = await api.get(`/api/classroom/${id}/roster`);
      setRoster(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  if (loading) return <Page><Skeleton rows={4} /></Page>;

  return (
    <Page>
    <div className="stack">
      {error && <Banner kind="error">{error}</Banner>}

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <section className="card pad">
          <h3 style={{ margin: "0 0 10px", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
            <UserPlus size={16} /> Join a Classroom
          </h3>
          <form onSubmit={joinClassroom} style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              placeholder="Invite code (e.g. CLS-A1B2C3)"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              required
            />
            <button type="submit" className="btn primary sm">Join</button>
          </form>
        </section>

        <section className="card pad">
          <h3 style={{ margin: "0 0 10px", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
            <Plus size={16} /> Create Classroom (Teacher)
          </h3>
          <form onSubmit={createClassroom} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              className="input"
              placeholder="Classroom name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <input
              className="input"
              style={{ maxWidth: 140 }}
              placeholder="Subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            />
            <button type="submit" className="btn primary sm">Create</button>
          </form>
        </section>
      </div>

      {data.teaching.length > 0 && (
        <section className="card pad">
          <h3 style={{ margin: "0 0 10px", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
            <GraduationCap size={16} /> Classrooms You Teach
          </h3>
          <div style={{ display: "grid", gap: 8 }}>
            {data.teaching.map((c) => (
              <div key={c._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10 }}>
                <div>
                  <strong>{c.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>Invite code: <code>{c.inviteCode}</code> · {c.subjectId}</div>
                </div>
                <button type="button" className="btn ghost sm" onClick={() => viewRoster(c._id)}>
                  <Users size={14} /> Roster
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {roster && (
        <section className="card pad">
          <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>Roster: {roster.classroom.name} ({roster.roster.length})</h3>
          {roster.roster.length === 0 ? (
            <Empty title="No students yet" body={`Share invite code ${roster.classroom.inviteCode} with your students.`} />
          ) : (
            <div style={{ display: "grid", gap: 6 }}>
              {roster.roster.map((s) => (
                <div key={s._id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 8 }}>
                  <span>{s.name} {s.username ? `(@${s.username})` : ""}</span>
                  <span className="muted" style={{ fontSize: 12 }}>Lvl {s.level} · {s.streak}d streak · {s.studyMinutes}m</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="card pad">
        <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>Enrolled Classrooms</h3>
        {data.enrolled.length === 0 ? (
          <Empty title="Not enrolled in any classroom" body="Ask your teacher for an invite code to join." />
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {data.enrolled.map((c) => (
              <div key={c._id} style={{ padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10 }}>
                <strong>{c.name}</strong>
                <div className="muted" style={{ fontSize: 12 }}>{c.subjectId}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
    </Page>
  );
}
