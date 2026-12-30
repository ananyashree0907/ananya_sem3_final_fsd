import { useEffect, useState } from "react";
import { useToast } from "../context/ToastContext.jsx";
import api, { getErrorMessage } from "../api/client.js";
import { fromIstInputValue, STATUS_LABELS, toIstInputValue } from "../lib/format.js";
import { Button, Field, Input, Modal, Select, Textarea } from "./ui.jsx";

const EMPTY_FORM = {
  title: "",
  organization: "",
  location: "",
  jobUrl: "",
  status: "interested",
  applicationDate: "",
  deadline: "",
  interviewDate: "",
  followUpDate: "",
  notes: "",
};

function buildForm(application, opportunity) {
  if (application) {
    return {
      title: application.title || "",
      organization: application.organization || "",
      location: application.location || "",
      jobUrl: application.jobUrl || "",
      status: application.status || "interested",
      applicationDate: toIstInputValue(application.applicationDate),
      deadline: toIstInputValue(application.deadline),
      interviewDate: toIstInputValue(application.interviewDate),
      followUpDate: toIstInputValue(application.followUpDate),
      notes: application.notes || "",
    };
  }
  if (opportunity) {
    return {
      ...EMPTY_FORM,
      title: opportunity.title || "",
      organization: opportunity.organization || "",
      location: opportunity.location || "",
      jobUrl: opportunity.applyUrl || "",
      deadline: toIstInputValue(opportunity.deadline),
    };
  }
  return { ...EMPTY_FORM };
}

export default function ApplicationModal({ open, onClose, opportunity = null, application = null, onSaved }) {
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(buildForm(application, opportunity));
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, application?.id, opportunity?.id]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) {
      setError("Title is required.");
      return;
    }
    setSaving(true);
    setError("");
    const payload = {
      title: form.title.trim(),
      organization: form.organization.trim(),
      location: form.location.trim(),
      jobUrl: form.jobUrl.trim(),
      status: form.status,
      notes: form.notes,
      applicationDate: fromIstInputValue(form.applicationDate),
      deadline: fromIstInputValue(form.deadline),
      interviewDate: fromIstInputValue(form.interviewDate),
      followUpDate: fromIstInputValue(form.followUpDate),
    };
    try {
      const { data } = application
        ? await api.patch(`/applications/${application.id}`, payload)
        : await api.post("/applications", { ...payload, opportunityId: opportunity?.id || null });
      toast.success(application ? "Application updated." : "Application added to your tracker.");
      onSaved?.(data.application);
      onClose?.();
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title={application ? "Edit application" : "Track an application"}
      description="Keep a personal record of where you applied. OpporTrack never submits applications for you."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} type="submit" form="application-form">
            {application ? "Save changes" : "Add application"}
          </Button>
        </>
      }
    >
      <form id="application-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" required className="sm:col-span-2">
          <Input value={form.title} onChange={set("title")} placeholder="e.g. Frontend Developer Intern" maxLength={240} required />
        </Field>
        <Field label="Organization">
          <Input value={form.organization} onChange={set("organization")} placeholder="Company / institution" maxLength={160} />
        </Field>
        <Field label="Location">
          <Input value={form.location} onChange={set("location")} placeholder="City or Remote" maxLength={160} />
        </Field>
        <Field label="Job / application URL" className="sm:col-span-2">
          <Input value={form.jobUrl} onChange={set("jobUrl")} placeholder="https://…" maxLength={1000} type="url" />
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={set("status")}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Application date" hint="All date/times are in IST.">
          <Input type="datetime-local" value={form.applicationDate} onChange={set("applicationDate")} />
        </Field>
        <Field label="Application deadline" hint="Reminder on deadline day for manual applications.">
          <Input type="datetime-local" value={form.deadline} onChange={set("deadline")} />
        </Field>
        <Field label="Interview date" hint="We'll remind you at this time.">
          <Input type="datetime-local" value={form.interviewDate} onChange={set("interviewDate")} />
        </Field>
        <Field label="Follow-up date" hint="We'll remind you to follow up.">
          <Input type="datetime-local" value={form.followUpDate} onChange={set("followUpDate")} />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea value={form.notes} onChange={set("notes")} rows={3} placeholder="Contacts, referral, prep notes…" maxLength={5000} />
        </Field>
        {error ? (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 sm:col-span-2" role="alert">
            {error}
          </p>
        ) : null}
        <p className="text-xs leading-relaxed text-slate-500 sm:col-span-2">
          Tip: clicking <strong>Apply</strong> only opens the official page. Come back and set the status to{" "}
          <strong>Applied</strong> once you have actually submitted your application.
        </p>
      </form>
    </Modal>
  );
}
