import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { fromIstInputValue, toIstInputValue } from "../lib/format.js";
import { Button, Field, Input, Modal, Textarea } from "./ui.jsx";

function defaultRemindAt() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setMinutes(0, 0, 0);
  return toIstInputValue(tomorrow);
}

export default function ReminderModal({ open, onClose, reminder = null, onSaved, onDeleted }) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (reminder) {
      setTitle(reminder.title || "");
      setMessage(reminder.message || "");
      setRemindAt(toIstInputValue(reminder.remindAt));
    } else {
      setTitle("");
      setMessage("");
      setRemindAt(defaultRemindAt());
    }
  }, [open, reminder]);

  const submit = async (event) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    const iso = fromIstInputValue(remindAt);
    if (!iso) {
      setError("Choose a valid date and time.");
      return;
    }
    if (new Date(iso).getTime() <= Date.now()) {
      setError("Reminder time must be in the future.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = { title: title.trim(), message: message.trim(), remindAt: iso };
      const { data } = reminder
        ? await api.patch(`/reminders/${reminder.id}`, payload)
        : await api.post("/reminders", payload);
      toast.success(reminder ? "Reminder updated." : "Reminder scheduled.");
      onSaved?.(data.reminder);
      onClose?.();
    } catch (err) {
      const text = getErrorMessage(err);
      setError(text);
      toast.error(text);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!reminder) return;
    setSaving(true);
    try {
      await api.delete(`/reminders/${reminder.id}`);
      toast.success("Reminder deleted.");
      onDeleted?.(reminder);
      onClose?.();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title={reminder ? "Edit reminder" : "New custom reminder"}
      description="Custom reminders appear on your calendar and notify you in-app and by email (when email delivery is configured)."
      footer={
        <>
          {reminder ? (
            <Button variant="danger-soft" icon={Trash2} onClick={remove} loading={saving} className="mr-auto">
              Delete
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="reminder-form" loading={saving}>
            {reminder ? "Save changes" : "Schedule reminder"}
          </Button>
        </>
      }
    >
      <form id="reminder-form" onSubmit={submit} className="grid gap-4">
        <Field label="Title" required>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Follow up with recruiter" maxLength={230} required />
        </Field>
        <Field label="Message">
          <Textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={3} placeholder="Optional details" maxLength={1900} />
        </Field>
        <Field label="Remind me at" hint="Times are interpreted in IST (Asia/Kolkata)." required>
          <Input type="datetime-local" value={remindAt} onChange={(event) => setRemindAt(event.target.value)} required />
        </Field>
        {error ? (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
