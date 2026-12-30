export const MAX_WHATSAPP_ATTEMPTS = 4;

export const safeRetryErrorCodes = Object.freeze([
  'PREPARATION_FAILED',
  'TEMPLATE_VERIFICATION_FAILED',
  'LEASE_INSUFFICIENT',
  'TEMPLATE_NOT_APPROVED',
]);

export function isManualRetryCandidate(message) {
  return Boolean(
    message &&
    message.status === 'FAILED' &&
    message.providerMessageId == null &&
    message.acceptedAt == null &&
    Number.isInteger(message.attemptCount) &&
    message.attemptCount >= 1 &&
    message.attemptCount < MAX_WHATSAPP_ATTEMPTS &&
    safeRetryErrorCodes.includes(message.lastErrorCode)
  );
}
