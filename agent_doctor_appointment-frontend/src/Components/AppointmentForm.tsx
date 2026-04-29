import { useState } from "react";
import type {
  AppointmentPayload,
  ScheduleResult,
} from "../services/appointmentService";
import {
  submitAppointment,
  confirmAppointment,
  rescheduleAppointment,
} from "../services/appointmentService";

// ─── Types ────────────────────────────────────────────────────────────────────

type PreferredTime = "morning" | "afternoon" | "evening";

interface FormData {
  name: string;
  symptoms: string;
  preferred_time: PreferredTime | "";
  email: string;
  phone: string;
}

interface FormErrors {
  name?: string;
  symptoms?: string;
  preferred_time?: string;
  email?: string;
  phone?: string;
  _server?: string;
}

// ─── Validation ───────────────────────────────────────────────────────────────

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[\d\s\-().]{6,20}$/;

function validate(data: FormData): FormErrors {
  const errors: FormErrors = {};
  if (!data.name.trim() || data.name.trim().length < 2)
    errors.name = "Name must be at least 2 characters.";
  if (!data.symptoms.trim() || data.symptoms.trim().length < 5)
    errors.symptoms = "Please provide more detail (min 5 characters).";
  if (!data.preferred_time)
    errors.preferred_time = "Please select a preferred time.";
  if (!data.email.trim() || !EMAIL_REGEX.test(data.email))
    errors.email = "Please enter a valid email address.";
  if (!data.phone.trim() || !PHONE_REGEX.test(data.phone))
    errors.phone = "Please enter a valid phone number.";
  return errors;
}

const INITIAL_FORM: FormData = {
  name: "",
  symptoms: "",
  preferred_time: "",
  email: "",
  phone: "",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDoctorType(raw: string): string {
  return raw
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function formatDate(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatTime(timeStr: string): string {
  const [hour, minute] = timeStr.split(":").map(Number);
  const period = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${String(minute).padStart(2, "0")} ${period}`;
}

const URGENCY_STYLES: Record<string, string> = {
  low: "bg-emerald-100 text-emerald-700",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-rose-100 text-rose-700",
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function AppointmentForm() {
  const [formData, setFormData] = useState<FormData>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<
    Partial<Record<keyof FormData, boolean>>
  >({});
  const [loading, setLoading] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleResult | null>(null);
  const [patientData, setPatientData] = useState<AppointmentPayload | null>(
    null,
  );
  const [action, setAction] = useState<"confirmed" | null>(null);

  // Reschedule state
  const [rescheduling, setRescheduling] = useState(false);
  const [newPreference, setNewPreference] = useState<PreferredTime | "">("");
  const [rescheduleError, setRescheduleError] = useState("");

  function handleChange(
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) {
    const { name, value } = e.target;
    const updated = { ...formData, [name]: value };
    setFormData(updated);
    if (touched[name as keyof FormData]) setErrors(validate(updated));
  }

  function handleBlur(
    e: React.FocusEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) {
    const { name } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    setErrors(validate(formData));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const allTouched = Object.keys(formData).reduce(
      (acc, key) => ({ ...acc, [key]: true }),
      {} as Record<keyof FormData, boolean>,
    );
    setTouched(allTouched);
    const validationErrors = validate(formData);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setLoading(true);
    try {
      const response = await submitAppointment(formData);
      setPatientData(response.data.patient);
      setSchedule(response.data.schedule);
    } catch (err: unknown) {
      const apiError = err as {
        errors?: Record<string, string>;
        message?: string;
      };
      if (apiError.errors) setErrors(apiError.errors as FormErrors);
      else
        setErrors({
          _server:
            apiError.message || "Something went wrong. Please try again.",
        });
    } finally {
      setLoading(false);
    }
  }

  // ── Confirm ────────────────────────────────────────────────────────────────

  async function handleConfirm() {
    if (!schedule || !patientData) return;
    setLoading(true);
    try {
      await confirmAppointment({
        booking_ref: schedule.booking_ref,
        calendar_id: schedule.calendar_id,
        booked_date: schedule.booked_date,
        booked_time: schedule.booked_time,
        patient_name: patientData.name,
        doctor_type: schedule.doctor_type,
        urgency: schedule.urgency,
        email: patientData.email,
      });
      console.log("✅ Appointment confirmed and booked:", schedule.booking_ref);
      setAction("confirmed");
    } catch (err: unknown) {
      const apiError = err as { message?: string };
      setErrors({
        _server: apiError.message || "Confirmation failed. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  // ── Reschedule ─────────────────────────────────────────────────────────────

  function handleRescheduleClick() {
    setRescheduling(true);
    setNewPreference("");
    setRescheduleError("");
  }

  async function handleRescheduleSubmit() {
    if (!newPreference) {
      setRescheduleError("Please select a new time preference.");
      return;
    }
    if (!patientData) return;

    setLoading(true);
    setRescheduleError("");
    try {
      const response = await rescheduleAppointment({
        ...patientData,
        preferred_time: newPreference,
      });
      setSchedule(response.data.schedule);
      setPatientData(response.data.patient);
      setRescheduling(false);
    } catch (err: unknown) {
      const apiError = err as { message?: string };
      setRescheduleError(
        apiError.message || "Reschedule failed. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  // ── Cancel ────────────────────────────────────────────────────────────────
  // Slot was never booked — just reset everything back to the form

  function handleCancel() {
    setSchedule(null);
    setPatientData(null);
    setFormData(INITIAL_FORM);
    setTouched({});
    setErrors({});
    setRescheduling(false);
    setAction(null);
  }

  function fieldClass(field: keyof FormData) {
    const base =
      "w-full rounded-xl border bg-white/70 px-4 py-3 text-sm text-slate-800 placeholder-slate-400 backdrop-blur-sm transition-all duration-200 focus:outline-none focus:ring-2";
    if (touched[field] && errors[field])
      return `${base} border-rose-400 focus:ring-rose-300`;
    if (touched[field] && !errors[field])
      return `${base} border-emerald-400 focus:ring-emerald-300`;
    return `${base} border-slate-200 focus:ring-teal-300 focus:border-teal-400`;
  }

  // ─── Confirmed screen ──────────────────────────────────────────────────────

  if (action === "confirmed" && schedule && patientData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-cyan-50 to-sky-100 p-4">
        <div className="w-full max-w-md rounded-3xl bg-white/80 p-10 text-center shadow-xl backdrop-blur-md">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">
            ✅
          </div>
          <h2 className="mb-1 text-2xl font-bold text-slate-800">
            Appointment Confirmed!
          </h2>
          <p className="mb-4 text-sm text-slate-500">
            Hi{" "}
            <span className="font-semibold text-slate-700">
              {patientData.name}
            </span>
            , your slot is locked in.
          </p>
          <div className="mb-4 space-y-2 rounded-2xl bg-slate-50 p-4 text-left text-sm">
            <p>
              <span className="text-slate-400">Doctor:</span>{" "}
              <span className="font-semibold text-slate-700">
                {formatDoctorType(schedule.doctor_type)}
              </span>
            </p>
            <p>
              <span className="text-slate-400">Date:</span>{" "}
              <span className="font-semibold text-slate-700">
                {formatDate(schedule.booked_date)}
              </span>
            </p>
            <p>
              <span className="text-slate-400">Time:</span>{" "}
              <span className="font-semibold text-slate-700">
                {formatTime(schedule.booked_time)}
              </span>
            </p>
            <p>
              <span className="text-slate-400">Ref:</span>{" "}
              <span className="font-mono text-xs text-slate-500">
                {schedule.booking_ref}
              </span>
            </p>
          </div>
          <p className="text-xs text-slate-400">
            A confirmation will be sent to your email shortly.
          </p>
          <button
            onClick={handleCancel}
            className="mt-6 rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700"
          >
            Book Another Appointment
          </button>
        </div>
      </div>
    );
  }

  // ─── Confirmation card ─────────────────────────────────────────────────────

  if (schedule && patientData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-cyan-50 to-sky-100 p-4">
        <div className="w-full max-w-md">
          <div className="rounded-3xl bg-white/80 p-8 shadow-xl backdrop-blur-md">
            {/* Header */}
            <div className="mb-6 text-center">
              <div className="mb-2 text-4xl">🎉</div>
              <h2 className="text-2xl font-bold text-slate-800">
                Appointment Found
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Hi{" "}
                <span className="font-semibold text-slate-700">
                  {patientData.name}
                </span>
                , please review and confirm your slot
              </p>
            </div>

            {/* Server error */}
            {errors._server && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
                ⚠ {errors._server}
              </div>
            )}

            {/* Slot details */}
            <div className="mb-6 space-y-3 rounded-2xl bg-slate-50 p-5">
              {[
                {
                  label: "Doctor",
                  value: formatDoctorType(schedule.doctor_type),
                },
                { label: "Date", value: formatDate(schedule.booked_date) },
                { label: "Time", value: formatTime(schedule.booked_time) },
              ].map(({ label, value }) => (
                <div key={label}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {label}
                    </span>
                    <span className="text-sm font-semibold text-slate-700">
                      {value}
                    </span>
                  </div>
                  <div className="mt-3 h-px bg-slate-200" />
                </div>
              ))}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Urgency
                </span>
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${URGENCY_STYLES[schedule.urgency] ?? "bg-slate-100 text-slate-600"}`}
                >
                  {schedule.urgency}
                </span>
              </div>
              <div className="h-px bg-slate-200" />
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Ref
                </span>
                <span className="font-mono text-xs text-slate-500">
                  {schedule.booking_ref}
                </span>
              </div>
            </div>

            {/* LLM reasoning — why this slot was chosen */}
            {schedule.slot_reason && (
              <div className="mb-4 flex gap-2 rounded-xl border border-teal-100 bg-teal-50 px-4 py-3">
                <span className="mt-0.5 text-sm">🤖</span>
                <p className="text-xs leading-relaxed text-teal-700">
                  <span className="font-semibold">Why this slot? </span>
                  {schedule.slot_reason}
                </p>
              </div>
            )}

            {/* Reschedule time picker */}
            {rescheduling ? (
              <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="mb-3 text-sm font-semibold text-slate-700">
                  Select a new time preference:
                </p>
                <select
                  value={newPreference}
                  onChange={(e) =>
                    setNewPreference(e.target.value as PreferredTime)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-300"
                >
                  <option value="">Select a time slot</option>
                  <option value="morning">🌅 Morning (8am – 12pm)</option>
                  <option value="afternoon">☀️ Afternoon (12pm – 5pm)</option>
                  <option value="evening">🌆 Evening (5pm – 8pm)</option>
                </select>
                {rescheduleError && (
                  <p className="mt-2 text-xs text-rose-500">
                    ⚠ {rescheduleError}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={handleRescheduleSubmit}
                    disabled={loading}
                    className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700 disabled:opacity-60"
                  >
                    {loading ? "Finding slot…" : "Find New Slot"}
                  </button>
                  <button
                    onClick={() => setRescheduling(false)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : (
              /* Action buttons */
              <div className="grid grid-cols-3 gap-3">
                <button
                  onClick={handleConfirm}
                  disabled={loading}
                  className="rounded-xl bg-teal-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 active:scale-95 disabled:opacity-60"
                >
                  {loading ? "…" : "Confirm"}
                </button>
                <button
                  onClick={handleRescheduleClick}
                  className="rounded-xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 active:scale-95"
                >
                  Reschedule
                </button>
                <button
                  onClick={handleCancel}
                  className="rounded-xl border border-rose-200 bg-rose-50 py-3 text-sm font-bold text-rose-500 transition hover:bg-rose-100 active:scale-95"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ─── Form ──────────────────────────────────────────────────────────────────

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-cyan-50 to-sky-100 p-4">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-teal-100 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-teal-700">
            🏥 AI-Powered Scheduling
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-800">
            Book Your Appointment
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Fill in your details and our AI will find you the best slot.
          </p>
        </div>

        <div className="rounded-3xl bg-white/70 p-8 shadow-xl backdrop-blur-md">
          {errors._server && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
              ⚠ {errors._server}
            </div>
          )}
          <div className="space-y-5">
            {/* Name */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Full Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Sara Johnson"
                className={fieldClass("name")}
              />
              {touched.name && errors.name && (
                <p className="mt-1.5 text-xs text-rose-500">⚠ {errors.name}</p>
              )}
            </div>

            {/* Symptoms */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Symptoms <span className="text-rose-400">*</span>
              </label>
              <textarea
                name="symptoms"
                value={formData.symptoms}
                onChange={handleChange}
                onBlur={handleBlur}
                rows={3}
                placeholder="e.g. fever and cough for 2 days…"
                className={`${fieldClass("symptoms")} resize-none`}
              />
              {touched.symptoms && errors.symptoms && (
                <p className="mt-1.5 text-xs text-rose-500">
                  ⚠ {errors.symptoms}
                </p>
              )}
            </div>

            {/* Preferred Time */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Preferred Time <span className="text-rose-400">*</span>
              </label>
              <select
                name="preferred_time"
                value={formData.preferred_time}
                onChange={handleChange}
                onBlur={handleBlur}
                className={fieldClass("preferred_time")}
              >
                <option value="">Select a time slot</option>
                <option value="morning">🌅 Morning (8am – 12pm)</option>
                <option value="afternoon">☀️ Afternoon (12pm – 5pm)</option>
                <option value="evening">🌆 Evening (5pm – 8pm)</option>
              </select>
              {touched.preferred_time && errors.preferred_time && (
                <p className="mt-1.5 text-xs text-rose-500">
                  ⚠ {errors.preferred_time}
                </p>
              )}
            </div>

            {/* Email + Phone */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Email <span className="text-rose-400">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  placeholder="sara@gmail.com"
                  className={fieldClass("email")}
                />
                {touched.email && errors.email && (
                  <p className="mt-1.5 text-xs text-rose-500">
                    ⚠ {errors.email}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Phone <span className="text-rose-400">*</span>
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  placeholder="+47 123 45 678"
                  className={fieldClass("phone")}
                />
                {touched.phone && errors.phone && (
                  <p className="mt-1.5 text-xs text-rose-500">
                    ⚠ {errors.phone}
                  </p>
                )}
              </div>
            </div>

            {/* Submit */}
            <button
              onClick={handleSubmit}
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-teal-600 py-3.5 text-sm font-bold tracking-wide text-white shadow-md transition-all duration-200 hover:bg-teal-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Finding your slot…" : "Request Appointment →"}
            </button>
            <p className="text-center text-xs text-slate-400">
              Our AI will analyse your symptoms and find the best available
              slot.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
