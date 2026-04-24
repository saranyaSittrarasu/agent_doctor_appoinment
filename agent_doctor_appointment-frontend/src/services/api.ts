// src/services/api.ts

interface AppointmentData {
  doctorId: string;
  patientId: string;
  date: string;
  time: string;
  // Add other fields as needed based on your API requirements
}

export const createAppointment = async (data: AppointmentData) => {
  const res = await fetch("/api/appointment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
};

export const confirmAppointment = async (id: string) => {
  return fetch(`/api/confirm/${id}`, { method: "POST" });
};

export const cancelAppointment = async (id: string) => {
  return fetch(`/api/cancel/${id}`, { method: "POST" });
};

export const rescheduleAppointment = async (id: string) => {
  const res = await fetch(`/api/reschedule/${id}`, { method: "POST" });
  return res.json();
};