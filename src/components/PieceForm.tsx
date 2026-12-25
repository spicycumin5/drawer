"use client";
import { ArrowLeft, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import type { PieceFacts } from "@/lib/types";
import { namedColors, nameColor } from "@/lib/vision/color";
import { groupOf, materials, patterns, styles, typesByGroup } from "@/lib/vision/taxonomy";
import { nameOf } from "./Garment";

function Choice({ label, value, options, onChange, blank }: {
  label: string; value: string; options: string[]; onChange: (v: string) => void; blank?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
}

type Editable = PieceFacts & { material: string; note?: string };

export function PieceForm({ piece, removeLabel = "Remove this piece", children, onChange, onRemove, onBack }: {
  piece: Editable;
  removeLabel?: string;
  children?: ReactNode;
  onChange: (change: Partial<Editable>) => void;
  onRemove: () => void;
  onBack: () => void;
}) {
  const setType = (type: string) => onChange({ type, group: groupOf(type) });
  const near = typesByGroup[piece.group] ?? [];
  return (
    <div className="form">
      <div className="form-head">
        <button type="button" className="icon" aria-label="Back to all pieces" onClick={onBack}><ArrowLeft /></button>
        <h2>{nameOf(piece)}</h2>
        <button type="button" className="icon" aria-label={removeLabel} title={removeLabel} onClick={onRemove}><Trash2 /></button>
      </div>

      {children}

      <fieldset>
        <legend>Type</legend>
        <div className="chips">
          {near.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={t === piece.type} onClick={() => setType(t)}>{t}</button>
          ))}
        </div>
        <label className="other">
          <span>Not one of these?</span>
          <select value="" onChange={(e) => setType(e.target.value)}>
            <option value="" disabled>Other types</option>
            {Object.entries(typesByGroup).filter(([g]) => g !== piece.group).map(([g, types]) => (
              <optgroup key={g} label={g}>{types.map((t) => <option key={t}>{t}</option>)}</optgroup>
            ))}
          </select>
        </label>
      </fieldset>

      <fieldset>
        <legend>Color <span>{piece.colorName}</span></legend>
        <div className="swatches">
          {Object.entries(namedColors).map(([name, hex]) => (
            <button
              key={name} type="button" title={name} aria-label={name} aria-pressed={piece.colorName === name}
              style={{ background: hex }} onClick={() => onChange({ hex, colorName: name })}
            />
          ))}
        </div>
        <label className="other">
          <span>Exact shade</span>
          <input type="color" value={piece.hex} onChange={(e) => onChange({ hex: e.target.value, colorName: nameColor(e.target.value) })} />
        </label>
      </fieldset>

      <div className="fields">
        <Choice label="Pattern" value={piece.pattern} options={patterns} onChange={(pattern) => onChange({ pattern })} />
        <Choice label="Material" value={piece.material} options={materials} blank="Not sure" onChange={(material) => onChange({ material })} />
        <Choice label="Style" value={piece.style} options={styles} onChange={(style) => onChange({ style })} />
      </div>
      <label className="field">
        <span>Notes</span>
        <textarea className="input" rows={2} maxLength={300} value={piece.note ?? ""} placeholder="Brand, size, details to look for" onChange={(e) => onChange({ note: e.target.value })} />
      </label>
    </div>
  );
}
