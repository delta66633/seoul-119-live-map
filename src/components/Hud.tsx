import { RefreshCw } from "lucide-react";
import type { Incident } from "../lib/types";
import { formatFullDateTime } from "../lib/incidents";

type Props = {
  totalCount: number;
  filteredCount: number;
  incidents: Incident[];
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
};

export function Hud({ totalCount, filteredCount, incidents, isFetching, error, refetch }: Props) {
  const lastUpdated = incidents[0]?.updatedAt || "";

  return (
    <header className="hud">
      <div className="hud-top">
        <div>
          <div className="brand-row">
            <span className="brand-mark">119</span>
            <span className="live-dot">LIVE</span>
          </div>
          <p>서울 실시간 상황판</p>
        </div>
        <button className={`sync-btn ${isFetching ? "is-spinning" : ""}`} onClick={refetch} aria-label="새로고침">
          <RefreshCw size={17} />
          <span>{lastUpdated ? formatFullDateTime(lastUpdated).slice(11, 19) : "--:--:--"}</span>
        </button>
      </div>

      <div className="metric-strip" aria-label="사건 집계">
        <span>
          전체 <strong>{totalCount.toLocaleString()}</strong>
        </span>
        <span>
          표시 <strong>{filteredCount.toLocaleString()}</strong>
        </span>
        <span className={error ? "danger" : ""}>{error ? "API 오류" : isFetching ? "동기화" : "정상"}</span>
      </div>
    </header>
  );
}
