export type Horizon = "1m" | "3m" | "6m";
export const HORIZONS: Horizon[] = ["1m", "3m", "6m"];
export const HORIZON_LABEL: Record<Horizon, string> = { "1m": "1 month", "3m": "3 months", "6m": "6 months" };

export interface Ret { stock: number | null; spy: number | null; excess: number | null; member: number | null }

export interface Card {
  id: string;
  member: string;
  party: string | null;
  state: string | null;
  district: number | null;
  chamber: "house" | "senate";
  owner: string;
  ticker: string;
  company: string;
  assetDescription: string;
  amountLow: number | null;
  amountHigh: number | null;
  tradeDate: string;
  disclosureDate: string;
  entryDate: string;
  lagDays: number;
  late: boolean;
  movedSinceTrade: number | null;
  spyMovedSinceTrade: number | null;
  othersBought30d: number;
  amended: boolean;
  amendmentChanged: boolean;
  manualExtraction: boolean;
  sourceUrl: string;
  returns: Record<Horizon, Ret>;
  path: { t: number[]; stock: number[]; spy: number[] };
}

export interface Summary {
  n: number; mean: number | null; median: number | null; hit_rate: number | null;
  ci95?: [number, number] | null; clusters?: number; note?: string;
}

export type Decision = "copy" | "skip";
export interface Play { card: Card; decision: Decision; excess: number; dollars: number; correct: boolean }
