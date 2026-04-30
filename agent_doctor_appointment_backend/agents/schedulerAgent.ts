import { google } from "googleapis";
import fs from "fs";
import path from "path";
import { TriageResult, DoctorType } from "./triageAgent";
 
// ─── Types ────────────────────────────────────────────────────────────────────
 
export interface SchedulerInput {
  patient_name: string;
  preferred_time: string;
  triage: TriageResult;
}
 
export interface ScheduleResult {
  booking_ref: string;
  booked_date: string;
  booked_time: string;
  doctor_type: string;
  urgency: string;
  calendar_id: string;
  slot_reason: string;   // ← LLM explains why it picked this slot
}
 
export interface BookSlotInput {
  calendar_id: string;
  booked_date: string;
  booked_time: string;
  patient_name: string;
  doctor_type: string;
  booking_ref: string;
}
 
// ─── Types (internal) ─────────────────────────────────────────────────────────
 
interface AvailableSlot {
  date: string;
  time: string;   // "HH:00"
  window: "morning" | "afternoon" | "evening";
}
 
interface LLMSlotDecision {
  date: string;
  time: string;
  reason: string;
}
 
// ─── Time windows ─────────────────────────────────────────────────────────────
 
const TIME_WINDOWS = {
  morning:   { start: 8,  end: 12 },
  afternoon: { start: 12, end: 17 },
  evening:   { start: 17, end: 20 },
} as const;
 
// ─── Doctor → Calendar ID map ─────────────────────────────────────────────────
 
const DOCTOR_CALENDAR_IDS: Partial<Record<DoctorType, string>> = {
  general_physician: process.env.CALENDAR_ID_GENERAL_PHYSICIAN!,
  cardiologist:      process.env.CALENDAR_ID_CARDIOLOGIST!,
  dermatologist:     process.env.CALENDAR_ID_DERMATOLOGIST!,
};
 
const APPOINTMENT_DURATION_MINUTES = 30;
 
// ─── Google Calendar client ───────────────────────────────────────────────────
 
function getCalendarClient() {
  const keyPath = process.env.GOOGLE_SERVICE_ACCOUNT_PATH;
  if (!keyPath) {
    throw new Error("Google service account path is not configured. Set GOOGLE_SERVICE_ACCOUNT_PATH in .env.");
  }

  const resolvedPath = path.resolve(process.cwd(), keyPath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Google service account file not found at ${resolvedPath}`);
  }

  const rawCredentials = fs.readFileSync(resolvedPath, "utf-8");
  let credentials: { private_key?: string };
  try {
    credentials = JSON.parse(rawCredentials);
  } catch {
    throw new Error(`Google service account file at ${resolvedPath} is not valid JSON.`);
  }

  if (!credentials.private_key || credentials.private_key.includes("YOUR_PRIVATE_KEY")) {
    throw new Error(
      `Google service account private_key is invalid. Replace the placeholder key in ${resolvedPath} with a real service account JSON file.`
    );
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: resolvedPath,
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });
  return google.calendar({ version: "v3", auth });
}
 
// ─── Helpers ──────────────────────────────────────────────────────────────────
 
function generateBookingRef(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random    = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `APT-${timestamp}-${random}`;
}
 
function toISO(date: string, hour: number): string {
  return `${date}T${String(hour).padStart(2, "0")}:00:00`;
}
 
function getNextNDates(n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1);
    return d.toISOString().split("T")[0];
  });
}
 
// ─── Fetch ALL available slots (all windows, next 7 days) ────────────────────
// We fetch everything and let the LLM decide — not just the preferred window
 
async function getAllAvailableSlots(calendarId: string): Promise<AvailableSlot[]> {
  const calendar = getCalendarClient();
  const dates    = getNextNDates(7);
  const slots: AvailableSlot[] = [];
 
  for (const date of dates) {
    // Fetch all events for the full working day in one call (8am–8pm)
    const timeMin = new Date(toISO(date, 8)).toISOString();
    const timeMax = new Date(toISO(date, 20)).toISOString();
 
    const { data } = await calendar.events.list({
      calendarId,
      timeMin,
      timeMax,
      singleEvents: true,
      orderBy: "startTime",
    });
 
    const bookedHours = (data.items ?? []).map((event) =>
      new Date(event.start?.dateTime ?? "").getHours()
    );
 
    // Walk every hour across all three windows
    for (const [windowName, { start, end }] of Object.entries(TIME_WINDOWS)) {
      for (let hour = start; hour < end; hour++) {
        if (!bookedHours.includes(hour)) {
          slots.push({
            date,
            time: `${String(hour).padStart(2, "0")}:00`,
            window: windowName as AvailableSlot["window"],
          });
        }
      }
    }
  }
 
  return slots;
}
 
// ─── LLM slot decision (EURI) ─────────────────────────────────────────────────
 
const SYSTEM_PROMPT = `
You are a medical appointment scheduling assistant.
Given a list of available slots, pick the single best one based on urgency and patient preference.
 
Scheduling rules:
- high urgency   → pick the EARLIEST available slot regardless of preferred_time
- medium urgency → prefer patient's preferred_time window, but if none available today
                   pick the next earliest slot in any window
- low urgency    → strictly pick the earliest slot within preferred_time window only
 
Respond ONLY with a valid JSON object — no markdown, no explanation, no extra text.
Response format (strict):
{"date":"YYYY-MM-DD","time":"HH:00","reason":"one sentence explanation"}
`.trim();
 
async function askLLMToPickSlot(
  preferredTime: string,
  urgency: string,
  availableSlots: AvailableSlot[]
): Promise<LLMSlotDecision> {
  if (availableSlots.length === 0) {
    throw new Error("Scheduler Agent: no available slots to choose from");
  }
 
  const userMessage = `
preferred_time: "${preferredTime}"
urgency: "${urgency}"
available_slots: ${JSON.stringify(availableSlots, null, 2)}
`.trim();
 
  console.log("🤖 Scheduler Agent — asking LLM to pick best slot...");
 
  const response = await fetch(
    "https://api.euron.one/api/v1/euri/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.EURI_API_KEY}`,
      },
      body: JSON.stringify({
        model:       "gpt-4o-mini",
        temperature: 0,
        max_tokens:  120,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: userMessage },
        ],
      }),
    }
  );
 
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Scheduler Agent: EURI API error ${response.status} → ${errorText}`);
  }
 
  const data = await response.json() as {
    choices: { message: { content: string } }[];
  };
 
  const raw = data.choices[0]?.message?.content?.trim();
  if (!raw) throw new Error("Scheduler Agent: empty response from LLM");
 
  console.log("🤖 Scheduler Agent — LLM raw response:", raw);
 
  // ── Parse & validate ──────────────────────────────────────────────────────
  let parsed: unknown;
  try {
    const cleaned = raw.replace(/```(?:json)?/gi, "").trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(`Scheduler Agent: invalid JSON from LLM → "${raw}"`);
  }
 
  const result = parsed as Record<string, unknown>;
 
  if (!result.date || !result.time || !result.reason) {
    throw new Error(`Scheduler Agent: missing fields in LLM response → "${raw}"`);
  }
 
  // Verify LLM picked a slot that actually exists in our available list
  const isValid = availableSlots.some(
    (s) => s.date === result.date && s.time === result.time
  );
  if (!isValid) {
    throw new Error(
      `Scheduler Agent: LLM hallucinated a slot not in available list → ${result.date} ${result.time}`
    );
  }
 
  return {
    date:   result.date as string,
    time:   result.time as string,
    reason: result.reason as string,
  };
}
 
// ─── Book slot (called only on patient confirm) ───────────────────────────────
 
export async function bookSlot(input: BookSlotInput): Promise<void> {
  const calendar = getCalendarClient();
  const hour     = parseInt(input.booked_time.split(":")[0], 10);
 
  const startDate = new Date(toISO(input.booked_date, hour));
  const endDate   = new Date(
    startDate.getTime() + APPOINTMENT_DURATION_MINUTES * 60 * 1000
  );
 
  await calendar.events.insert({
    calendarId: input.calendar_id,
    requestBody: {
      summary:     `${input.patient_name} [${input.booking_ref}]`,
      description: `Doctor type: ${input.doctor_type}\nBooking ref: ${input.booking_ref}`,
      start: { dateTime: startDate.toISOString(), timeZone: "UTC" },
      end:   { dateTime: endDate.toISOString(),   timeZone: "UTC" },
    },
  });
 
  console.log("📅 Slot booked in Google Calendar:", input.booking_ref);
}
 
// ─── Scheduler Agent ──────────────────────────────────────────────────────────
 
export async function schedulerAgent(
  input: SchedulerInput
): Promise<ScheduleResult> {
  console.log("📅 Scheduler Agent — starting...");
 
  // ── Resolve calendar for this doctor type ─────────────────────────────────
  const calendarId = DOCTOR_CALENDAR_IDS[input.triage.doctor_type];
  if (!calendarId) {
    throw new Error(
      `Scheduler Agent: no calendar configured for doctor_type → "${input.triage.doctor_type}"`
    );
  }
 
  // ── Fetch all available slots across all windows ──────────────────────────
  console.log("📅 Scheduler Agent — fetching all available slots...");
  const availableSlots = await getAllAvailableSlots(calendarId);
 
  if (availableSlots.length === 0) {
    throw new Error("Scheduler Agent: no available slots in the next 7 days");
  }
 
  console.log(`📅 Scheduler Agent — found ${availableSlots.length} available slots`);
 
  // ── LLM picks the best slot based on urgency + preference ─────────────────
  const decision = await askLLMToPickSlot(
    input.preferred_time,
    input.triage.urgency,
    availableSlots
  );
 
  console.log("✅ Scheduler Agent — LLM decision:", decision);
 
  return {
    booking_ref: generateBookingRef(),
    booked_date: decision.date,
    booked_time: decision.time,
    doctor_type: input.triage.doctor_type,
    urgency:     input.triage.urgency,
    calendar_id: calendarId,
    slot_reason: decision.reason,
  };
}
