export interface UserSession {
  name: string;
  role: string;
  outlet: string;
  loggedInAt: number;
  email?: string;
  uid?: string;
  isGuest?: boolean;
}

export interface DraftPayload {
  outlet: string;
  date: string;
  vals?: string[];
  matrixVals?: string[][];
  updatedAt?: number;
}

export interface SubmissionRecord {
  id?: string;
  menu: string;
  label: string;
  outlet: string;
  date: string;
  vals?: string[];
  matrix?: {
    rows: string[];
    cols: string[];
    values: number[][];
  };
  ts: number;
  submittedByName?: string;
  submittedByRole?: string;
}
