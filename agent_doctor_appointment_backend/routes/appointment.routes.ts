import { Router } from "express";
import { submitAppointment } from "../controllers/appointment.controller";
import { validateAppointment } from "../middleware/validateAppointment";
 
const router = Router();
 
router.post("/submit", validateAppointment, submitAppointment);
 
export default router;
