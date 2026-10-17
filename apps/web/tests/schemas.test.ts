import { describe, expect, it } from "vitest";
import { accraToday, bookingSchema, contactSchema, latestBookingDate } from "@/lib/schemas";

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
    expect(contactSchema.safeParse({ ...contact, message: "Too short" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...contact, email: "not-an-email" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...contact, consent: false }).success).toBe(false);
    expect(contactSchema.safeParse({ ...contact, turnstileToken: "" }).success).toBe(false);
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
