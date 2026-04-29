import nodemailer from "nodemailer";
 
// ─── Types ────────────────────────────────────────────────────────────────────
 
export interface CommunicationInput {
  patient_name: string;
  email: string;
  doctor_type: string;
  booked_date: string;   // "YYYY-MM-DD"
  booked_time: string;   // "HH:MM"
  booking_ref: string;
  urgency: string;
}
 
export interface CommunicationResult {
  email_sent: boolean;
  recipient: string;
}
 
// ─── Helpers ──────────────────────────────────────────────────────────────────
 
function formatDoctorType(raw: string): string {
  return raw
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
 
function formatDate(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    year:    "numeric",
    month:   "long",
    day:     "numeric",
  });
}
 
function formatTime(timeStr: string): string {
  const [hour, minute] = timeStr.split(":").map(Number);
  const period  = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${String(minute).padStart(2, "0")} ${period}`;
}
 
const URGENCY_COLOR: Record<string, string> = {
  low:    "#10b981",
  medium: "#f59e0b",
  high:   "#ef4444",
};
 
// ─── Email template ───────────────────────────────────────────────────────────
 
function buildConfirmationEmail(input: CommunicationInput): string {
  const urgencyColor = URGENCY_COLOR[input.urgency] ?? "#64748b";
 
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Appointment Confirmed</title>
</head>
<body style="margin:0;padding:0;background-color:#f0fdfa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
 
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f0fdfa;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:560px;background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
 
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0d9488,#0891b2);padding:40px 40px 32px;text-align:center;">
              <div style="font-size:44px;margin-bottom:12px;">✅</div>
              <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:700;letter-spacing:-0.5px;">
                Appointment Confirmed
              </h1>
              <p style="margin:8px 0 0;color:#ccfbf1;font-size:14px;">
                Your slot has been successfully booked
              </p>
            </td>
          </tr>
 
          <!-- Greeting -->
          <tr>
            <td style="padding:32px 40px 0;">
              <p style="margin:0;font-size:16px;color:#334155;">
                Hi <strong>${input.patient_name}</strong>,
              </p>
              <p style="margin:12px 0 0;font-size:14px;color:#64748b;line-height:1.6;">
                Your appointment has been confirmed. Please find the details below.
              </p>
            </td>
          </tr>
 
          <!-- Appointment details card -->
          <tr>
            <td style="padding:24px 40px;">
              <table width="100%" cellpadding="0" cellspacing="0"
                style="background:#f8fafc;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
 
                <tr>
                  <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
                    <p style="margin:0;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#94a3b8;">Doctor</p>
                    <p style="margin:4px 0 0;font-size:15px;font-weight:600;color:#1e293b;">
                      ${formatDoctorType(input.doctor_type)}
                    </p>
                  </td>
                </tr>
 
                <tr>
                  <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
                    <p style="margin:0;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#94a3b8;">Date</p>
                    <p style="margin:4px 0 0;font-size:15px;font-weight:600;color:#1e293b;">
                      ${formatDate(input.booked_date)}
                    </p>
                  </td>
                </tr>
 
                <tr>
                  <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
                    <p style="margin:0;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#94a3b8;">Time</p>
                    <p style="margin:4px 0 0;font-size:15px;font-weight:600;color:#1e293b;">
                      ${formatTime(input.booked_time)}
                    </p>
                  </td>
                </tr>
 
                <tr>
                  <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
                    <p style="margin:0;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#94a3b8;">Urgency</p>
                    <p style="margin:4px 0 0;">
                      <span style="display:inline-block;padding:3px 12px;border-radius:999px;font-size:13px;font-weight:600;text-transform:capitalize;color:#fff;background-color:${urgencyColor};">
                        ${input.urgency}
                      </span>
                    </p>
                  </td>
                </tr>
 
                <tr>
                  <td style="padding:20px 24px;">
                    <p style="margin:0;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#94a3b8;">Booking Reference</p>
                    <p style="margin:4px 0 0;font-size:13px;font-family:monospace;color:#64748b;">
                      ${input.booking_ref}
                    </p>
                  </td>
                </tr>
 
              </table>
            </td>
          </tr>
 
          <!-- Note -->
          <tr>
            <td style="padding:0 40px 32px;">
              <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.6;">
                Please arrive 10 minutes before your appointment. If you need to reschedule or cancel, 
                contact us as soon as possible.
              </p>
            </td>
          </tr>
 
          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:24px 40px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                This is an automated confirmation from your clinic's AI scheduling system.
              </p>
            </td>
          </tr>
 
        </table>
      </td>
    </tr>
  </table>
 
</body>
</html>
  `.trim();
}
 
// ─── Transporter ──────────────────────────────────────────────────────────────
 
function createTransporter() {
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}
 
// ─── Agent ────────────────────────────────────────────────────────────────────
 
export async function communicationAgent(
  input: CommunicationInput
): Promise<CommunicationResult> {
  console.log("📧 Communication Agent — sending confirmation email to:", input.email);
 
  const transporter = createTransporter();
  const html        = buildConfirmationEmail(input);
 
  await transporter.sendMail({
    from:    `"Clinic Scheduler" <${process.env.GMAIL_USER}>`,
    to:      input.email,
    subject: `Appointment Confirmed — ${formatDate(input.booked_date)} at ${formatTime(input.booked_time)}`,
    html,
  });
 
  console.log("✅ Communication Agent — email sent to:", input.email);
 
  return {
    email_sent: true,
    recipient:  input.email,
  };
}
