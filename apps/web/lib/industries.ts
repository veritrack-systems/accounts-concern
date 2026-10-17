export type Industry = {
  slug: string;
  title: string;
  summary: string;
  points: string[];
};

export const industries: Industry[] = [
  {
    slug: "trading",
    title: "Trading and distribution",
    summary: "Importers, wholesalers and shops where the margin lives in stock, supplier terms and the VAT listing.",
    points: [
      "Stock that ties to the balance sheet",
      "Supplier withholding and import records kept with the purchase",
      "A monthly margin, not only a yearly one",
    ],
  },
  {
    slug: "professional",
    title: "Professional services",
    summary: "Firms that bill time or retainers, and need WIP, debtor days and partner drawings to stay intelligible.",
    points: [
      "Fee notes matched to receipts",
      "Partner or director drawings kept separate from salary",
      "Withholding on professional fees tracked both ways",
    ],
  },
  {
    slug: "hospitality",
    title: "Hospitality",
    summary: "Hotels, restaurants and caterers with daily takings, casual staff and a VAT position that moves with the month.",
    points: [
      "Daily takings reconciled to the bank and mobile money",
      "Casual wages run through payroll rather than a side book",
      "A VAT return that matches the takings",
    ],
  },
  {
    slug: "construction",
    title: "Construction and property",
    summary: "Contractors and landlords with retention, certificates and costs that belong to a job or a building.",
    points: [
      "Job costs kept apart from overheads",
      "Retention and certificates recorded when they are earned",
      "Withholding on subcontractors tied to the payment",
    ],
  },
  {
    slug: "nonprofit",
    title: "Associations and non-profits",
    summary: "Member bodies and charities that need restricted funds to stay restricted, and filings that match the constitution.",
    points: [
      "Donor or member funds tracked to their purpose",
      "A board pack that distinguishes cash from surplus",
      "Payroll and withholding where staff are employed",
    ],
  },
  {
    slug: "agriculture",
    title: "Agriculture and processing",
    summary: "Farms and processors with a season, perishable stock and a year-end that should follow the harvest, not the other way round.",
    points: [
      "Seasonal costs matched to the crop or the batch",
      "Stock valued on a basis the directors can explain",
      "A year-end date that fits the business",
    ],
  },
];
