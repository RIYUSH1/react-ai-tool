// src/components/PersonaSelector.jsx
import { useState } from "react";
import { PERSONAS } from "../personas";

export default function PersonaSelector({ onSelect }) {
  const [selected, setSelected] = useState("default");

  const handleChange = (e) => {
    const key = e.target.value;
    setSelected(key);
    onSelect(PERSONAS[key]); // send persona to parent (App.jsx)
  };

  return (
    <div className="p-3 border rounded-lg bg-white shadow">
      <label className="block text-sm font-medium mb-2">🎭 Choose Persona</label>
      <select
        value={selected}
        onChange={handleChange}
        className="w-full p-2 border rounded"
      >
        {Object.keys(PERSONAS).map((key) => (
          <option key={key} value={key}>
            {PERSONAS[key].name}
          </option>
        ))}
      </select>
    </div>
  );
}
