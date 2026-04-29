import { useState } from "react";
import { submitAppointment } from "../services/appointmentService";

// ─── Types ───────────────────────────────────────────────────────────────────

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
  _server?: string; // generic server error
}

// ─── Validation ──────────────────────────────────────────────────────────────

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

// ─── Component ───────────────────────────────────────────────────────────────

export default function AppointmentForm() {
  const [formData, setFormData] = useState<FormData>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<
    Partial<Record<keyof FormData, boolean>>
  >({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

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
      console.log("✅ API Response:", response);
      setSubmitted(true);
    } catch (err: unknown) {
      // Surface backend validation errors back into the form
      const apiError = err as {
        errors?: Record<string, string>;
        message?: string;
      };
      if (apiError.errors) {
        setErrors(apiError.errors as FormErrors);
      } else {
        setErrors({
          _server:
            apiError.message || "Something went wrong. Please try again.",
        });
      }
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setFormData(INITIAL_FORM);
    setErrors({});
    setTouched({});
    setSubmitted(false);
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

  // ─── Success Screen ───────────────────────────────────────────────────────

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-cyan-50 to-sky-100 p-4">
        <div className="w-full max-w-md rounded-3xl bg-white/80 p-10 text-center shadow-xl backdrop-blur-md">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">
            ✅
          </div>
          <h2 className="mb-2 text-2xl font-bold text-slate-800">
            Request Received
          </h2>
          <p className="mb-1 text-sm text-slate-500">
            Submitted for{" "}
            <span className="font-semibold text-slate-700">
              {formData.name}
            </span>
          </p>
          <p className="mb-6 text-xs text-slate-400">
            Our AI is reviewing your symptoms and will confirm your slot
            shortly.
          </p>
          <button
            onClick={handleReset}
            className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 active:scale-95"
          >
            Submit Another
          </button>
        </div>
      </div>
    );
  }

  // ─── Form ─────────────────────────────────────────────────────────────────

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
          {/* Server error banner */}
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
              className="mt-2 w-full rounded-xl bg-teal-600 py-3.5 text-sm font-bold tracking-wide text-white shadow-md transition-all duration-200 hover:bg-teal-700 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "Submitting…" : "Request Appointment →"}
            </button>

            <p className="text-center text-xs text-slate-400">
              Our AI will analyse your symptoms and suggest the best available
              slot.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
