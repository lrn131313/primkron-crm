export function canStorno(invoice: {
  invoice_type: string;
  anaf_status: string;
  has_storno: boolean;
}): { allowed: boolean; reason?: string } {
  if (invoice.invoice_type === 'storno')
    return { allowed: false, reason: 'Nu poți storna o factură storno' };
  if (invoice.anaf_status !== 'accepted')
    return { allowed: false, reason: 'Doar facturile acceptate de ANAF pot fi stornate' };
  if (invoice.has_storno) return { allowed: false, reason: 'Factură deja stornată' };
  return { allowed: true };
}

export function isValidStornoDate(issueDate: string, originalIssueDate: string): boolean {
  // Compare as plain YYYY-MM-DD strings (lexically safe, no timezone issues)
  const d = new Date();
  const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return issueDate >= originalIssueDate && issueDate <= todayStr;
}
