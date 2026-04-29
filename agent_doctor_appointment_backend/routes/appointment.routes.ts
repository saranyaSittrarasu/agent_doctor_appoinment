import { Router } from "express";
import {
  submitAppointment,
  confirmAppointment,
  rescheduleAppointment,
} from "../controllers/appointment.controller";
import { validateAppointment } from "../middleware/validateAppointment";
 
const router = Router();
 
router.post("/submit",      validateAppointment, submitAppointment);
router.post("/confirm",     confirmAppointment);
router.post("/reschedule",  rescheduleAppointment);
 
export default router;
