import { useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

/**
 * Tag-style skills editor with suggestions. `value` is an array of skill names;
 * onChange receives the next array.
 */
export default function SkillPicker({ value = [], onChange, suggestions = [], placeholder = "Type a skill and press Enter", max = 60, id }) {
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);

  const selectedKeys = useMemo(() => new Set(value.map((skill) => skill.toLowerCase())), [value]);

  const filtered = useMemo(() => {
    const query = draft.trim().toLowerCase();
    return suggestions
      .filter((skill) => !selectedKeys.has(skill.toLowerCase()))
      .filter((skill) => !query || skill.toLowerCase().includes(query))
      .slice(0, 8);
  }, [draft, selectedKeys, suggestions]);

  const add = (raw) => {
    const skill = String(raw || "").trim().slice(0, 50);
    if (!skill || value.length >= max) return;
    if (selectedKeys.has(skill.toLowerCase())) return;
    onChange([...value, skill]);
    setDraft("");
  };

  const remove = (skill) => onChange(value.filter((item) => item !== skill));

  const onKeyDown = (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(draft);
    } else if (event.key === "Backspace" && !draft && value.length > 0) {
      remove(value[value.length - 1]);
    }
  };

  return (
    <div className="relative">
      <div
        className="flex min-h-[48px] w-full flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm transition focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((skill) => (
          <span key={skill} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700">
            {skill}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                remove(skill);
              }}
              className="rounded p-0.5 text-brand-400 transition hover:bg-brand-100 hover:text-brand-700"
              aria-label={`Remove ${skill}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setFocused(false), 120);
            if (draft.trim()) add(draft);
          }}
          placeholder={value.length === 0 ? placeholder : "Add another…"}
          className="min-w-[140px] flex-1 border-0 bg-transparent px-1 py-1 text-sm text-slate-900 outline-none placeholder:text-slate-400"
          maxLength={50}
        />
      </div>

      {focused && filtered.length > 0 ? (
        <div className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {filtered.map((skill) => (
            <button
              key={skill}
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                add(skill);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm text-slate-700 transition hover:bg-brand-50 hover:text-brand-700"
            >
              {skill}
              <Plus className="h-3.5 w-3.5 text-slate-400" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
