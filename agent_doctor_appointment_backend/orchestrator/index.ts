import { triageAgent, TriageResult } from "../agents/triageAgent";
import { schedulerAgent, ScheduleResult } from "../agents/schedulerAgent";
 
export interface PatientPayload {
  name: string;
  symptoms: string;
  preferred_time: string;
  email: string;
  phone: string;
}
 
export interface OrchestrationResult {
  patient: PatientPayload;
  triage: TriageResult;
  schedule: ScheduleResult;
  // communicationAgent result added in Step 6
}
 
export async function orchestrate(
  patient: PatientPayload
): Promise<OrchestrationResult> {
  console.log("🎯 Orchestrator — starting pipeline...");
 
  // ── Step 1: Triage Agent ──────────────────────────────────────────────────
  console.log("🎯 Orchestrator — calling Triage Agent...");
  const triage = await triageAgent({
    symptoms:       patient.symptoms,
    preferred_time: patient.preferred_time,
  });
 
  // ── Step 2: Scheduler Agent ───────────────────────────────────────────────
  console.log("🎯 Orchestrator — calling Scheduler Agent...");
  const schedule = await schedulerAgent({
    patient_name:   patient.name,
    preferred_time: patient.preferred_time,
    triage,
  });
 
  // ── Step 3: Communication Agent (Step 6) ──────────────────────────────────
  // const communication = await communicationAgent({ patient, triage, schedule });
 
  const result: OrchestrationResult = { patient, triage, schedule };
 
  console.log("✅ Orchestrator — pipeline complete:", result);
 
  return result;
}
 
