// src/components/AppointmentCard.tsx

import {
  confirmAppointment,
  cancelAppointment,
  rescheduleAppointment,
} from "../services/api";

export default function AppointmentCard({ data, setData }: any) {
  if (!data) return null;

  const handleConfirm = async () => {
    await confirmAppointment(data.id);
    alert("Appointment confirmed!");
  };

  const handleCancel = async () => {
    await cancelAppointment(data.id);
    alert("Appointment cancelled!");
    setData(null);
  };

  const handleReschedule = async () => {
    const newData = await rescheduleAppointment(data.id);
    setData(newData);
  };

  return (
    <div className="border p-4 rounded mt-4">
      <h2 className="text-lg font-bold">Appointment Found 🎉</h2>

      <p>
        <b>Name:</b> {data.name}
      </p>
      <p>
        <b>Doctor:</b> {data.doctor_type}
      </p>
      <p>
        <b>Time:</b> {data.appointment_time}
      </p>

      <div className="flex gap-2 mt-3">
        <button
          onClick={handleConfirm}
          className="bg-green-500 text-white px-3 py-1"
        >
          Confirm
        </button>

        <button
          onClick={handleReschedule}
          className="bg-yellow-500 text-white px-3 py-1"
        >
          Reschedule
        </button>

        <button
          onClick={handleCancel}
          className="bg-red-500 text-white px-3 py-1"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
