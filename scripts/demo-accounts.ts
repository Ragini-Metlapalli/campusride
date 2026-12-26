/**
 * The people in the demo. The names are made up. ".example" addresses can never belong to
 * anyone, and neither can phone numbers that start with 0.
 */
export const demoAccounts = [
  account("Priya Nair", "priya", "0000000001"),
  account("Rohan Mehta", "rohan", "0000000002"),
  account("Ananya Rao", "ananya", "0000000003"),
  account("Arjun Menon", "arjun", "0000000004"),
  account("Meera Iyer", "meera", "0000000005"),
  account("Vikram Singh", "vikram", "0000000006"),
  account("Sneha Patil", "sneha", "0000000007"),
  account("Nikhil Das", "nikhil", "0000000008"),
  account("Karthik Reddy", "karthik", "0000000009"),
  account("Divya Shetty", "divya", "0000000010"),
  account("Farhan Ali", "farhan", "0000000011"),
  account("Latha Krishnan", "admin", "0000000012", "admin"),
];

/** The ID of a dummy account, for example of "priya". */
export function demoId(short: string) {
  return `demo-${short}`;
}

function account(name: string, short: string, phone: string, role: "student" | "admin" = "student") {
  return { id: demoId(short), name, email: `${short}@campusride.example`, phone, role };
}
