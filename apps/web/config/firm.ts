/**
 * Single source of truth for the public firm name, tagline, and contact details.
 * CI rejects these literals anywhere else in the repository.
 * Clear the tagline if the firm is not ICAG-registered.
 */
export const firm = {
  name: "Accounts Concern",
  tagline: "Chartered Accountants · Ghana",
  email: "hello@accounts-concern.example",
  phone: "+233 30 000 0000",
  phoneE164: "+233300000000",
  url: "https://www.accounts-concern.example",
  address: {
    street: "14 Independence Avenue",
    locality: "Accra",
    region: "Greater Accra",
    postalCode: "GA-184-1234",
    country: "Ghana",
    countryCode: "GH",
  },
  openingHours: "Mo-Fr 08:30-17:30",
  openingHoursLabel: "Monday to Friday, 08:30–17:30 (Africa/Accra)",
} as const;

export type Firm = typeof firm;
