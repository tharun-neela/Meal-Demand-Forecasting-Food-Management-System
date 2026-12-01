export type StaffRole =
  | "Manager"
  | "Head Cook"
  | "Prep Cook"
  | "Serving"
  | "Dishwashers & Cleaning Staff";

export interface StaffRecord {
  uid: string;
  name: string;
  role: StaffRole;
  diningHall: string;
  phone: string;
  salary: number;
}

export const STAFF_ROLE_OPTIONS: StaffRole[] = [
  "Manager",
  "Head Cook",
  "Prep Cook",
  "Serving",
  "Dishwashers & Cleaning Staff",
];

export function formatSalaryInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export const DEFAULT_STAFF: StaffRecord[] = [
  // BH-01 Mess
  {
    uid: "MM-101",
    name: "Mr. Ramesh Verma",
    role: "Manager",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 10101",
    salary: 52000,
  },
  {
    uid: "KS-101",
    name: "Chef Gurpreet Singh",
    role: "Head Cook",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11201",
    salary: 38000,
  },
  {
    uid: "KS-102",
    name: "Balwinder Sandhu",
    role: "Prep Cook",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11202",
    salary: 24500,
  },
  {
    uid: "KS-103",
    name: "Raju Paswan",
    role: "Serving",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11203",
    salary: 18500,
  },
  {
    uid: "KS-104",
    name: "Mahesh Chauhan",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11204",
    salary: 16000,
  },

  // BH-02 Mess
  {
    uid: "MM-201",
    name: "Mr. Manoj Kumar",
    role: "Manager",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 20101",
    salary: 50000,
  },
  {
    uid: "KS-201",
    name: "Chef Harjinder Gill",
    role: "Head Cook",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21201",
    salary: 36500,
  },
  {
    uid: "KS-202",
    name: "Sundeep Nair",
    role: "Prep Cook",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21202",
    salary: 23500,
  },
  {
    uid: "KS-203",
    name: "Dinesh Yadav",
    role: "Serving",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21203",
    salary: 18000,
  },
  {
    uid: "KS-204",
    name: "Satpal Meena",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21204",
    salary: 15500,
  },

  // BH-03 Mess
  {
    uid: "MM-301",
    name: "Mr. Amit Sharma",
    role: "Manager",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 30101",
    salary: 51000,
  },
  {
    uid: "KS-301",
    name: "Chef Kuldeep Tiwari",
    role: "Head Cook",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31201",
    salary: 37000,
  },
  {
    uid: "KS-302",
    name: "Mohammad Aslam",
    role: "Prep Cook",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31202",
    salary: 25000,
  },
  {
    uid: "KS-303",
    name: "Vikash Mondal",
    role: "Serving",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31203",
    salary: 18500,
  },
  {
    uid: "KS-304",
    name: "Rameshwar Das",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31204",
    salary: 16200,
  },

  // BH-04 Mess
  {
    uid: "MM-401",
    name: "Mr. Deepak Mishra",
    role: "Manager",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 40101",
    salary: 54000,
  },
  {
    uid: "KS-401",
    name: "Chef Parminder Brar",
    role: "Head Cook",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41201",
    salary: 39000,
  },
  {
    uid: "KS-402",
    name: "Arvind Rawat",
    role: "Prep Cook",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41202",
    salary: 25500,
  },
  {
    uid: "KS-403",
    name: "Pankaj Bisht",
    role: "Serving",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41203",
    salary: 19000,
  },
  {
    uid: "KS-404",
    name: "Bhola Prasad",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41204",
    salary: 16500,
  },

  // BH-05 Mess
  {
    uid: "MM-501",
    name: "Mr. Anil Kapoor",
    role: "Manager",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 50101",
    salary: 51500,
  },
  {
    uid: "KS-501",
    name: "Chef Jaswant Bedi",
    role: "Head Cook",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51201",
    salary: 37500,
  },
  {
    uid: "KS-502",
    name: "Naresh Solanki",
    role: "Prep Cook",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51202",
    salary: 24000,
  },
  {
    uid: "KS-503",
    name: "Santosh Thakur",
    role: "Serving",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51203",
    salary: 18500,
  },
  {
    uid: "KS-504",
    name: "Lallan Kumar",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51204",
    salary: 16000,
  },
];
