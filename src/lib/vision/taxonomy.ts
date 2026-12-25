import data from "./taxonomy.json";

export const detectorGroups: Record<string, string> = data.detectorGroups;
export const typesByGroup: Record<string, string[]> = data.types;
export const patterns = Object.keys(data.patterns);
export const styles = Object.keys(data.styles);
export const materials = [
  "cotton", "denim", "linen", "wool", "cashmere", "silk", "satin", "leather",
  "suede", "polyester", "nylon", "velvet", "corduroy", "fleece", "canvas", "metal",
];

const groupByType = new Map(
  Object.entries(typesByGroup).flatMap(([g, ts]) => ts.map((t) => [t, g] as const)),
);
export const groupOf = (type: string) => groupByType.get(type) ?? "top";
