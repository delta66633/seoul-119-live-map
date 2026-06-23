import { Activity, TimerReset, X, Zap } from "lucide-react";
import type { PollInterval } from "../lib/types";
import { useUiStore } from "../lib/store";

const POLL_OPTIONS: Array<{ label: string; value: PollInterval }> = [
  { label: "15s", value: 15_000 },
  { label: "30s", value: 30_000 },
  { label: "60s", value: 60_000 },
  { label: "5min", value: 300_000 }
];

export function SettingsPanel() {
  const sheetMode = useUiStore((state) => state.sheetMode);
  const setSheetMode = useUiStore((state) => state.setSheetMode);
  const pollInterval = useUiStore((state) => state.pollInterval);
  const setPollInterval = useUiStore((state) => state.setPollInterval);
  const hideEndedIncidents = useUiStore((state) => state.hideEndedIncidents);
  const setHideEndedIncidents = useUiStore((state) => state.setHideEndedIncidents);
  const notificationSound = useUiStore((state) => state.notificationSound);
  const setNotificationSound = useUiStore((state) => state.setNotificationSound);
  const markerPulse = useUiStore((state) => state.markerPulse);
  const setMarkerPulse = useUiStore((state) => state.setMarkerPulse);
  const reducedMotion = useUiStore((state) => state.reducedMotion);
  const setReducedMotion = useUiStore((state) => state.setReducedMotion);

  return (
    <aside className={`settings-panel ${sheetMode === "settings" ? "is-open" : ""}`} aria-label="설정">
      <div className="settings-title">
        <span>
          <Zap size={16} />
          시스템
        </span>
        <button className="icon-btn small" onClick={() => setSheetMode("preview")} aria-label="설정 닫기">
          <X size={17} />
        </button>
      </div>
      <div className="poll-options">
        <span>
          <TimerReset size={15} /> 갱신
        </span>
        {POLL_OPTIONS.map((option) => (
          <button
            key={option.value}
            className={pollInterval === option.value ? "is-active" : ""}
            onClick={() => setPollInterval(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={hideEndedIncidents}
          onChange={(event) => setHideEndedIncidents(event.target.checked)}
        />
        종료 상태 숨김
      </label>
      <label>
        <input
          type="checkbox"
          checked={notificationSound}
          onChange={(event) => setNotificationSound(event.target.checked)}
        />
        알림 사운드
      </label>
      <label>
        <input type="checkbox" checked={markerPulse} onChange={(event) => setMarkerPulse(event.target.checked)} />
        마커 펄스
      </label>
      <label>
        <input type="checkbox" checked={reducedMotion} onChange={(event) => setReducedMotion(event.target.checked)} />
        모션 줄이기
      </label>
      <span className="settings-foot">
        <Activity size={13} /> 브라우저 직접 API polling
      </span>
    </aside>
  );
}
