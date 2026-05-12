import { McpServer }             from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport }  from "@modelcontextprotocol/sdk/server/stdio.js";
import { z }                     from "zod";
import { google }                from "googleapis";
import "dotenv/config";
 
// ─── Types ────────────────────────────────────────────────────────────────────
 
type DoctorType =
  | "general_physician"
  | "cardiologist"
  | "dermatologist";
 
// ─── Doctor → Calendar ID map ─────────────────────────────────────────────────
 
const DOCTOR_CALENDAR_IDS: Record<DoctorType, string> = {
  general_physician: process.env.CALENDAR_ID_GENERAL_PHYSICIAN!,
  cardiologist:      process.env.CALENDAR_ID_CARDIOLOGIST!,
  dermatologist:     process.env.CALENDAR_ID_DERMATOLOGIST!,
};
 
const APPOINTMENT_DURATION_MINUTES = 30;
 
// ─── Time windows ─────────────────────────────────────────────────────────────
 
const TIME_WINDOWS = {
  morning:   { start: 8,  end: 12 },
  afternoon: { start: 12, end: 17 },
  evening:   { start: 17, end: 20 },
  any:       { start: 8,  end: 20 },  // ← LLM can request "any" window
} as const;
 
// ─── Google Calendar client ───────────────────────────────────────────────────
 
function getCalendarClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_PATH,
    scopes:  ["https://www.googleapis.com/auth/calendar"],
  });
  return google.calendar({ version: "v3", auth });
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
 
// ─── MCP Server ───────────────────────────────────────────────────────────────
 
const server = new McpServer({
  name:    "clinic-calendar-server",
  version: "1.0.0",
});
 
// ─── Tool 1: check_availability ───────────────────────────────────────────────
// LLM calls this to see what slots are free for a doctor
 
server.tool(
  "check_availability",
  "Check available appointment slots for a doctor type in a given time window. " +
  "Returns a list of available dates and times. " +
  "Use window='any' to find the earliest slot regardless of time of day.",
  {
    doctor_type:    z.enum(["general_physician", "cardiologist", "dermatologist"])
                    .describe("The type of doctor to check availability for"),
    preferred_time: z.enum(["morning", "afternoon", "evening", "any"])
                    .describe("Preferred time window. Use 'any' for earliest available."),
  },
  async ({ doctor_type, preferred_time }) => {
    console.error(`🔧 MCP tool called: check_availability(${doctor_type}, ${preferred_time})`);
 
    const calendarId = DOCTOR_CALENDAR_IDS[doctor_type as DoctorType];
    if (!calendarId) {
      return {
        content: [{
          type: "text",
          text: JSON.stringify({ error: `No calendar configured for ${doctor_type}` })
        }]
      };
    }
 
    const calendar = getCalendarClient();
    const window   = TIME_WINDOWS[preferred_time as keyof typeof TIME_WINDOWS];
    const dates    = getNextNDates(7);
    const slots: { date: string; time: string; window: string }[] = [];
 
    for (const date of dates) {
      const timeMin = new Date(toISO(date, window.start)).toISOString();
      const timeMax = new Date(toISO(date, window.end)).toISOString();
 
      const { data } = await calendar.events.list({
        calendarId,
        timeMin,
        timeMax,
        singleEvents: true,
        orderBy:      "startTime",
      });
 
      const bookedHours = (data.items ?? []).map(
        (event) => new Date(event.start?.dateTime ?? "").getHours()
      );
 
      for (let hour = window.start; hour < window.end; hour++) {
        if (!bookedHours.includes(hour)) {
          slots.push({
            date,
            time:   `${String(hour).padStart(2, "0")}:00`,
            window: preferred_time,
          });
        }
      }
 
      // Return early once we have enough slots for the LLM to reason about
      if (slots.length >= 5) break;
    }
 
    console.error(`🔧 check_availability found ${slots.length} slots`);
 
    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          doctor_type,
          preferred_time,
          available_slots: slots,
          total_found:     slots.length,
        })
      }]
    };
  }
);
 
// ─── Tool 2: book_slot ────────────────────────────────────────────────────────
// LLM calls this ONLY after patient confirms — creates the calendar event
 
server.tool(
  "book_slot",
  "Book a confirmed appointment slot in Google Calendar. " +
  "Only call this tool after the patient has confirmed their appointment. " +
  "Returns the booking reference and confirmation details.",
  {
    doctor_type:  z.enum(["general_physician", "cardiologist", "dermatologist"])
                  .describe("Doctor type to book with"),
    date:         z.string().describe("Date in YYYY-MM-DD format"),
    time:         z.string().describe("Time in HH:MM format"),
    patient_name: z.string().describe("Full name of the patient"),
    booking_ref:  z.string().describe("Unique booking reference e.g. APT-ABC-XY12"),
  },
  async ({ doctor_type, date, time, patient_name, booking_ref }) => {
    console.error(`🔧 MCP tool called: book_slot(${doctor_type}, ${date}, ${time})`);
 
    const calendarId = DOCTOR_CALENDAR_IDS[doctor_type as DoctorType];
    if (!calendarId) {
      return {
        content: [{
          type: "text",
          text: JSON.stringify({ error: `No calendar configured for ${doctor_type}` })
        }]
      };
    }
 
    const calendar = getCalendarClient();
    const hour     = parseInt(time.split(":")[0], 10);
 
    const startDate = new Date(toISO(date, hour));
    const endDate   = new Date(
      startDate.getTime() + APPOINTMENT_DURATION_MINUTES * 60 * 1000
    );
 
    await calendar.events.insert({
      calendarId,
      requestBody: {
        summary:     `${patient_name} [${booking_ref}]`,
        description: `Doctor type: ${doctor_type}\nBooking ref: ${booking_ref}`,
        start: { dateTime: startDate.toISOString(), timeZone: "UTC" },
        end:   { dateTime: endDate.toISOString(),   timeZone: "UTC" },
      },
    });
 
    console.error(`🔧 book_slot: event created for ${booking_ref}`);
 
    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          success:     true,
          booking_ref,
          doctor_type,
          booked_date: date,
          booked_time: time,
          patient:     patient_name,
        })
      }]
    };
  }
);
 
// ─── Start server ─────────────────────────────────────────────────────────────
 
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("✅ Clinic MCP Server running — tools: check_availability, book_slot");
}
 
main().catch((err) => {
  console.error("❌ MCP Server error:", err);
  process.exit(1);
});
