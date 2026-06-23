import { create } from "zustand";
import type { IncidentType, PollInterval, SheetMode } from "./types";

type UiState = {
  selectedIncidentId: string | null;
  highlightedIncidentId: string | null;
  detailReturnMode: SheetMode;
  typeFilter: IncidentType;
  statusFilters: string[];
  search: string;
  sheetMode: SheetMode;
  pollInterval: PollInterval;
  hideEndedIncidents: boolean;
  notificationSound: boolean;
  markerPulse: boolean;
  reducedMotion: boolean;
  setSelectedIncident: (id: string | null, mode?: SheetMode) => void;
  setHighlightedIncident: (id: string | null) => void;
  setTypeFilter: (type: IncidentType) => void;
  toggleStatusFilter: (status: string) => void;
  clearStatusFilters: () => void;
  setSearch: (search: string) => void;
  setSheetMode: (mode: SheetMode) => void;
  setPollInterval: (interval: PollInterval) => void;
  setHideEndedIncidents: (enabled: boolean) => void;
  setNotificationSound: (enabled: boolean) => void;
  setMarkerPulse: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
};

function getDetailReturnMode(currentMode: SheetMode, fallback: SheetMode) {
  if (currentMode === "detail") return fallback;
  if (currentMode === "settings") return "preview";
  return currentMode;
}

export const useUiStore = create<UiState>((set) => ({
  selectedIncidentId: null,
  highlightedIncidentId: null,
  detailReturnMode: "preview",
  typeFilter: "전체",
  statusFilters: [],
  search: "",
  sheetMode: "preview",
  pollInterval: 30_000,
  hideEndedIncidents: true,
  notificationSound: true,
  markerPulse: true,
  reducedMotion: false,
  setSelectedIncident: (id, mode = "detail") =>
    set((state) => ({
      selectedIncidentId: id,
      highlightedIncidentId: id,
      detailReturnMode: id && mode === "detail" ? getDetailReturnMode(state.sheetMode, state.detailReturnMode) : state.detailReturnMode,
      sheetMode: id ? mode : "preview"
    })),
  setHighlightedIncident: (id) => set({ highlightedIncidentId: id }),
  setTypeFilter: (type) => set({ typeFilter: type }),
  toggleStatusFilter: (status) =>
    set((state) => ({
      statusFilters: state.statusFilters.includes(status)
        ? state.statusFilters.filter((item) => item !== status)
        : [...state.statusFilters, status]
    })),
  clearStatusFilters: () => set({ statusFilters: [] }),
  setSearch: (search) => set({ search }),
  setSheetMode: (mode) => set({ sheetMode: mode }),
  setPollInterval: (interval) => set({ pollInterval: interval }),
  setHideEndedIncidents: (enabled) => set({ hideEndedIncidents: enabled }),
  setNotificationSound: (enabled) => set({ notificationSound: enabled }),
  setMarkerPulse: (enabled) => set({ markerPulse: enabled }),
  setReducedMotion: (enabled) => set({ reducedMotion: enabled })
}));
