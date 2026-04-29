const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";
 
export interface AppointmentPayload {
  name: string;
  symptoms: string;
  preferred_time: "morning" | "afternoon" | "evening" | "";
  email: string;
  phone: string;
}
 
export interface AppointmentResponse {
  success: boolean;
  message: string;
  data?: AppointmentPayload;
  errors?: Record<string, string>;
}
 
export async function submitAppointment(
  payload: AppointmentPayload
): Promise<AppointmentResponse> {
  const response = await fetch(`${API_BASE}/api/appointment/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
 
  const data: AppointmentResponse = await response.json();
 
  if (!response.ok) {
    // Surface backend validation errors to the form
    throw { status: response.status, ...data };
  }
 
  return data;
}
