import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import Layout from "./components/Layout";
import { Skeleton } from "./components/ui";

const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Tutor = lazy(() => import("./pages/Tutor"));
const Quiz = lazy(() => import("./pages/Quiz"));
const Planner = lazy(() => import("./pages/Planner"));
const Progress = lazy(() => import("./pages/Progress"));
const Career = lazy(() => import("./pages/Career"));
const Assignments = lazy(() => import("./pages/Assignments"));
const Doubts = lazy(() => import("./pages/Doubts"));
const Settings = lazy(() => import("./pages/Settings"));
const Learning = lazy(() => import("./pages/Learning"));
const Friends = lazy(() => import("./pages/Friends"));
const Mock = lazy(() => import("./pages/Mock"));
const Notes = lazy(() => import("./pages/Notes"));
const Groups = lazy(() => import("./pages/Groups"));
const Flashcards = lazy(() => import("./pages/Flashcards"));
const WeeklyReport = lazy(() => import("./pages/WeeklyReport"));
const Ops = lazy(() => import("./pages/Ops"));
const ShareCard = lazy(() => import("./pages/ShareCard"));
const Classroom = lazy(() => import("./pages/Classroom"));
const About = lazy(() => import("./pages/About"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));

function Booting() {
  return (
    <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", gap: 14 }}>
      <span className="spinner" style={{ width: 26, height: 26, color: "var(--brand)" }} />
      <p className="muted" style={{ fontSize: 13 }}>Loading EduMind…</p>
    </div>
  );
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Booting />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

function RedirectIfAuthed({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Booting />;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}><Skeleton rows={5} /></div>}>
      <Routes>
      <Route path="/login" element={<RedirectIfAuthed><Login /></RedirectIfAuthed>} />
      <Route path="/register" element={<RedirectIfAuthed><Register /></RedirectIfAuthed>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/share/:slug" element={<ShareCard />} />
      <Route path="/about" element={<About />} />
      <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />

      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="tutor" element={<Tutor />} />
        <Route path="quiz" element={<Quiz />} />
        <Route path="planner" element={<Planner />} />
        <Route path="progress" element={<Progress />} />
        <Route path="career" element={<Career />} />
        <Route path="assignments" element={<Assignments />} />
        <Route path="doubts" element={<Doubts />} />
        <Route path="learning" element={<Learning />} />
        <Route path="friends" element={<Friends />} />
        <Route path="mock" element={<Mock />} />
        <Route path="notes" element={<Notes />} />
        <Route path="groups" element={<Groups />} />
        <Route path="flashcards" element={<Flashcards />} />
        <Route path="report" element={<WeeklyReport />} />
        <Route path="classroom" element={<Classroom />} />
        <Route path="ops" element={<Ops />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
