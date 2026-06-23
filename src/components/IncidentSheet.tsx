import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence, motion } from "motion/react";
import { Bell, ChevronRight, Copy, ExternalLink, List, Map, MapPin, Radio, Search, X } from "lucide-react";
import type { Incident, IncidentType } from "../lib/types";
import { formatFullDateTime, INCIDENT_API_URL, sortIncidentsByAlertTime, statusClass, typeTone } from "../lib/incidents";
import { useUiStore } from "../lib/store";

const TYPE_FILTERS: IncidentType[] = ["전체", "화재", "구조", "구급", "기타"];

type Props = {
  incidents: Incident[];
  statuses: string[];
};

export function IncidentSheet({ incidents, statuses }: Props) {
  const sheetMode = useUiStore((state) => state.sheetMode);
  const selectedIncidentId = useUiStore((state) => state.selectedIncidentId);
  const detailReturnMode = useUiStore((state) => state.detailReturnMode);
  const typeFilter = useUiStore((state) => state.typeFilter);
  const statusFilters = useUiStore((state) => state.statusFilters);
  const search = useUiStore((state) => state.search);
  const setTypeFilter = useUiStore((state) => state.setTypeFilter);
  const setSheetMode = useUiStore((state) => state.setSheetMode);
  const setSelectedIncident = useUiStore((state) => state.setSelectedIncident);
  const setSearch = useUiStore((state) => state.setSearch);
  const toggleStatusFilter = useUiStore((state) => state.toggleStatusFilter);
  const clearStatusFilters = useUiStore((state) => state.clearStatusFilters);
  const selectedIncident = incidents.find((incident) => incident.id === selectedIncidentId) ?? incidents[0];
  const listIncidents = useMemo(
    () => (sheetMode === "alerts" ? sortIncidentsByAlertTime(incidents) : incidents),
    [incidents, sheetMode]
  );
  const parentRef = useRef<HTMLDivElement | null>(null);
  const rowVirtualizer = useVirtualizer({
    count: listIncidents.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 82,
    overscan: 7
  });

  useEffect(() => {
    if (!selectedIncidentId) return;
    const index = listIncidents.findIndex((incident) => incident.id === selectedIncidentId);
    if (index >= 0) rowVirtualizer.scrollToIndex(index, { align: "center" });
  }, [listIncidents, rowVirtualizer, selectedIncidentId]);

  const previewItems = useMemo(() => incidents.slice(0, 3), [incidents]);
  const sheetClass = `incident-sheet sheet-${sheetMode}`;
  const listTitle = sheetMode === "alerts" ? "알림 로그" : "전체 사건 목록";
  const listIcon = sheetMode === "alerts" ? <Bell size={17} /> : <List size={17} />;

  return (
    <motion.section
      className={sheetClass}
      initial={false}
      animate={{ y: 0 }}
      transition={{ type: "spring", stiffness: 360, damping: 34 }}
      aria-label="사건 목록과 상세"
    >
      {sheetMode === "preview" ? (
        <div className="sheet-preview">
          <div className="sheet-title-row">
            <div>
              <span className="section-kicker">최신 사건</span>
              <strong>{incidents.length.toLocaleString()}건 표시</strong>
            </div>
            <button className="text-btn" onClick={() => setSheetMode("list")}>
              전체목록
            </button>
          </div>
          {previewItems.slice(0, 1).map((incident) => (
            <IncidentRow key={incident.id} incident={incident} compact onSelect={() => setSelectedIncident(incident.id, "detail")} />
          ))}
        </div>
      ) : null}

      {sheetMode === "list" || sheetMode === "alerts" ? (
        <div className="sheet-body list-body">
          <PanelHeader
            icon={listIcon}
            title={listTitle}
            subtitle={`${listIncidents.length.toLocaleString()}건`}
            onMap={() => setSheetMode("preview")}
          />

          <div className="filter-row panel-filters" role="tablist" aria-label="사건 종류 필터">
            {TYPE_FILTERS.map((type) => (
              <button
                key={type}
                className={`filter-pill ${typeFilter === type ? "is-active" : ""}`}
                onClick={() => setTypeFilter(type)}
              >
                {type}
              </button>
            ))}
          </div>

          <label className="search-box panel-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="사건ID, 주소, 내용, 소방서 검색"
            />
          </label>

          <div className="status-scroll" aria-label="상태 필터">
            <button className={`status-filter ${statusFilters.length === 0 ? "is-active" : ""}`} onClick={clearStatusFilters}>
              전체
            </button>
            {statuses.map((status) => (
              <button
                key={status}
                className={`status-filter ${statusClass(status)} ${statusFilters.includes(status) ? "is-active" : ""}`}
                onClick={() => toggleStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="list-pane" ref={parentRef}>
            <div className="virtual-spacer" style={{ height: rowVirtualizer.getTotalSize() }}>
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const incident = listIncidents[virtualRow.index];
                return (
                  <div
                    className="virtual-row"
                    key={incident.id}
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                  >
                    <IncidentRow
                      incident={incident}
                      selected={incident.id === selectedIncidentId}
                      onSelect={() => setSelectedIncident(incident.id, "detail")}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <AnimatePresence>
        {sheetMode === "detail" && selectedIncident ? (
          <motion.div
            className="sheet-body detail-body"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
          >
            <PanelHeader
              icon={<Radio size={17} />}
              title="사건 상세"
              subtitle={selectedIncident.id}
              onMap={() => setSheetMode("preview")}
              onList={() => setSheetMode("list")}
            />
            <div className="detail-pane">
              <IncidentDetail incident={selectedIncident} onClose={() => setSheetMode(detailReturnMode)} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.section>
  );
}

function PanelHeader({
  icon,
  title,
  subtitle,
  onMap,
  onList
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onMap: () => void;
  onList?: () => void;
}) {
  return (
    <div className="panel-header">
      <div>
        <span className="section-kicker">
          {icon}
          {subtitle}
        </span>
        <strong>{title}</strong>
      </div>
      <div className="panel-actions">
        {onList ? (
          <button className="text-btn" onClick={onList}>
            <List size={15} />
            목록
          </button>
        ) : null}
        <button className="text-btn" onClick={onMap}>
          <Map size={15} />
          지도
        </button>
      </div>
    </div>
  );
}

type RowProps = {
  incident: Incident;
  selected?: boolean;
  compact?: boolean;
  onSelect: () => void;
};

function IncidentRow({ incident, selected = false, compact = false, onSelect }: RowProps) {
  const tone = typeTone(incident.type);
  return (
    <button className={`incident-row ${selected ? "is-selected" : ""} ${compact ? "is-compact" : ""}`} onClick={onSelect}>
      <span className={`incident-icon ${tone.className}`}>{tone.icon}</span>
      <span className="incident-time">
        <strong>{incident.occurredLabel}</strong>
        {incident.occurredAgoLabel ? <small>({incident.occurredAgoLabel})</small> : null}
      </span>
      <span className="incident-main">
        <strong>
          {incident.type} · {incident.address1 || incident.districtName}
        </strong>
        <small>{incident.detail || incident.station || incident.id}</small>
      </span>
      <span className={`status-chip ${statusClass(incident.status)}`}>{incident.status}</span>
      <ChevronRight size={17} />
    </button>
  );
}

function IncidentDetail({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const tone = typeTone(incident.type);
  const rawEntries = Object.entries(incident.raw);

  return (
    <article className="detail-card">
      <div className="detail-head">
        <div className={`incident-icon ${tone.className}`}>{tone.icon}</div>
        <div>
          <span>{incident.type}</span>
          <h2>
            {incident.address1 || incident.districtName} {incident.detail}
          </h2>
        </div>
        <button className="icon-btn small" onClick={onClose} aria-label="상세 닫기">
          <X size={18} />
        </button>
      </div>

      <div className="timeline-strip" aria-label="상태 흐름">
        {["신고접수", "지령하달", incident.status, "상황종료"].map((status, index) => (
          <span key={`${status}-${index}`} className={status === incident.status ? "is-current" : ""}>
            <Radio size={14} />
            {status}
          </span>
        ))}
      </div>

      <dl className="detail-grid">
        <div>
          <dt>사건ID</dt>
          <dd>{incident.id}</dd>
        </div>
        <div>
          <dt>발생</dt>
          <dd>
            {formatFullDateTime(incident.occurredAt)}
            {incident.occurredAgoLabel ? ` (${incident.occurredAgoLabel})` : ""}
          </dd>
        </div>
        <div>
          <dt>업데이트</dt>
          <dd>{incident.updatedAt || "-"}</dd>
        </div>
        <div>
          <dt>주소</dt>
          <dd>{[incident.address1, incident.address2].filter(Boolean).join(" ") || "-"}</dd>
        </div>
        <div>
          <dt>출동소</dt>
          <dd>{incident.station || "-"}</dd>
        </div>
        <div>
          <dt>좌표</dt>
          <dd>
            {incident.geo.valid
              ? `${incident.geo.latitude?.toFixed(6)}, ${incident.geo.longitude?.toFixed(6)}`
              : "지도 좌표 변환 실패"}
          </dd>
        </div>
        <div>
          <dt>원좌표</dt>
          <dd>
            {incident.sourceCoord.x ?? "-"}, {incident.sourceCoord.y ?? "-"} · {incident.sourceCoord.crs}
          </dd>
        </div>
        <div>
          <dt>내용</dt>
          <dd>{incident.detail || "-"}</dd>
        </div>
      </dl>

      <div className="detail-actions">
        <a href={INCIDENT_API_URL} target="_blank" rel="noreferrer" className="action-btn">
          <ExternalLink size={16} />
          원문 API
        </a>
        <button
          className="action-btn"
          onClick={() => navigator.clipboard?.writeText(JSON.stringify(incident.raw, null, 2))}
        >
          <Copy size={16} />
          원문 복사
        </button>
        <button
          className="action-btn"
          disabled={!incident.geo.valid}
          onClick={() =>
            incident.geo.valid &&
            window.open(`https://maps.google.com/?q=${incident.geo.latitude},${incident.geo.longitude}`, "_blank")
          }
        >
          <MapPin size={16} />
          지도열기
        </button>
      </div>

      <details className="raw-panel" open>
        <summary>원본 데이터 (API)</summary>
        <div className="raw-grid">
          {rawEntries.map(([key, value]) => (
            <div key={key}>
              <span>{key}</span>
              <code>{String(value ?? "") || " "}</code>
            </div>
          ))}
        </div>
      </details>
    </article>
  );
}
