// src/components/AppointmentForm.tsx

import { useState } from "react";
import { createAppointment } from "../services/api";

interface AppointmentFormProps {
  onResult: (result: unknown) => void;
}

export default function AppointmentForm({ onResult }: AppointmentFormProps) {
  const [form, setForm] = useState({
    name: "",
    symptoms: "",
    preferred_time: "",
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // const result = await createAppointment(form);
    onResult("result");
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-3">
      <input
        placeholder="Name"
        value={form.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })}
        className="border p-2 w-full"
      />

      <input
        placeholder="Symptoms"
        value={form.symptoms}
        onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
        className="border p-2 w-full"
      />

      <input
        placeholder="Preferred time (e.g. morning)"
        value={form.preferred_time}
        onChange={(e) => setForm({ ...form, preferred_time: e.target.value })}
        className="border p-2 w-full"
      />

      <button className="bg-blue-500 text-white px-4 py-2">
        Book Appointment
      </button>
    </form>
  );
}
