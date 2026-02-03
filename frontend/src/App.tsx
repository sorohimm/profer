import {
  lazy,
  Suspense,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import Dashboard from "./components/Dashboard";
import ProfileList from "./components/ProfileList";

const FlameGraphView = lazy(() => import("./components/FlameGraphView"));
const DiffView = lazy(() => import("./components/DiffView"));
const TargetDetailPage = lazy(() => import("./components/TargetDetailPage"));
const ProjectDetail = lazy(() => import("./components/ProjectDetail"));
const Projects = lazy(() => import("./components/Projects"));

type View =
  | "dashboard"
  | "profiles"
  | "flamegraph"
  | "diff"
  | "target-detail"
  | "projects"
  | "project-detail";

const VALID_VIEWS = new Set<View>([
  "dashboard",
  "profiles",
  "flamegraph",
  "diff",
  "target-detail",
  "projects",
  "project-detail",
]);

const PARAM_KEYS = [
  "targetId",
  "profileId",
  "baseId",
  "compareTargetId",
  "projectId",
  "tab",
] as const;

type ParamKey = (typeof PARAM_KEYS)[number];
type RouteParams = Partial<Record<ParamKey, string>>;

interface RouteState {
  view: View | null;
  rawView: string;
  params: RouteParams;
}

function parseHash(): RouteState {
  const hash = window.location.hash.slice(1);
  if (!hash) return { view: "dashboard", rawView: "dashboard", params: {} };

  const [viewPart, paramsPart] = hash.split("?");
  const rawView = viewPart || "dashboard";
  const view: View | null = VALID_VIEWS.has(rawView as View)
    ? (rawView as View)
    : null;

  const params: RouteParams = {};
  if (paramsPart) {
    const searchParams = new URLSearchParams(paramsPart);
    for (const key of PARAM_KEYS) {
      const value = searchParams.get(key);
      if (value) params[key] = value;
    }
  }

  return { view, rawView, params };
}

function buildHash(view: View, params?: RouteParams): string {
  let hash = `#${view}`;
  if (params && Object.keys(params).length > 0) {
    const searchParams = new URLSearchParams();
    for (const key of PARAM_KEYS) {
      const value = params[key];
      if (value) searchParams.set(key, value);
    }
    const paramsStr = searchParams.toString();
    if (paramsStr) hash += `?${paramsStr}`;
  }
  return hash;
}

function subscribeToHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function getHashSnapshot() {
  return window.location.hash;
}

function useHashRoute(): RouteState {
  const hash = useSyncExternalStore(subscribeToHash, getHashSnapshot);
  return useMemo(() => parseHash(), [hash]);
}

function navigateTo(view: View, params?: RouteParams) {
  window.location.hash = buildHash(view, params);
}

function AppContent() {
  const { view, rawView, params } = useHashRoute();

  const { targetId, profileId, baseId, compareTargetId, projectId, tab } =
    params;

  const viewComponents = useMemo(
    (): Record<View, ReactNode> => ({
      dashboard: (
        <Dashboard
          onNavigateToProfiles={() => navigateTo("profiles")}
          onNavigateToTarget={(id) => navigateTo("profiles", { targetId: id })}
          onNavigateToProjects={() => navigateTo("projects")}
        />
      ),
      profiles: (
        <ProfileList
          onSelectProfile={(id) => navigateTo("flamegraph", { profileId: id })}
          onCompare={(base, target) =>
            navigateTo("diff", { baseId: base, compareTargetId: target })
          }
        />
      ),
      "target-detail": (
        <TargetDetailPage
          targetId={targetId ?? ""}
          onSelectProfile={(id) => navigateTo("flamegraph", { profileId: id })}
          onCompare={(base, target) =>
            navigateTo("diff", { baseId: base, compareTargetId: target })
          }
        />
      ),
      flamegraph: <FlameGraphView profileId={profileId ?? null} />,
      diff: (
        <DiffView baseId={baseId ?? null} targetId={compareTargetId ?? null} />
      ),
      projects: (
        <Projects
          onSelectProject={(id) =>
            navigateTo("project-detail", { projectId: id })
          }
        />
      ),
      "project-detail": (
        <ProjectDetail
          projectId={projectId ?? "default"}
          initialTab={tab || "targets"}
          onNavigateToProfiles={() => navigateTo("profiles")}
          onBack={() => navigateTo("projects")}
        />
      ),
    }),
    [targetId, profileId, baseId, compareTargetId, projectId, tab],
  );

  const content = view ? viewComponents[view] : viewComponents["dashboard"];

  return (
    <div className="min-h-screen flex flex-col bg-linear-bg">
      <div className="fixed inset-0 organic-bg pointer-events-none" />

      <div className="relative z-10 min-h-screen flex flex-col">
        <Header />

        <div className="flex flex-1">
          <Sidebar
            currentView={view ?? rawView}
            onNavigate={(v) => navigateTo(v as View)}
          />

          <main className="flex-1 p-6 lg:p-8">
            <Suspense fallback={<LoadingFallback />}>
              <div className="animate-in">{content}</div>
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="loader" />
    </div>
  );
}

export default function App() {
  return <AppContent />;
}
