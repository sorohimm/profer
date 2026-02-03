import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutGridIcon,
  TargetIcon,
  FolderIcon,
  ArrowsSwapIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/ui/icons";
import { Tooltip } from "@/components/ui";

type View =
  | "dashboard"
  | "profiles"
  | "flamegraph"
  | "diff"
  | "projects"
  | "project-detail";

interface SidebarProps {
  currentView: string;
  onNavigate: (view: string) => void;
}

type MenuIcon = "layout-grid" | "target" | "diff" | "folder";

interface MenuItem {
  id: View;
  label: string;
  icon: MenuIcon;
}

interface MenuSection {
  title: string;
  items: MenuItem[];
}

const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";

const menuSections: MenuSection[] = [
  {
    title: "Observability",
    items: [
      { id: "dashboard", label: "Dashboard", icon: "layout-grid" },
      { id: "profiles", label: "Profiles", icon: "target" },
      { id: "diff", label: "Compare", icon: "diff" },
    ],
  },
  {
    title: "Infrastructure",
    items: [{ id: "projects", label: "Projects", icon: "folder" }],
  },
];

function Icon({
  name,
  className = "w-4 h-4",
}: {
  name: MenuIcon;
  className?: string;
}) {
  switch (name) {
    case "layout-grid":
      return <LayoutGridIcon className={className} />;
    case "target":
      return <TargetIcon className={className} />;
    case "diff":
      return <ArrowsSwapIcon className={className} />;
    case "folder":
      return <FolderIcon className={className} />;
  }
}

export default function Sidebar({ currentView, onNavigate }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });

  const sidebarRef = useRef<HTMLElement>(null);

  const isItemVisible = (_item: MenuItem): boolean => true;

  const isActive = (itemId: View): boolean => {
    if (currentView === itemId) return true;
    if (itemId === "projects" && currentView === "project-detail") return true;
    if (itemId === "profiles" && currentView === "target-detail") return true;
    return false;
  };

  const toggleCollapse = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const handleTransitionEnd = (e: TransitionEvent) => {
      if (e.propertyName === "width") {
        window.dispatchEvent(new Event("resize"));
      }
    };

    sidebar.addEventListener("transitionend", handleTransitionEnd);
    return () =>
      sidebar.removeEventListener("transitionend", handleTransitionEnd);
  }, []);

  return (
    <aside
      ref={sidebarRef}
      className={`sidebar ${isCollapsed ? "sidebar-collapsed" : "sidebar-expanded"}`}
    >
      {}
      <button
        onClick={toggleCollapse}
        className="sidebar-toggle"
        title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {isCollapsed ? (
          <ChevronRightIcon size={16} />
        ) : (
          <ChevronLeftIcon size={16} />
        )}
      </button>

      <nav className="sidebar-nav">
        {menuSections.map((section) => {
          const visibleItems = section.items.filter(isItemVisible);
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.title} className="sidebar-section">
              {}
              <div
                className={`sidebar-section-title ${isCollapsed ? "sidebar-hidden" : ""}`}
              >
                <span>{section.title}</span>
              </div>

              <div className="sidebar-section-items">
                {visibleItems.map((item) => (
                  <Tooltip
                    key={item.id}
                    label={item.label}
                    enabled={isCollapsed}
                  >
                    <button
                      onClick={() => onNavigate(item.id)}
                      className={`sidebar-item ${isActive(item.id) ? "sidebar-item-active" : ""}`}
                    >
                      <Icon name={item.icon} className="w-4 h-4" />
                      <span
                        className={`sidebar-item-label ${isCollapsed ? "sidebar-hidden" : ""}`}
                      >
                        {item.label}
                      </span>
                    </button>
                  </Tooltip>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
