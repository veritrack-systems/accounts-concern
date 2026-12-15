export type Cadence = "Monthly" | "Quarterly" | "Annually";

export type Obligation = {
  id: string;
  /** Row number in the GRA "Know your tax returns and the filing dates" leaflet. */
  number: number;
  name: string;
  cadence: Cadence;
  due: string;
  who: string;
  notes?: string;
};

/**
 * GRA return types and filing dates, taken from the authority's
 * "Know your tax returns and the filing dates" leaflet.
 */
export const obligations: Obligation[] = [
  {
    id: "cit-return",
    number: 1,
    name: "Corporate Income Tax Return (CIT)",
    cadence: "Annually",
    due: "Not later than four months after the end of the basis period",
    who: "Companies",
    notes: "The return sits on the signed accounts.",
  },
  {
    id: "cit-estimate",
    number: 2,
    name: "Corporate Income Tax Self-Assessment Estimate Form (CIT)",
    cadence: "Annually",
    due: "By the date of payment of the first tax instalment",
    who: "Companies",
    notes: "The provisional estimate that supports the first instalment.",
  },
  {
    id: "cit-revised-estimate",
    number: 3,
    name: "Revised Corporate Income Tax Self-Assessment Estimate Form (CIT)",
    cadence: "Annually",
    due: "By the date of payment of the first tax instalment",
    who: "Companies",
    notes: "Use where the first estimate is revised.",
  },
  {
    id: "pit-return",
    number: 4,
    name: "Personal Income Tax Return (PIT)",
    cadence: "Annually",
    due: "Not later than four months after the end of the basis period",
    who: "Individuals",
    notes: "A calendar-year basis period is due by 30 April.",
  },
  {
    id: "pit-estimate",
    number: 5,
    name: "Personal Income Tax Self-Assessment Estimate Return (PIT)",
    cadence: "Annually",
    due: "As and when necessary, but not beyond the due date of submission of the annual return",
    who: "Individuals",
    notes: "File when circumstances require it, no later than the annual return.",
  },
  {
    id: "partnership-return",
    number: 6,
    name: "Partnership Return",
    cadence: "Annually",
    due: "Not later than four months after the end of the basis period",
    who: "Partnerships",
  },
  {
    id: "petroleum-annual",
    number: 7,
    name: "Petroleum Income Tax Return (Annual)",
    cadence: "Annually",
    due: "Not later than four months after the end of the basis period",
    who: "Petroleum operators",
  },
  {
    id: "petroleum-quarterly",
    number: 8,
    name: "Petroleum Income Tax Return (Quarterly)",
    cadence: "Quarterly",
    due: "Not later than thirty days after the end of a quarter; furnish the Commissioner-General a return and an estimate",
    who: "Petroleum operators",
  },
  {
    id: "paye-monthly",
    number: 9,
    name: "PAYE Deduction (Monthly)",
    cadence: "Monthly",
    due: "Within 15 days after the end of each calendar month",
    who: "Employers",
    notes: "Return and payment of tax withheld from employment income.",
  },
  {
    id: "paye-annual",
    number: 10,
    name: "PAYE Deduction (Annual)",
    cadence: "Annually",
    due: "On or before 30 April of the following year",
    who: "Employers",
    notes: "Annual PAYE reconciliation.",
  },
  {
    id: "wht",
    number: 11,
    name: "Withholding Tax",
    cadence: "Monthly",
    due: "On or before the 15th of each month following the month in which payment was made or withheld",
    who: "Withholding agents",
    notes: "Tax withheld from suppliers and other prescribed payments.",
  },
  {
    id: "vat",
    number: 12,
    name: "Value Added Tax (Standard & Flat Rate)",
    cadence: "Monthly",
    due: "On or before the last working day of the month following the month in which the transactions were made",
    who: "VAT-registered suppliers",
    notes: "Standard and flat-rate VAT.",
  },
  {
    id: "withholding-vat",
    number: 13,
    name: "Withholding VAT",
    cadence: "Monthly",
    due: "On or before the 15th of each month following the month in which payment was made or withheld",
    who: "Withholding agents",
    notes: "VAT withheld by an appointed agent.",
  },
  {
    id: "nhil-getfund",
    number: 14,
    name: "NHIL / GETFund / COVID-19",
    cadence: "Monthly",
    due: "On or before the last working day of the month following the month in which the transactions were made",
    who: "VAT-registered suppliers",
    notes: "The three levies follow the VAT return timing.",
  },
  {
    id: "excise",
    number: 15,
    name: "Excise Tax",
    cadence: "Monthly",
    due: "On or before the 21st of each month following the month to which the return relates",
    who: "Excise operators",
    notes: "Does not apply to every business.",
  },
  {
    id: "capital-gains",
    number: 16,
    name: "Capital Gains Tax Return Form",
    cadence: "Annually",
    due: "As and when necessary, but not beyond the due date of submission of the annual return",
    who: "Taxpayers with chargeable assets",
  },
  {
    id: "gift-tax",
    number: 17,
    name: "Gift Tax Returns",
    cadence: "Annually",
    due: "As and when necessary, but not beyond the due date of submission of the annual return",
    who: "Donors",
  },
  {
    id: "cst",
    number: 18,
    name: "Communications Service Tax (CST)",
    cadence: "Monthly",
    due: "On or before the 21st of each month following the month to which the return relates",
    who: "Communications service providers",
  },
];

/** Statutory remittances that are not GRA tax returns. */
export type Remittance = Omit<Obligation, "number">;

export const otherRemittances: Remittance[] = [
  {
    id: "ssnit",
    name: "SSNIT contributions",
    cadence: "Monthly",
    due: "Within 14 days after month-end",
    who: "Employers",
    notes: "Remit the first-tier contribution on basic salary and the mandatory second-tier contribution. The contribution report has its own deadline.",
  },
];
