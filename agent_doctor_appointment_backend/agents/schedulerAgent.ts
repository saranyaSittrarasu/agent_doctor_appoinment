import { Client }               from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { TriageResult, DoctorType } from "./triageAgent";
import path from "path";
 
// ─── Types ────────────────────────────────────────────────────────────────────
 
export interface SchedulerInput {
  patient_name:   string;
  preferred_time: string;
  triage:         TriageResult;
}
 
export interface ScheduleResult {
  booking_ref:  string;
  booked_date:  string;
  booked_time:  string;
  doctor_type:  string;
  urgency:      string;
  calendar_id:  string;
  slot_reason:  string;
}
 
export interface BookSlotInput {
  doctor_type:  string;
  booked_date:  string;
  booked_time:  string;
  patient_name: string;
  booking_ref:  string;
}
 
// ─── Helpers ──────────────────────────────────────────────────────────────────
 
function generateBookingRef(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random    = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `APT-${timestamp}-${random}`;
}
 
// ─── MCP Client factory ───────────────────────────────────────────────────────
// Creates a fresh MCP client connected to our clinic MCP server
 
async function createMCPClient(): Promise<Client> {
  const client    = new Client({ name: "scheduler-agent", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: "npx",
    args:    ["ts-node", path.resolve(__dirname, "../mcp-server/index.ts")],
  });
 
  await client.connect(transport);
  console.log("🔌 Scheduler Agent — connected to MCP server");
  return client;
}
 
// ─── Call MCP tool helper ─────────────────────────────────────────────────────
 
async function callTool(
  client: Client,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  const result = await client.callTool({ name: toolName, arguments: args });
  const text   = (result.content as { type: string; text: string }[])[0]?.text;
  return JSON.parse(text);
}
 
// ─── LLM slot decision via EURI ───────────────────────────────────────────────
 
const SYSTEM_PROMPT = `
You are a medical appointment scheduling assistant with access to calendar tools.
 
Your job:
1. Call check_availability to find available slots
2. Reason about urgency vs patient preference
3. If urgency is HIGH — find the EARLIEST slot regardless of preferred_time
4. If urgency is MEDIUM — try preferred_time first, fall back to any window same day
5. If urgency is LOW — strictly use preferred_time window only
6. Return your final decision as JSON
 
Rules:
- You may call check_availability more than once with different windows
- Always explain your reasoning in the slot_reason field
- Respond ONLY with valid JSON — no markdown, no explanation outside JSON
 
Response format (strict):
{"date":"YYYY-MM-DD","time":"HH:00","slot_reason":"one sentence explanation"}
`.trim();
 
async function askLLMToSchedule(
  preferredTime: string,
  urgency:       string,
  client:        Client,
  doctorType:string
): Promise<{ date: string; time: string; slot_reason: string }> {
 
  // Build conversation — LLM will decide which tools to call
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system",  content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Schedule an appointment with these requirements:
- preferred_time: "${preferredTime}"
- urgency: "${urgency}"
- doctor_type: "${doctorType}"
 
Use the check_availability tool to find slots, then return your decision as JSON.`
    }
  ];
 
  // Agentic loop — LLM may call check_availability multiple times
  for (let iteration = 0; iteration < 5; iteration++) {
    console.log(`🤖 Scheduler LLM — iteration ${iteration + 1}`);
    console.log("iteration:", iteration);
 
    const response = await fetch(
      "https://api.euron.one/api/v1/euri/chat/completions",
      {
        method:  "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:  `Bearer ${process.env.EURI_API_KEY}`,
        },
        body: JSON.stringify({
          model:       "gpt-4o-mini",
          temperature: 0,
          max_tokens:  500,
          messages,
          tools: [{
            type: "function",
            function: {
              name:        "check_availability",
              description: "Check available appointment slots for a doctor type in a given time window",
              parameters: {
                type:       "object",
                properties: {
                  doctor_type: {
                    type: "string",
                    enum: ["general_physician", "cardiologist", "dermatologist"],
                  },
                  preferred_time: {
                    type: "string",
                    enum: ["morning", "afternoon", "evening", "any"],
                  },
                },
                required: ["doctor_type", "preferred_time"],
              },
            },
          }],
          tool_choice: "auto",
        }),
      }
    );
    const data = await response.json() as {
      choices: {
        message: {
          content:    string | null;
          tool_calls?: {
            id:       string;
            function: { name: string; arguments: string };
          }[];
        };
        finish_reason: string;
      }[];
    };
 
    const message = data.choices[0].message;
 
    // ── LLM wants to call a tool ──────────────────────────────────────────
    if (message.tool_calls && message.tool_calls.length > 0) {
      const toolCall = message.tool_calls[0];
      const toolArgs = JSON.parse(toolCall.function.arguments);
 
      console.log(`🔧 LLM calling tool: ${toolCall.function.name}`, toolArgs);
 
      // Execute the tool via MCP server
      const toolResult = await callTool(client, toolCall.function.name, toolArgs);
 
      console.log("🔧 Tool result:", JSON.stringify(toolResult).slice(0, 200));
 
      // Add assistant message + tool result to conversation
      messages.push({
        role:    "assistant",
        content: JSON.stringify({ tool_calls: message.tool_calls }),
      });
      messages.push({
        role:    "user",
        content: `Tool result for ${toolCall.function.name}: ${JSON.stringify(toolResult)}. Now make your final scheduling decision as JSON.`,
      });
 
      continue;  // loop again — LLM will now reason and respond
    }
 console.log("message.content",messages);
    // ── LLM has made its final decision ──────────────────────────────────
    if (message.content) {
      const raw     = message.content.trim();
      const cleaned = raw.replace(/```(?:json)?/gi, "").trim();
      const parsed  = JSON.parse(cleaned) as {
        date: string; time: string; slot_reason: string;
      };
 
      if (!parsed.date || !parsed.time || !parsed.slot_reason) {
        throw new Error(`Scheduler Agent: incomplete LLM response → ${raw}`);
      }
 
      console.log("✅ Scheduler Agent — LLM decision:", parsed);
      return parsed;
    }
 
    throw new Error("Scheduler Agent: LLM returned neither tool call nor content");
  }
 
  throw new Error("Scheduler Agent: exceeded max iterations without a decision");
}
 
// ─── Book slot via MCP tool ───────────────────────────────────────────────────
// Called only when patient confirms — not during slot discovery
 
export async function bookSlot(input: BookSlotInput): Promise<void> {
  console.log("📅 Booking slot via MCP:", input.booking_ref);
 
  const client = await createMCPClient();
 
  try {
    await callTool(client, "book_slot", {
      doctor_type:  input.doctor_type,
      date:         input.booked_date,
      time:         input.booked_time,
      patient_name: input.patient_name,
      booking_ref:  input.booking_ref,
    });
    console.log("✅ Slot booked via MCP:", input.booking_ref);
  } finally {
    await client.close();
  }
}
 
// ─── Scheduler Agent ──────────────────────────────────────────────────────────
 
export async function schedulerAgent(
  input: SchedulerInput
): Promise<ScheduleResult> {
  console.log("📅 Scheduler Agent — starting (MCP mode)...");
  console.log("Scheduler Input:", input);
 
  const client = await createMCPClient();
 
  try {
    // LLM autonomously calls check_availability via MCP
    // and decides the best slot based on urgency + preference
    const decision = await askLLMToSchedule(
      input.preferred_time,
      input.triage.urgency,
      client,
      input.triage.doctor_type
    );
 
    const result: ScheduleResult = {
      booking_ref:  generateBookingRef(),
      booked_date:  decision.date,
      booked_time:  decision.time,
      doctor_type:  input.triage.doctor_type,
      urgency:      input.triage.urgency,
      calendar_id:  process.env[`CALENDAR_ID_${input.triage.doctor_type.toUpperCase()}`] ?? "",
      slot_reason:  decision.slot_reason,
    };
 
    console.log("✅ Scheduler Agent — result:", result);
    return result;
 
  } finally {
    await client.close();
  }
}
