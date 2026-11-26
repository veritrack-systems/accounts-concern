import { describe, expect, it } from "vitest";
import { accraToday, bookingSchema, contactSchema, fieldErrors, latestBookingDate } from "@/lib/schemas";

const contact = {
  name: "Test Sender",
  email: "sender@example.com",
  phone: "",
  message: "We need help closing the books for a small trading company.",
  consent: true as const,
  companyWebsite: "",
  turnstileToken: "token",
};

describe("contact schema", () => {
  it("accepts a complete message", () => {
    expect(contactSchema.safeParse(contact).success).toBe(true);
  });

  it("rejects a short message, a bad email, and missing consent", () => {
    const short = contactSchema.safeParse({ ...contact, message: "Too short" });
    const email = contactSchema.safeParse({ ...contact, email: "not-an-email" });
    const consent = contactSchema.safeParse({ ...contact, consent: false });
    const token = contactSchema.safeParse({ ...contact, turnstileToken: "" });
    expect(short.success).toBe(false);
    expect(email.success).toBe(false);
    expect(consent.success).toBe(false);
    expect(token.success).toBe(false);
    if (!email.success) expect(fieldErrors(email.error).email).toBe("Enter a valid email address.");
    if (!consent.success) expect(fieldErrors(consent.error).consent).toBe("Consent is required.");
  });
});

describe("booking schema", () => {
  const today = accraToday(new Date("2026-10-17T12:00:00Z"));

  it("accepts a later date", () => {
    const parsed = bookingSchema(today).safeParse({
      ...contact,
      phone: "+233240000000",
      preferredDate: "2026-10-20",
      mode: "video",
      topic: "tax",
      notes: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a past date and a date beyond a year", () => {
    const schema = bookingSchema(today);
    expect(schema.safeParse({ ...contact, phone: "0240000000", preferredDate: "2026-10-01", mode: "video", topic: "tax", notes: "" }).success).toBe(false);
    expect(
      schema.safeParse({
        ...contact,
        phone: "0240000000",
        preferredDate: latestBookingDate(today).replace("2027", "2028"),
        mode: "in-person",
        topic: "other",
        notes: "",
      }).success,
    ).toBe(false);
  });
});
