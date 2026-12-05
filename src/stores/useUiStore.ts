import { create } from "zustand";

export type FocusDrawerTab =
  | null
  | "tasks"
  | "audio"
  | "atmosphere"
  | "progress"
  | "presets"
  | "manual";

interface UiState {
  zenMode: boolean;
  zenControlsHidden: boolean;
  commandPaletteOpen: boolean;
  sidebarCollapsed: boolean;
  activeFocusDrawer: FocusDrawerTab;
  saveDialogOpen: boolean;
  setZenMode: (enabled: boolean) => void;
  toggleZenMode: () => void;
  setZenControlsHidden: (hidden: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleCommandPalette: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  setActiveFocusDrawer: (drawer: FocusDrawerTab) => void;
  setSaveDialogOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  zenMode: false,
  zenControlsHidden: false,
  commandPaletteOpen: false,
  sidebarCollapsed: false,
  activeFocusDrawer: null,
  saveDialogOpen: false,
  setZenMode: (zenMode) => set({ zenMode, zenControlsHidden: false }),
  toggleZenMode: () =>
    set((state) => ({ zenMode: !state.zenMode, zenControlsHidden: false })),
  setZenControlsHidden: (zenControlsHidden) => set({ zenControlsHidden }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  toggleCommandPalette: () =>
    set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  toggleSidebarCollapsed: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setActiveFocusDrawer: (activeFocusDrawer) => set({ activeFocusDrawer }),
  setSaveDialogOpen: (saveDialogOpen) => set({ saveDialogOpen }),
}));
