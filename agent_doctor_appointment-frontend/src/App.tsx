// src/App.tsx

import { useState } from "react";
import AppointmentForm from "./Components/AppointmentForm";
//import AppointmentCard from "./components/AppointmentCard";
import AppointmentCard from "./Components/AppointmentCard";

export default function App() {
  const [appointment, setAppointment] = useState<any>(null);

  return (
    <div className="max-w-md mx-auto mt-10">
      <h1 className="text-xl font-bold mb-4">AI Appointment Scheduler</h1>

      <AppointmentForm onResult={setAppointment} />

      <AppointmentCard data={appointment} setData={setAppointment} />
    </div>
  );
}
