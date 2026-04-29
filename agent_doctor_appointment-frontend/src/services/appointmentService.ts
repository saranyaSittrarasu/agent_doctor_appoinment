const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";
 
// ─── Types ────────────────────────────────────────────────────────────────────
 
export interface AppointmentPayload {
  name: string;
  symptoms: string;
  preferred_time: string;
  email: string;
  phone: string;
}
 
export interface ScheduleResult {
  booking_ref: string;
  booked_date: string;
  booked_time: string;
  doctor_type: string;
  urgency: string;
  calendar_id: string;
  slot_reason: string;   // LLM explanation for why this slot was chosen
}
 
export interface AppointmentResponse {
  success: boolean;
  message: string;
  data: {
    patient: AppointmentPayload;
    triage: { urgency: string; doctor_type: string };
    schedule: ScheduleResult;
  };
  errors?: Record<string, string>;
}
 
export interface ConfirmPayload {
  email: string;
  urgency: string;
  booking_ref: string;
  calendar_id: string;
  booked_date: string;
  booked_time: string;
  patient_name: string;
  doctor_type: string;
}
 
// ─── Submit ───────────────────────────────────────────────────────────────────
 
export async function submitAppointment(
  payload: AppointmentPayload
): Promise<AppointmentResponse> {
  const response = await fetch(`${API_BASE}/api/appointment/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data: AppointmentResponse = await response.json();
  if (!response.ok) throw { status: response.status, ...data };
  return data;
}
 
// ─── Confirm ──────────────────────────────────────────────────────────────────
 
export async function confirmAppointment(
  payload: ConfirmPayload
): Promise<{ success: boolean; message: string }> {
  const response = await fetch(`${API_BASE}/api/appointment/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) throw { status: response.status, ...data };
  return data;
}
 
// ─── Reschedule ───────────────────────────────────────────────────────────────
 
export async function rescheduleAppointment(
  payload: AppointmentPayload
): Promise<AppointmentResponse> {
  const response = await fetch(`${API_BASE}/api/appointment/reschedule`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data: AppointmentResponse = await response.json();
  if (!response.ok) throw { status: response.status, ...data };
  return data;
}
