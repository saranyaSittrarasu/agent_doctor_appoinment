export type UrgencyLevel = "low" | "medium" | "high";
 
export type DoctorType =
  | "general_physician"
  | "cardiologist"
  | "dermatologist"
  | "neurologist"
  | "orthopedist"
  | "pediatrician"
  | "psychiatrist"
  | "pulmonologist"
  | "gastroenterologist"
  | "endocrinologist";
 
export interface TriageInput {
  symptoms: string;
  preferred_time: string;
}
 
export interface TriageResult {
  urgency: UrgencyLevel;
  doctor_type: DoctorType;
}
 
// ─── EURI API types ───────────────────────────────────────────────────────────
 
interface EuriResponse {
  choices: {
    message: {
      content: string;
    };
  }[];
}
 
// ─── System Prompt ────────────────────────────────────────────────────────────
 
const SYSTEM_PROMPT = `
You are a medical triage AI assistant. Your job is to analyse a patient's
symptoms and return a structured JSON assessment.
 
Rules:
- Respond ONLY with a valid JSON object — no markdown, no explanation, no extra text.
- "urgency" must be exactly one of: "low", "medium", "high"
    • high   → chest pain, difficulty breathing, stroke symptoms, severe bleeding,
               loss of consciousness, severe allergic reaction
    • medium → persistent fever, moderate pain, infection signs, worsening chronic symptoms
    • low    → mild cold, minor aches, routine check-up, mild rash
- "doctor_type" must be exactly one of:
    "general_physician", "cardiologist", "dermatologist", "neurologist",
    "orthopedist", "pediatrician", "psychiatrist", "pulmonologist",
    "gastroenterologist", "endocrinologist"
- When in doubt about specialization, use "general_physician"
- Never include any field other than "urgency" and "doctor_type"
 
Response format (strict):
{"urgency":"medium","doctor_type":"general_physician"}
`.trim();
 
// ─── Agent ────────────────────────────────────────────────────────────────────
 
export async function triageAgent(input: TriageInput): Promise<TriageResult> {
  const userMessage = `
Symptoms: ${input.symptoms}
Preferred appointment time: ${input.preferred_time}
`.trim();
 
  console.log("🤖 Triage Agent — sending to EURI (gpt-4o-mini)...");
 
  const response = await fetch(
    "https://api.euron.one/api/v1/euri/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.EURI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0,     // deterministic — consistent triage decisions
        max_tokens: 60,     // response is tiny JSON, no need for more
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: userMessage },
        ],
      }),
    }
  );
 
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Triage Agent: EURI API error ${response.status} → ${errorText}`
    );
  }
 
  const data = (await response.json()) as EuriResponse;
  const raw = data.choices[0]?.message?.content?.trim();
 
  if (!raw) {
    throw new Error("Triage Agent: empty response from EURI");
  }
 
  console.log("🤖 Triage Agent — raw response:", raw);
 
  // ── Parse & validate ──────────────────────────────────────────────────────
 
  let parsed: unknown;
  try {
    // Strip markdown fences in case model wraps response anyway
    const cleaned = raw.replace(/```(?:json)?/gi, "").trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(`Triage Agent: invalid JSON from EURI → "${raw}"`);
  }
 
  const result = parsed as Record<string, unknown>;
 
  const VALID_URGENCY: UrgencyLevel[] = ["low", "medium", "high"];
  const VALID_DOCTORS: DoctorType[] = [
    "general_physician", "cardiologist", "dermatologist", "neurologist",
    "orthopedist", "pediatrician", "psychiatrist", "pulmonologist",
    "gastroenterologist", "endocrinologist",
  ];
 
  if (!VALID_URGENCY.includes(result.urgency as UrgencyLevel)) {
    throw new Error(
      `Triage Agent: unexpected urgency value → "${result.urgency}"`
    );
  }
 
  if (!VALID_DOCTORS.includes(result.doctor_type as DoctorType)) {
    throw new Error(
      `Triage Agent: unexpected doctor_type value → "${result.doctor_type}"`
    );
  }
 
  const triageResult: TriageResult = {
    urgency:     result.urgency as UrgencyLevel,
    doctor_type: result.doctor_type as DoctorType,
  };
 
  console.log("✅ Triage Agent — result:", triageResult);
 
  return triageResult;
}
