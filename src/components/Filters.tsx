"use client";
import { useState } from "react";
import { palette } from "@/lib/board";
import type { PieceFacts } from "@/lib/types";
import { typesByGroup } from "@/lib/vision/taxonomy";

export const titles: Record<string, string> = {
  top: "Tops", outerwear: "Jackets and coats", pants: "Pants", shorts: "Shorts", skirt: "Skirts",
  dress: "Dresses and jumpsuits", shoes: "Shoes", bag: "Bags", glasses: "Glasses", hat: "Hats",
  "hair accessory": "Hair accessories", tie: "Ties", gloves: "Gloves", watch: "Watches", belt: "Belts",
  legwear: "Socks and tights", scarf: "Scarves", jewelry: "Jewelry", umbrella: "Umbrellas",
};

/** Narrows a list by kind and color. */
export function useFilters<T>(all: T[], factsOf: (x: T) => PieceFacts) {
  const [group, setGroup] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const groups = Object.keys(typesByGroup).filter((g) => all.some((x) => factsOf(x).group === g));
  // A kind or color can vanish when the list changes; then it simply stops filtering.
  const activeGroup = group && groups.includes(group) ? group : null;
  const inGroup = all.filter((x) => !activeGroup || factsOf(x).group === activeGroup);
  const colors = palette(inGroup.map(factsOf));
  const activeColor = colors.some((c) => c.name === color) ? color : null;
  const shown = inGroup.filter((x) => !activeColor || factsOf(x).colorName === activeColor);

  const kinds = (
    <div className="chips" role="group" aria-label="Kind">
      <button type="button" className="chip" aria-pressed={!activeGroup} onClick={() => setGroup(null)}>Everything <small>{all.length}</small></button>
      {groups.map((g) => (
        <button key={g} type="button" className="chip" aria-pressed={activeGroup === g} onClick={() => setGroup(activeGroup === g ? null : g)}>
          {titles[g] ?? g} <small>{all.filter((x) => factsOf(x).group === g).length}</small>
        </button>
      ))}
    </div>
  );
  const strip = (
    <>
      <div className="palette" role="group" aria-label="Color">
        {colors.map((c) => (
          <button
            key={c.name} type="button" aria-pressed={activeColor === c.name} data-dim={!!activeColor && activeColor !== c.name}
            aria-label={`${c.name}, ${c.count} ${c.count === 1 ? "piece" : "pieces"}`} title={`${c.name}, ${c.count}`}
            style={{ background: c.hex, flexGrow: c.count }} onClick={() => setColor(activeColor === c.name ? null : c.name)}
          />
        ))}
      </div>
      <p className="palette-note">
        {activeColor
          ? <>Showing {activeColor} <button type="button" className="text" onClick={() => setColor(null)}>Show all colors</button></>
          : `${colors.length} ${colors.length === 1 ? "color" : "colors"}, sized by how many pieces use them`}
      </p>
    </>
  );
  return { shown, groups, kinds, strip };
}
