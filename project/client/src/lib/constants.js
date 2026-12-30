export const SKILL_SUGGESTIONS = [
  "React",
  "Next.js",
  "JavaScript",
  "TypeScript",
  "Node.js",
  "Express.js",
  "HTML",
  "CSS",
  "Tailwind CSS",
  "Python",
  "Django",
  "Flask",
  "FastAPI",
  "Java",
  "Spring Boot",
  "C++",
  "C#",
  ".NET",
  "Go",
  "Rust",
  "PHP",
  "Laravel",
  "Ruby on Rails",
  "Kotlin",
  "Swift",
  "Flutter",
  "React Native",
  "Android",
  "SQL",
  "MySQL",
  "PostgreSQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST API",
  "Git",
  "GitHub",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "Google Cloud",
  "Linux",
  "Machine Learning",
  "Deep Learning",
  "Data Science",
  "Data Analysis",
  "NLP",
  "Computer Vision",
  "Generative AI",
  "Figma",
  "UI/UX",
  "Excel",
  "Power BI",
  "Tableau",
  "DevOps",
  "Terraform",
  "Firebase",
  "Supabase",
  "Salesforce",
  "Solidity",
];

export const QUALIFICATIONS = [
  "B.Tech / B.E.",
  "B.Sc",
  "BCA",
  "B.Com",
  "BBA",
  "BA",
  "M.Tech / M.E.",
  "M.Sc",
  "MCA",
  "MBA",
  "PhD",
  "Diploma",
  "Class 12",
  "Other",
];

export const EXPERIENCE_OPTIONS = [
  { value: "student", label: "Student", hint: "Currently studying" },
  { value: "fresher", label: "Fresher", hint: "0–1 years experience" },
  { value: "mid", label: "Mid-level", hint: "2–5 years experience" },
  { value: "senior", label: "Senior", hint: "5+ years experience" },
];

export const REMOTE_OPTIONS = [
  { value: "any", label: "Any", hint: "Open to all work modes" },
  { value: "remote", label: "Remote", hint: "Work from anywhere" },
  { value: "hybrid", label: "Hybrid", hint: "Mix of office and home" },
  { value: "onsite", label: "On-site", hint: "Work from an office" },
];

export const GRAD_YEARS = Array.from({ length: 11 }, (_, index) => new Date().getFullYear() - 2 + index);

export const WORK_MODE_FILTERS = [
  { value: "", label: "Any mode" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

export const PAID_FILTERS = [
  { value: "", label: "Paid or unpaid" },
  { value: "paid", label: "Paid only" },
  { value: "unpaid", label: "Unpaid only" },
];

export const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "closing_soon", label: "Closing soon" },
  { value: "relevance", label: "Best match" },
];

export const NOTIFICATION_META = {
  deadline_reminder: { label: "Deadline reminder", tone: "rose" },
  new_match: { label: "New match", tone: "brand" },
  application_followup: { label: "Application follow-up", tone: "amber" },
  interview: { label: "Interview", tone: "violet" },
  custom_reminder: { label: "Reminder", tone: "orange" },
  account: { label: "Account", tone: "slate" },
  system: { label: "System", tone: "slate" },
};

export const SOURCE_ADAPTERS = [
  { value: "remotive", label: "Remotive API" },
  { value: "arbeitnow", label: "Arbeitnow API" },
  { value: "remoteok", label: "Remote OK API" },
];

export const SOURCE_TYPES = [
  { value: "rss", label: "RSS feed" },
  { value: "json", label: "JSON API" },
];
