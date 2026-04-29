import { Request, Response, NextFunction } from "express";
 
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[\d\s\-().]{6,20}$/;
const VALID_TIMES = ["morning", "afternoon", "evening"];
 
export function validateAppointment(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { name, symptoms, preferred_time, email, phone } = req.body;
  const errors: Record<string, string> = {};
 
  // Name
  if (!name || typeof name !== "string" || name.trim().length < 2) {
    errors.name = "Name is required and must be at least 2 characters.";
  }
 
  // Symptoms
  if (!symptoms || typeof symptoms !== "string" || symptoms.trim().length < 5) {
    errors.symptoms = "Symptoms are required (min 5 characters).";
  }
 
  // Preferred time
  if (!preferred_time || !VALID_TIMES.includes(preferred_time)) {
    errors.preferred_time = "preferred_time must be morning, afternoon, or evening.";
  }
 
  // Email
  if (!email || !EMAIL_REGEX.test(email)) {
    errors.email = "A valid email address is required.";
  }
 
  // Phone
  const phoneStr = String(phone ?? "");
  if (!phoneStr || !PHONE_REGEX.test(phoneStr)) {
    errors.phone = "A valid phone number is required.";
  }
 
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ success: false, errors });
    return;
  }
 
  next();
}
 
