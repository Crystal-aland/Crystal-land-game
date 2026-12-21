const DEFAULT_OWNER_EMAILS = ["lahrinikita9@gmail.com"];

function ownerEmails(): string[] {
  const configured = (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_OWNER_EMAILS;
}

export function getOwnerEmails(): string[] {
  return ownerEmails();
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ownerEmails().includes(email.trim().toLowerCase());
}
