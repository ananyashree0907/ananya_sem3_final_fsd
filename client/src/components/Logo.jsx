import { Link } from "react-router-dom";
import { Radar } from "lucide-react";
import { cx } from "../lib/format.js";

export default function Logo({ to = "/", size = "md", light = false, className = "" }) {
  const iconSize = size === "lg" ? "h-11 w-11 rounded-2xl" : size === "sm" ? "h-8 w-8 rounded-xl" : "h-9 w-9 rounded-xl";
  const textSize = size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-lg";
  const inner = (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <span
        className={cx(
          "inline-flex items-center justify-center bg-gradient-to-br from-brand-500 via-brand-600 to-violet-600 text-white shadow-md shadow-brand-600/25",
          iconSize
        )}
      >
        <Radar className={size === "lg" ? "h-6 w-6" : size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
      </span>
      <span className={cx("font-extrabold tracking-tight", textSize, light ? "text-white" : "text-slate-900")}>
        Oppor<span className={light ? "text-brand-200" : "text-brand-600"}>Track</span>
      </span>
    </span>
  );
  if (!to) return inner;
  return (
    <Link to={to} className="inline-flex shrink-0 items-center" aria-label="OpporTrack home">
      {inner}
    </Link>
  );
}
