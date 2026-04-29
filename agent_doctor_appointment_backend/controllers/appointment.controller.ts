import { Request, Response } from "express";
import { orchestrate } from "../orchestrator";
import { bookSlot } from "../agents/schedulerAgent";
import { communicationAgent } from "../agents/communicationAgent";
 
// ─── Submit ───────────────────────────────────────────────────────────────────
 
export async function submitAppointment(
  req: Request,
  res: Response
): Promise<void> {
  const patient = {
    name:           req.body.name.trim(),
    symptoms:       req.body.symptoms.trim(),
    preferred_time: req.body.preferred_time,
    email:          req.body.email.trim().toLowerCase(),
    phone:          String(req.body.phone).trim(),
  };
 
  console.log("📋 Appointment received:", patient);
 
  try {
    const result = await orchestrate(patient);
    res.status(200).json({
      success: true,
      message: "Slot found. Awaiting patient confirmation.",
      data: result,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Orchestration failed";
    console.error("❌ Orchestrator error:", message);
    res.status(502).json({ success: false, message });
  }
}
 
// ─── Confirm ──────────────────────────────────────────────────────────────────
 
export async function confirmAppointment(
  req: Request,
  res: Response
): Promise<void> {
  const {
    booking_ref,
    calendar_id,
    booked_date,
    booked_time,
    patient_name,
    doctor_type,
    urgency,
    email,
  } = req.body;
 
  if (!booking_ref || !calendar_id || !booked_date || !booked_time
    || !patient_name || !doctor_type || !urgency || !email) {
    res.status(400).json({ success: false, message: "Missing required confirmation fields." });
    return;
  }
 
  console.log("✅ Confirm received — booking slot for:", booking_ref);
 
  try {
    // ── 1. Book the calendar slot ───────────────────────────────────────────
    await bookSlot({
      calendar_id,
      booked_date,
      booked_time,
      patient_name,
      doctor_type,
      booking_ref,
    });
 
    // ── 2. Send confirmation email ──────────────────────────────────────────
    const communication = await communicationAgent({
      patient_name,
      email,
      doctor_type,
      booked_date,
      booked_time,
      booking_ref,
      urgency,
    });
 
    res.status(200).json({
      success: true,
      message: "Appointment confirmed. Confirmation email sent.",
      data: {
        booking_ref,
        booked_date,
        booked_time,
        doctor_type,
        email_sent: communication.email_sent,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Confirmation failed";
    console.error("❌ Confirm error:", message);
    res.status(502).json({ success: false, message });
  }
}
 
// ─── Reschedule ───────────────────────────────────────────────────────────────
 
export async function rescheduleAppointment(
  req: Request,
  res: Response
): Promise<void> {
  const patient = {
    name:           req.body.name.trim(),
    symptoms:       req.body.symptoms.trim(),
    preferred_time: req.body.preferred_time,
    email:          req.body.email.trim().toLowerCase(),
    phone:          String(req.body.phone).trim(),
  };
 
  console.log("🔄 Reschedule requested:", patient);
 
  try {
    const result = await orchestrate(patient);
    res.status(200).json({
      success: true,
      message: "New slot found. Awaiting patient confirmation.",
      data: result,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reschedule failed";
    console.error("❌ Reschedule error:", message);
    res.status(502).json({ success: false, message });
  }
}
