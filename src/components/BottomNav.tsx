import { Bell, List, Map, Settings, Siren } from "lucide-react";
import type { Incident } from "../lib/types";
import { useUiStore } from "../lib/store";

export function BottomNav({ incidents }: { incidents: Incident[] }) {
  const sheetMode = useUiStore((state) => state.sheetMode);
  const setSheetMode = useUiStore((state) => state.setSheetMode);
  const setSelectedIncident = useUiStore((state) => state.setSelectedIncident);

  function openLatestIncident() {
    const latest = incidents[0];
    if (latest) {
      setSelectedIncident(latest.id, "detail");
      return;
    }
    setSheetMode("preview");
  }

  return (
    <nav className="bottom-nav" aria-label="하단 탐색">
      <button className={sheetMode === "preview" ? "is-active" : ""} onClick={() => setSheetMode("preview")}>
        <Map size={21} />
        지도
      </button>
      <button className={sheetMode === "list" ? "is-active" : ""} onClick={() => setSheetMode("list")}>
        <List size={21} />
        목록
      </button>
      <button className={`nav-emergency ${sheetMode === "detail" ? "is-active" : ""}`} onClick={openLatestIncident}>
        <Siren size={28} />
        <span>119</span>
      </button>
      <button className={sheetMode === "alerts" ? "is-active" : ""} onClick={() => setSheetMode("alerts")}>
        <Bell size={21} />
        알림
      </button>
      <button className={sheetMode === "settings" ? "is-active" : ""} onClick={() => setSheetMode("settings")}>
        <Settings size={21} />
        설정
      </button>
    </nav>
  );
}
