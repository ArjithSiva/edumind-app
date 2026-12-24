import {
  Home, BookOpen, Layers, ClipboardCheck, CalendarDays, BarChart3, Users, User,
  Settings, Info, Activity, FileUp, HelpCircle, FileText, Compass,
} from "lucide-react";

/**
 * Single source of truth for EduMind AI navigation (five sections):
 * Today, Tutor, Library, Practice, Me. Desktop sidebar and mobile bar show the same five.
 * Settings, About and Ops are reached from Me.
 */

export const HUBS = {
  today: {
    id: "today", to: "/", end: true, label: "Today", icon: Home,
    title: "Today", sub: "What to study now", defaultTab: "overview",
    tabs: [
      { id: "overview", label: "Overview", icon: Home, sub: "Your learning at a glance" },
      { id: "planner", label: "Planner", icon: CalendarDays, sub: "A plan built from how you actually perform" },
      { id: "assignments", label: "Assignments", icon: FileText, sub: "Briefs, tasks and marking schemes" },
    ],
  },
  tutor: {
    id: "tutor", to: "/tutor", label: "Tutor", icon: BookOpen,
    title: "AI Tutor", sub: "Ask anything, including doubts", defaultTab: "chat",
    tabs: [{ id: "chat", label: "Chat", icon: BookOpen, sub: "Concepts explained at your level" }],
  },
  library: {
    id: "library", to: "/library", label: "Library", icon: Layers,
    title: "Library", sub: "Your notes and flashcards", defaultTab: "notes",
    tabs: [
      { id: "notes", label: "Notes", icon: FileUp, sub: "PDFs, scans and pasted notes" },
      { id: "flashcards", label: "Flashcards", icon: Layers, sub: "Spaced-repetition review deck" },
    ],
  },
  practice: {
    id: "practice", to: "/practice", label: "Practice", icon: ClipboardCheck,
    title: "Practice", sub: "Quizzes and timed mocks", defaultTab: "mock",
    tabs: [
      { id: "mock", label: "Mock Arena", icon: ClipboardCheck, sub: "Timed aptitude, technical and HR mocks" },
      { id: "quiz", label: "Quick Quiz", icon: HelpCircle, sub: "Practice questions, graded instantly" },
    ],
  },
  me: {
    id: "me", to: "/me", label: "Me", icon: User,
    title: "Me", sub: "Progress, career and people", defaultTab: "insights",
    tabs: [
      { id: "insights", label: "Insights", icon: BarChart3, sub: "Progress, weekly report and learning path" },
      { id: "career", label: "Career", icon: Compass, sub: "Roles matched to your strengths" },
      { id: "friends", label: "Friends", icon: Users, sub: "Duo streaks, leaderboard and badges" },
      { id: "groups", label: "Groups", icon: Users, sub: "Invite-code study groups" },
    ],
  },
};

export const SETTINGS_ITEM = {
  to: "/settings", label: "Settings", icon: Settings,
  title: "Settings", sub: "Your learning profile and preferences",
};

export const ABOUT_ITEM = {
  to: "/about", label: "About", icon: Info,
  title: "About EduMind", sub: "Platform overview & credits",
};

export const OPS_ITEM = {
  to: "/ops", label: "Owner Ops", icon: Activity,
  title: "Owner Ops", sub: "Provider health, latency & feature flags",
};

export const NAV_ITEMS = Object.values(HUBS);

/** Flat metadata list for topbar title/subtitle lookup in Layout.jsx. */
export const ALL_NAV_META = [...NAV_ITEMS, SETTINGS_ITEM, ABOUT_ITEM, OPS_ITEM];

/** CommandPalette entries for every section and sub-tab. */
export function buildNavCommands(isAdmin = false) {
  const cmds = [];
  for (const hub of NAV_ITEMS) {
    cmds.push({ id: `nav-hub-${hub.id}`, label: `Go to ${hub.label}`, group: "Navigate", to: hub.to });
    if (hub.tabs.length < 2) continue;
    for (const tab of hub.tabs) {
      cmds.push({ id: `nav-${hub.id}-${tab.id}`, label: `${hub.label} · ${tab.label}`, group: "Tabs", to: `${hub.to}?tab=${tab.id}` });
    }
  }
  cmds.push(
    { id: "nav-settings", label: "Go to Settings", group: "Navigate", to: "/settings" },
    { id: "nav-about", label: "Go to About", group: "Navigate", to: "/about" }
  );
  if (isAdmin) cmds.push({ id: "nav-ops", label: "Go to Owner Ops", group: "Navigate", to: "/ops" });
  return cmds;
}
