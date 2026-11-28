// Log lines never carry a full email address or phone number (review R19): a***@domain or +97250****04.

export function maskRecipient(r: string | null | undefined): string {
  if (!r) return "";
  const at = r.lastIndexOf("@");
  if (at > 0) return `${r[0]}***${r.slice(at)}`;
  const digits = r.replace(/[^\d+]/g, "");
  if (digits.length <= 4) return "****";
  return `${digits.slice(0, Math.min(6, digits.length - 4))}****${digits.slice(-2)}`;
}
