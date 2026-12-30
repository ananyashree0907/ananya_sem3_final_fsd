import { Briefcase, Building2, Clock, GraduationCap, Rocket, Sparkles, Trophy } from "lucide-react";

const ICONS = { Briefcase, Building2, Clock, Rocket, Trophy, GraduationCap, Sparkles };

export default function CategoryIcon({ name = "Sparkles", className = "h-4 w-4" }) {
  const Icon = ICONS[name] || Sparkles;
  return <Icon className={className} />;
}
