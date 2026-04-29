import { Request, Response } from "express";
import { triageAgent } from "../agents/triageAgent";
 
// ─── Types ────────────────────────────────────────────────────────────────────
 
export interface AppointmentPayload {
  name: string;
  symptoms: string;
  preferred_time: "morning" | "afternoon" | "evening";
  email: string;
  phone: string;
}
 
// ─── Controller ───────────────────────────────────────────────────────────────
 
export async function submitAppointment(
  req: Request,
  res: Response
): Promise<void> {
  const payload: AppointmentPayload = {
    name:           req.body.name.trim(),
    symptoms:       req.body.symptoms.trim(),
    preferred_time: req.body.preferred_time,
    email:          req.body.email.trim().toLowerCase(),
    phone:          String(req.body.phone).trim(),
  };
 
  console.log("📋 Appointment received:", payload);
 
  // ── Step 3: Triage Agent ──────────────────────────────────────────────────
  let triageResult;
  try {
    triageResult = await triageAgent({
      symptoms:       payload.symptoms,
      preferred_time: payload.preferred_time,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Triage agent failed";
    console.error("❌ Triage Agent error:", message);
    res.status(502).json({ success: false, message });
    return;
  }
 
  // ── Step 4 placeholder: Orchestrator will be called here ──────────────────
  const enrichedPayload = {
    ...payload,
    triage: triageResult,
  };
 
  console.log("📦 Enriched payload (ready for Orchestrator):", enrichedPayload);
 
  res.status(200).json({
    success: true,
    message: "Appointment request received and triaged.",
    data: enrichedPayload,
  });
}
