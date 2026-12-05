export interface NavRoute {
  href: string;
  label: string;
  shortLabel: string;
  iconName:
    | "Sparkles"
    | "ListTodo"
    | "Calendar"
    | "BookOpen"
    | "BarChart3"
    | "History"
    | "GraduationCap"
    | "Image"
    | "Settings";
  mobilePrimary?: boolean;
}

export const WORKSPACE_ROUTES: NavRoute[] = [
  { href: "/", label: "Focus Room", shortLabel: "Focus", iconName: "Sparkles", mobilePrimary: true },
  { href: "/planner", label: "Study Planner", shortLabel: "Planner", iconName: "ListTodo", mobilePrimary: true },
  { href: "/calendar", label: "Calendar", shortLabel: "Calendar", iconName: "Calendar" },
  { href: "/subjects", label: "Subjects", shortLabel: "Subjects", iconName: "BookOpen" },
  { href: "/insights", label: "Insights", shortLabel: "Insights", iconName: "BarChart3", mobilePrimary: true },
  { href: "/sessions", label: "Session History", shortLabel: "Sessions", iconName: "History" },
  { href: "/exams", label: "Exam Prep", shortLabel: "Exams", iconName: "GraduationCap" },
  { href: "/atmosphere", label: "Atmosphere Studio", shortLabel: "Atmosphere", iconName: "Image", mobilePrimary: true },
  { href: "/settings", label: "Settings", shortLabel: "Settings", iconName: "Settings" },
];
