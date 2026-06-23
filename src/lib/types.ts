export type IncidentType = "전체" | "화재" | "구조" | "구급" | "기타";

export type SheetMode = "preview" | "list" | "detail" | "alerts" | "settings";

export type ScpmIncidentRow = {
  updt?: string;
  amnDataSqno?: string | number;
  rflbDataSqno?: string | number;
  dataKdSqno?: string | number;
  basdtVal?: string;
  lttdVal?: string;
  lgtdVal?: string;
  fileCnt?: string | number;
  val1?: string;
  val2?: string;
  val3?: string;
  val4?: string;
  val5?: string;
  val6?: string;
  val7?: string;
  val8?: string;
  val9?: string;
  val10?: string;
  val11?: string;
  val12?: string;
  val13?: string;
  val14?: string;
  val15?: string;
  pk?: string | number;
  [key: string]: unknown;
};

export type ScpmIncidentResponse = {
  code: number;
  lines: number;
  message: string;
  object: ScpmIncidentRow[];
  time: number;
};

export type Incident = {
  id: string;
  rowId: string;
  occurredAt: string;
  occurredLabel: string;
  occurredAgoLabel: string;
  type: Exclude<IncidentType, "전체">;
  code: string;
  detail: string;
  districtCode: string;
  districtName: string;
  address1: string;
  address2: string;
  status: string;
  station: string;
  sourceDate: string;
  updatedAt: string;
  sourceCoord: {
    x: number | null;
    y: number | null;
    crs: "EPSG:5181";
  };
  geo: {
    latitude: number | null;
    longitude: number | null;
    valid: boolean;
  };
  raw: ScpmIncidentRow;
};

export type IncidentChange =
  | { kind: "new"; incident: Incident }
  | { kind: "updated"; incident: Incident; previous: Incident };

export type PollInterval = 15_000 | 30_000 | 60_000 | 300_000;
