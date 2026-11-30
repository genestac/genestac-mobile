export interface LongevityPlanItem {
  id: string;
  name: string;
  details: string;
  price: string;
  frequency?: string;
  badge?: string;
  note?: string;
}

export interface LongevityPlanSection {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  items: LongevityPlanItem[];
}
