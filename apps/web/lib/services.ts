export type Service = {
  slug: string;
  title: string;
  nav: string;
  short: string;
  summary: string;
  audience: string;
  includes: string[];
  prepare: string[];
};

export const services: Service[] = [
  {
    slug: "accounting-bookkeeping",
    title: "Accounting and bookkeeping",
    nav: "Accounting & bookkeeping",
    short: "Monthly books that stay current, with a manager who can explain them.",
    summary:
      "We keep the ledger current through the year so the year-end is a close, not a reconstruction.",
    audience: "Owner-managed companies and partnerships that want a monthly rhythm rather than a once-a-year scramble.",
    includes: [
      "Chart of accounts set up for a Ghanaian company, in cedis",
      "Bank, mobile-money and supplier reconciliations",
      "Sales and purchase records that can support a VAT return",
      "Monthly management figures: profit, cash and what is owed",
      "A short written note with the figures, not a dump of reports",
    ],
    prepare: [
      "Bank and mobile-money statements",
      "Sales invoices and till or platform reports",
      "Supplier bills and receipts",
      "Payroll summaries, if we are not already running payroll",
    ],
  },
  {
    slug: "final-accounts",
    title: "Final accounts",
    nav: "Final accounts",
    short: "Year-end accounts prepared for the directors and for the annual return.",
    summary:
      "We turn a closed ledger into financial statements the directors can sign and the annual income-tax return can sit on.",
    audience: "Companies with a completed year, including first-year companies that have not filed before.",
    includes: [
      "Trial balance review and year-end journals",
      "Statement of profit or loss and financial position",
      "Notes the directors can actually read",
      "A bridge from the accounts to the tax computation",
      "A list of what is still outstanding before signing",
    ],
    prepare: [
      "The year's books, or the records if the books are not yet written up",
      "Fixed-asset additions and disposals",
      "Loan agreements and related-party balances",
      "Stock count, or the basis you use where a count is impractical",
    ],
  },
  {
    slug: "tax-vat",
    title: "Tax and VAT",
    nav: "Tax & VAT (GRA)",
    short: "VAT, withholding tax and income tax, filed against current GRA rules.",
    summary:
      "We prepare and review Ghana Revenue Authority filings. Rates and deadlines stay in the working papers, not in someone's memory.",
    audience: "Registered businesses with VAT, withholding, corporate income tax or personal business income to file.",
    includes: [
      "Monthly VAT, NHIL and GETFund returns",
      "Withholding-tax returns on supplier and other prescribed payments",
      "Corporate and personal income-tax computations and annual returns",
      "Quarterly corporate instalments from the self-assessment",
      "A check of the current levy position before a return is submitted",
    ],
    prepare: [
      "Sales and purchase listings for the period",
      "Withholding certificates issued and received",
      "Prior assessments, if any are still open",
      "The signed accounts, for an annual return",
    ],
  },
  {
    slug: "payroll",
    title: "Payroll, PAYE and SSNIT",
    nav: "Payroll, PAYE & SSNIT",
    short: "Payslips, PAYE and pension contributions on the statutory dates.",
    summary:
      "We run the monthly payroll, deduct PAYE on the published bands, and line up the SSNIT remittance with the same figures.",
    audience: "Employers who want one set of numbers for the payslip, the GRA return and the pension contribution.",
    includes: [
      "Monthly payroll and payslips",
      "PAYE calculated on the current GRA bands",
      "PAYE return and payment schedule by the 15th",
      "SSNIT first-tier and mandatory second-tier figures for remittance within 14 days of month-end",
      "A leaver and starter checklist",
    ],
    prepare: [
      "Staff names, TIN and SSNIT numbers",
      "Basic salary, allowances and any benefits in kind",
      "Joiners, leavers and unpaid leave",
      "Approved pension or provident contributions beyond the statutory scheme",
    ],
  },
  {
    slug: "audit-support",
    title: "Audit support",
    nav: "Audit support",
    short: "Schedules and answers ready before the auditor asks for them.",
    summary:
      "We prepare the file an external auditor will ask for, and we stay in the conversation until the points are cleared.",
    audience: "Companies that already have, or are about to appoint, an independent auditor.",
    includes: [
      "Lead schedules that tie to the accounts",
      "Sample support for revenue, purchases and payroll",
      "Confirmations drafted for banks, lawyers and related parties",
      "A tracker of auditor requests and what was sent",
      "Help with adjusting journals the auditor proposes",
    ],
    prepare: [
      "Last year's signed accounts and management letter",
      "Access to the ledger and the bank portal",
      "The engagement letter with your auditor, so the scope is clear",
    ],
  },
  {
    slug: "advisory",
    title: "Advisory",
    nav: "Advisory",
    short: "Decisions on structure, cash and a transaction, written down.",
    summary:
      "Short, scoped advice for owners who are hiring, borrowing, pricing a job, or changing how the company is set up.",
    audience: "Directors who want a written view before they commit, not an open-ended retainer.",
    includes: [
      "A scoped letter before the work starts",
      "Cash and margin reviews from your own figures",
      "Comments on a contract, a loan or a related-party arrangement",
      "A plain explanation of the tax consequence we can see from the facts you give us",
      "A short memo you can share with the other directors",
    ],
    prepare: [
      "The question, in a paragraph",
      "The draft agreement or the latest management figures",
      "The date you need an answer by",
    ],
  },
];

export function getService(slug: string): Service | undefined {
  return services.find((service) => service.slug === slug);
}
