import { ServiceUnavailableException } from '@nestjs/common';
import { parseBooleanEnv } from './app-environment';

// Preserve existing deployments unless the integration is explicitly disabled.
export function isRazorpayEnabled(): boolean {
  return parseBooleanEnv(process.env.RAZORPAY_ENABLED, true);
}

export function assertRazorpayEnabled(): void {
  if (!isRazorpayEnabled()) {
    throw new ServiceUnavailableException('Online payments are disabled');
  }
}
