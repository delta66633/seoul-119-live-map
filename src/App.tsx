import { type CSSProperties, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { AlertTriangle, WifiOff } from "lucide-react";
import { BottomNav } from "./components/BottomNav";
import { Hud } from "./components/Hud";
import { IncidentMap } from "./components/IncidentMap";
import { IncidentSheet } from "./components/IncidentSheet";
import { SettingsPanel } from "./components/SettingsPanel";
import {
  fetchIncidentRows,
  filterIncidents,
  findIncidentChanges,
  formatFullDateTime,
  getObservedStatuses,
  normalizeIncidentSet,
  typeTone
} from "./lib/incidents";
import { useUiStore } from "./lib/store";
import { playIncidentSound, primeNotificationSound } from "./lib/sound";
import type { Incident } from "./lib/types";

export function App() {
  const pageVisible = usePageVisible();
  const pollInterval = useUiStore((state) => state.pollInterval);
  const typeFilter = useUiStore((state) => state.typeFilter);
  const statusFilters = useUiStore((state) => state.statusFilters);
  const search = useUiStore((state) => state.search);
  const hideEndedIncidents = useUiStore((state) => state.hideEndedIncidents);
  const notificationSound = useUiStore((state) => state.notificationSound);
  const sheetMode = useUiStore((state) => state.sheetMode);
  const setSelectedIncident = useUiStore((state) => state.setSelectedIncident);
  const previousIncidentsRef = useRef<Incident[] | undefined>(undefined);

  const query = useQuery({
    queryKey: ["incidents"],
    queryFn: ({ signal }) => fetchIncidentRows(signal),
    refetchInterval: pageVisible ? pollInterval : 300_000
  });

  const incidents = useMemo(
    () => normalizeIncidentSet(query.data?.object ?? []),
    [query.data?.object]
  );

  const filteredIncidents = useMemo(
    () => filterIncidents(incidents, { type: typeFilter, statuses: statusFilters, search, hideEnded: hideEndedIncidents }),
    [hideEndedIncidents, incidents, search, statusFilters, typeFilter]
  );

  const observedStatuses = useMemo(() => getObservedStatuses(incidents), [incidents]);

  useEffect(() => {
    if (!notificationSound) return;

    const primeSound = () => void primeNotificationSound();
    window.addEventListener("pointerdown", primeSound, { once: true, passive: true });
    window.addEventListener("keydown", primeSound, { once: true });

    return () => {
      window.removeEventListener("pointerdown", primeSound);
      window.removeEventListener("keydown", primeSound);
    };
  }, [notificationSound]);

  useEffect(() => {
    if (incidents.length === 0) return;
    const previous = previousIncidentsRef.current;
    const changes = findIncidentChanges(previous, incidents);
    previousIncidentsRef.current = incidents;

    if (!previous || changes.length === 0) return;

    if (notificationSound) {
      void playIncidentSound(changes.some((change) => change.kind === "new") ? "new" : "updated");
    }

    for (const change of changes) {
      const incident = change.incident;
      toast.custom(
        (id) => (
          <IncidentToast
            incident={incident}
            kind={change.kind}
            onOpen={() => {
              toast.dismiss(id);
              setSelectedIncident(incident.id, "detail");
            }}
          />
        ),
        { duration: 6500, position: "top-center" }
      );
    }
  }, [incidents, notificationSound, setSelectedIncident]);

  return (
    <main className={`app-shell mode-${sheetMode}`}>
      <IncidentMap incidents={filteredIncidents} />
      <div className="scanline" aria-hidden="true" />
      <Hud
        totalCount={incidents.length}
        filteredCount={filteredIncidents.length}
        incidents={incidents}
        isFetching={query.isFetching}
        error={query.error}
        refetch={() => void query.refetch()}
      />
      <SettingsPanel />
      <IncidentSheet incidents={filteredIncidents} statuses={observedStatuses} />
      <BottomNav incidents={filteredIncidents} />
      <SystemFooter
        lines={query.data?.lines ?? 0}
        apiTime={query.data?.time}
        visible={pageVisible}
        error={query.error}
      />
      <Toaster
        className="incident-toaster"
        toastOptions={{
          unstyled: true
        }}
      />
    </main>
  );
}

function IncidentToast({
  incident,
  kind,
  onOpen
}: {
  incident: Incident;
  kind: "new" | "updated";
  onOpen: () => void;
}) {
  const tone = typeTone(incident.type);
  const dragStartY = useRef<number | null>(null);
  const dragYRef = useRef(0);
  const [dragY, setDragY] = useState(0);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    dragStartY.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragStartY.current === null) return;
    const nextDragY = Math.min(0, event.clientY - dragStartY.current);
    dragYRef.current = nextDragY;
    setDragY(nextDragY);
  }

  function onPointerEnd() {
    const shouldDismiss = dragYRef.current <= -38;
    dragStartY.current = null;
    dragYRef.current = 0;
    setDragY(0);
    if (shouldDismiss) toast.dismiss();
  }

  const style = {
    transform: dragY ? `translate3d(0, ${dragY}px, 0)` : undefined,
    opacity: dragY ? Math.max(0.35, 1 + dragY / 90) : undefined
  } satisfies CSSProperties;

  return (
    <div
      className={`ios-toast ${tone.className} ${dragY ? "is-dragging" : ""}`}
      data-testid="incident-toast"
      role="status"
      aria-live="polite"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerCancel={onPointerEnd}
      onPointerUp={onPointerEnd}
      style={style}
    >
      <span className="toast-logo">119</span>
      <span className="toast-copy">
        <strong>{kind === "new" ? "신규 사건 업데이트" : "사건 상태 업데이트"}</strong>
        <em>
          {incident.type} · {incident.address1 || incident.districtName}
        </em>
        <small>
          {incident.detail || "내용 없음"} · {incident.status} · {incident.occurredLabel}
          {incident.occurredAgoLabel ? ` (${incident.occurredAgoLabel})` : ""}
        </small>
      </span>
      <button
        className={`toast-open ${tone.className}`}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpen();
        }}
        aria-label="알림 사건 보기"
      >
        {tone.icon}
      </button>
    </div>
  );
}

function SystemFooter({
  lines,
  apiTime,
  visible,
  error
}: {
  lines: number;
  apiTime?: number;
  visible: boolean;
  error: Error | null;
}) {
  return (
    <footer className="system-footer">
      <span>
        <AlertTriangle size={13} /> API lines {lines.toLocaleString()}
      </span>
      <span>{apiTime ? formatFullDateTime(String(apiTime).slice(0, 14)) : "live polling"}</span>
      <span className={visible ? "online" : "idle"}>
        <WifiOff size={13} /> {error ? "연결 오류" : visible ? "active" : "background"}
      </span>
    </footer>
  );
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return visible;
}
