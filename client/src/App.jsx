import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { useAuth } from "./context/AuthContext";
import Layout from "./components/Layout";
import HubLayout from "./components/HubLayout";
import { HUBS } from "./config/navConfig";
import { Skeleton } from "./components/ui";

const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Tutor = lazy(() => import("./pages/Tutor"));
const Quiz = lazy(() => import("./pages/Quiz"));
const Planner = lazy(() => import("./pages/Planner"));
const Assignments = lazy(() => import("./pages/Assignments"));
const Settings = lazy(() => import("./pages/Settings"));
const Mock = lazy(() => import("./pages/Mock"));
const Notes = lazy(() => import("./pages/Notes"));
const Flashcards = lazy(() => import("./pages/Flashcards"));
const Ops = lazy(() => import("./pages/Ops"));
const ShareCard = lazy(() => import("./pages/ShareCard"));
const ShareDeck = lazy(() => import("./pages/ShareDeck"));
const Me = lazy(() => import("./pages/Me"));
const About = lazy(() => import("./pages/About"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));

const TODAY_PANELS = { overview: Dashboard, planner: Planner, assignments: Assignments };
const TUTOR_PANELS = { chat: Tutor };
const LIBRARY_PANELS = { notes: Notes, flashcards: Flashcards };
const PRACTICE_PANELS = { mock: Mock, quiz: Quiz };

/** Redirects an old URL, keeping query params and router state. */
function Redirect({ to, params: extra }) {
  const { search, state } = useLocation();
  const params = new URLSearchParams(search);
  for (const [k, v] of Object.entries(extra || {})) params.set(k, v);
  const qs = params.toString();
  return <Navigate to={qs ? `${to}?${qs}` : to} state={state} replace />;
}

/** Old hub URLs (/study, /plan, ...) whose `?tab=` now lives elsewhere. */
function OldHub({ map, fallback }) {
  const tab = new URLSearchParams(useLocation().search).get("tab");
  const [to, params] = map[tab] || map[fallback];
  return <Redirect to={to} params={params} />;
}

const at = (to, tab, view) => [to, { ...(tab && { tab }), ...(view && { view }) }];
const OLD_STUDY = { notes: at("/library", "notes"), flashcards: at("/library", "flashcards"), learning: at("/me", "insights", "path") };
const OLD_PLAN = { planner: at("/", "planner"), assignments: at("/", "assignments") };
const OLD_PROGRESS = { overview: at("/me", "insights", "overview"), report: at("/me", "insights", "report"), career: at("/me", "career") };
const OLD_COMMUNITY = { groups: at("/me", "groups"), friends: at("/me", "friends"), classroom: at("/me", "insights") };

function Booting() {
  return (
    <div className="boot-shell" role="status" aria-label="Loading EduMind AI">
      <div className="boot-card">
        <div className="boot-brand-row">
          <div className="boot-logo-mark" aria-hidden="true" />
          <Skeleton h={18} w={132} />
        </div>
        <Skeleton h={14} rows={3} />
        <div className="boot-grid">
          <Skeleton h={58} />
          <Skeleton h={58} />
        </div>
      </div>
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
  const { user } = useAuth();
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion={user?.accessibility?.reducedMotion ? "always" : "user"}>
        <Suspense fallback={<div style={{ padding: 24 }}><Skeleton rows={5} /></div>}>
          <Routes>
            <Route path="/login" element={<RedirectIfAuthed><Login /></RedirectIfAuthed>} />
            <Route path="/register" element={<RedirectIfAuthed><Register /></RedirectIfAuthed>} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/share/:slug" element={<ShareCard />} />
            <Route path="/share/deck/:slug" element={<ShareDeck />} />
            <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />

            <Route element={<RequireAuth><Layout /></RequireAuth>}>
              <Route index element={<HubLayout hub={HUBS.today} panels={TODAY_PANELS} />} />
              <Route path="tutor" element={<HubLayout hub={HUBS.tutor} panels={TUTOR_PANELS} />} />
              <Route path="library" element={<HubLayout hub={HUBS.library} panels={LIBRARY_PANELS} />} />
              <Route path="practice" element={<HubLayout hub={HUBS.practice} panels={PRACTICE_PANELS} />} />
              <Route path="me" element={<Me />} />
              <Route path="about" element={<About />} />

              {/* Old URLs keep working */}
              <Route path="study" element={<OldHub map={OLD_STUDY} fallback="notes" />} />
              <Route path="plan" element={<OldHub map={OLD_PLAN} fallback="planner" />} />
              <Route path="progress" element={<OldHub map={OLD_PROGRESS} fallback="overview" />} />
              <Route path="community" element={<OldHub map={OLD_COMMUNITY} fallback="groups" />} />
              <Route path="notes" element={<Redirect to="/library" params={{ tab: "notes" }} />} />
              <Route path="flashcards" element={<Redirect to="/library" params={{ tab: "flashcards" }} />} />
              <Route path="learning" element={<Redirect to="/me" params={{ tab: "insights", view: "path" }} />} />
              <Route path="planner" element={<Redirect to="/" params={{ tab: "planner" }} />} />
              <Route path="mock" element={<Redirect to="/practice" params={{ tab: "mock" }} />} />
              <Route path="quiz" element={<Redirect to="/practice" params={{ tab: "quiz" }} />} />
              <Route path="assignments" element={<Redirect to="/" params={{ tab: "assignments" }} />} />
              <Route path="report" element={<Redirect to="/me" params={{ tab: "insights", view: "report" }} />} />
              <Route path="career" element={<Redirect to="/me" params={{ tab: "career" }} />} />
              <Route path="groups" element={<Redirect to="/me" params={{ tab: "groups" }} />} />
              <Route path="friends" element={<Redirect to="/me" params={{ tab: "friends" }} />} />
              <Route path="classroom" element={<Redirect to="/me" params={{ tab: "insights" }} />} />
              <Route path="doubts" element={<Redirect to="/tutor" params={{ tab: "chat" }} />} />

              <Route path="ops" element={<Ops />} />
              <Route path="settings" element={<Settings />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </MotionConfig>
    </LazyMotion>
  );
}
