export type Obligation = {
  id: string;
  name: string;
  cadence: string;
  due: string;
  who: string;
  notes: string;
};

export const obligations: Obligation[] = [
  {
    id: "paye",
    name: "PAYE return and payment",
    cadence: "Monthly",
    due: "15th of the following month",
    who: "Employers",
    notes: "File the employer return and pay tax withheld from employment income.",
  },
  {
    id: "wht",
    name: "Withholding tax",
    cadence: "Monthly",
    due: "15th of the following month",
    who: "Withholding agents",
    notes: "File and pay tax withheld from suppliers and other prescribed payments, including VAT withheld by an appointed agent.",
  },
  {
    id: "ssnit",
    name: "SSNIT contributions",
    cadence: "Monthly",
    due: "Within 14 days after month-end",
    who: "Employers",
    notes: "Remit the first-tier contribution on basic salary and the mandatory second-tier contribution. The contribution report has its own deadline.",
  },
  {
    id: "vat",
    name: "VAT, NHIL and GETFund",
    cadence: "Monthly",
    due: "Last working day of the following month",
    who: "Registered suppliers",
    notes: "Check current GRA guidance for the rates and levies that apply to the filing period.",
  },
  {
    id: "excise",
    name: "Excise duty",
    cadence: "Monthly",
    due: "21st of the following month",
    who: "Excise operators",
    notes: "The GRA calendar lists the 21st for excise duty. This does not apply to every business.",
  },
  {
    id: "cit-instalment",
    name: "Corporate income tax instalments",
    cadence: "Quarterly",
    due: "Last day of the 3rd, 6th, 9th and 12th months of the basis period",
    who: "Companies",
    notes: "A December year-end means 31 March, 30 June, 30 September and 31 December. The amounts follow the provisional self-assessment.",
  },
  {
    id: "cit-return",
    name: "Annual company income tax return",
    cadence: "Annual",
    due: "Within four months after the basis period ends",
    who: "Companies",
    notes: "A December year-end is due by 30 April. The return sits on the signed accounts.",
  },
  {
    id: "personal",
    name: "Personal income tax return",
    cadence: "Annual",
    due: "Within four months after the basis period ends",
    who: "Individuals with business or investment income",
    notes: "A calendar-year basis period is due by 30 April. Employment income already taxed under PAYE is reported with any other income.",
  },
];
