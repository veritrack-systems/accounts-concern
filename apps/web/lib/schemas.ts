import { z } from "zod";

const phonePattern = /^[0-9+().\-\s]{7,30}$/;

const requiredName = z.string().trim().min(2, "Enter your name.").max(120, "Name is too long.");

const requiredEmail = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .email("Enter a valid email address.")
  .max(254, "Email is too long.");

const optionalPhone = z
  .string()
  .trim()
  .max(30, "Phone is too long.")
  .refine((value) => value.length === 0 || phonePattern.test(value), "Enter a valid phone number.");

const requiredPhone = z
  .string()
  .trim()
  .min(7, "Enter your phone number.")
  .max(30, "Phone is too long.")
  .regex(phonePattern, "Enter a valid phone number.");

const consent = z.literal(true, { error: "Consent is required." });

const honeypot = z.string().max(200).optional().or(z.literal(""));

const turnstileToken = z.string().trim().min(1, "Complete the security check.").max(4096);

export const contactSchema = z.object({
  name: requiredName,
  email: requiredEmail,
  phone: optionalPhone,
  message: z
    .string()
    .trim()
    .min(20, "Write at least a sentence so we know how to help.")
    .max(5000, "Message is too long."),
  consent,
  companyWebsite: honeypot,
  turnstileToken,
});

export const bookingTopics = [
  "accounting",
  "bookkeeping",
  "final-accounts",
  "tax",
  "payroll",
  "audit",
  "internal-audit",
  "advisory",
  "other",
] as const;

export const bookingModes = ["in-person", "video"] as const;

export function bookingSchema(today: string) {
  return z.object({
    name: requiredName,
    email: requiredEmail,
    phone: requiredPhone,
    preferredDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
      .refine((value) => value >= today, "Choose today or a later date.")
      .refine((value) => value <= addDays(today, 365), "Choose a date within the next year."),
    mode: z.enum(bookingModes, { error: "Choose how you would like to meet." }),
    topic: z.enum(bookingTopics, { error: "Choose a topic." }),
    notes: z.string().trim().max(2000, "Notes are too long."),
    consent,
    companyWebsite: honeypot,
    turnstileToken,
  });
}

export type ContactInput = z.infer<typeof contactSchema>;
export type BookingInput = z.infer<ReturnType<typeof bookingSchema>>;

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !result[key]) result[key] = issue.message;
  }
  return result;
}

export function accraToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Accra",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function latestBookingDate(today: string): string {
  return addDays(today, 365);
}

function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
