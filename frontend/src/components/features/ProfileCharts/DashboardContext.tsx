import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type { DashboardState, PanelAction } from "@/types/dashboard.ts";

interface DashboardContextValue extends DashboardState {
  toggleEditMode: () => void;
  setSelectedPanel: (panelId: string | null) => void;
  setSoloPanel: (panelId: string | null) => void;
  handlePanelAction: (action: PanelAction) => void;
  onPanelAction?: (action: PanelAction) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

interface DashboardProviderProps {
  children: ReactNode;
  onPanelAction?: (action: PanelAction) => void;
}

export function DashboardProvider({
  children,
  onPanelAction,
}: DashboardProviderProps) {
  const [state, setState] = useState<DashboardState>({
    isEditMode: false,
    selectedPanelId: null,
    soloPanelId: null,
  });

  const toggleEditMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isEditMode: !prev.isEditMode,
      selectedPanelId: null,
    }));
  }, []);

  const setSelectedPanel = useCallback((panelId: string | null) => {
    setState((prev) => ({ ...prev, selectedPanelId: panelId }));
  }, []);

  const setSoloPanel = useCallback((panelId: string | null) => {
    setState((prev) => ({ ...prev, soloPanelId: panelId }));
  }, []);

  const handlePanelAction = useCallback(
    (action: PanelAction) => {
      if (action.type === "view") {
        setSoloPanel(action.panelId);
      } else {
        onPanelAction?.(action);
      }
    },
    [onPanelAction, setSoloPanel],
  );

  const value: DashboardContextValue = {
    ...state,
    toggleEditMode,
    setSelectedPanel,
    setSoloPanel,
    handlePanelAction,
    onPanelAction,
  };

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error("useDashboard must be used within a DashboardProvider");
  }
  return context;
}

export { DashboardContext };
