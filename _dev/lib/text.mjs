const MAX_SHORT_TEXT_LENGTH = 240;

export function compactText(value, maxLength = MAX_SHORT_TEXT_LENGTH) {
  if (value === undefined || value === null) {
    return value;
  }

  const text = String(value).replace(/\s+/gu, ' ').trim();
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 3))}...`;
}

export function redactCommandText(value) {
  return compactText(String(value ?? '')
    .replace(/\b(https?:\/\/)([^/\s:@]+):([^@\s/]+)@/giu, '$1[redacted]@')
    .replace(/([A-Za-z0-9_]*(?:PASSWORD|TOKEN|SECRET|KEY)[A-Za-z0-9_]*\s*=\s*)(["']?)[^\s"']+/giu, '$1$2[redacted]')
    .replace(/(--(?:api-?key|token|secret|password)\s+)(["']?)[^\s"']+/giu, '$1$2[redacted]')
    .replace(/(Authorization\s*[:=]\s*)(["']?)(?:Bearer\s+)?[^\s"']+/giu, '$1$2[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/giu, '$1[redacted]')
    .replace(/\b(?:sk|ghp|github_pat|xox[baprs])_[A-Za-z0-9._-]+/giu, '[redacted-token]'), 320);
}
