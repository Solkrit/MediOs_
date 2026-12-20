import { ServiceUnavailableException } from '@nestjs/common';
import { PaymentCheckoutService } from './payment-checkout.service';
import { PaymentReconciliationService } from './payment-reconciliation.service';
import { PaymentsService } from './payments.service';
import { RazorpayMerchantResolver } from './razorpay-merchant.resolver';
import { RazorpayWebhookController } from './razorpay-webhook.controller';
import { RazorpayService } from './razorpay.service';
import { RefundReconciliationService } from './refund-reconciliation.service';
import { RefundsService } from './refunds.service';

// No dependencies or valid request arguments: disabled operations must reject
// before touching the database, reading credentials, or contacting the provider.
const entryPoints: Array<[string, object, string]> = [
  ...[
    'createPaymentLink',
    'createRefund',
    'fetchPaymentLink',
    'fetchPayment',
    'fetchRefund',
    'listPaymentLinksByReferenceId',
    'listRefundsForPayment',
  ].map((method): [string, object, string] => [
    `provider ${method}`,
    RazorpayService.prototype,
    method,
  ]),
  ['payment link', PaymentsService.prototype, 'initiatePayment'],
  [
    'payment webhook service',
    PaymentsService.prototype,
    'handleRazorpayWebhook',
  ],
  ['checkout', PaymentCheckoutService.prototype, 'createCheckoutIntent'],
  ...[
    'createRefund',
    'approveRefund',
    'executeApprovedRefund',
    'processRefundWebhook',
  ].map((method): [string, object, string] => [
    `refund ${method}`,
    RefundsService.prototype,
    method,
  ]),
  [
    'payment reconciliation',
    PaymentReconciliationService.prototype,
    'reconcilePayment',
  ],
  [
    'refund reconciliation',
    RefundReconciliationService.prototype,
    'reconcileRefund',
  ],
  [
    'platform webhook',
    RazorpayWebhookController.prototype,
    'handlePlatformWebhook',
  ],
  [
    'hospital webhook',
    RazorpayWebhookController.prototype,
    'handleHospitalWebhook',
  ],
  ['new merchant', RazorpayMerchantResolver.prototype, 'resolveForNewPayment'],
  [
    'existing merchant',
    RazorpayMerchantResolver.prototype,
    'resolveForPayment',
  ],
];

describe('Razorpay disabled integration', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.RAZORPAY_ENABLED = 'false';
    // A local mock must not bypass an explicitly disabled integration.
    process.env.RAZORPAY_MOCK_MODE = 'true';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it.each(entryPoints)(
    'blocks %s before any side effects',
    async (_, prototype, method) => {
      const instance: object = Object.create(prototype);
      await expect(
        Promise.resolve().then(() =>
          Reflect.apply(Reflect.get(prototype, method), instance, []),
        ),
      ).rejects.toMatchObject({
        status: 503,
        message: 'Online payments are disabled',
      });
    },
  );

  it('blocks platform merchant credentials even when configured', () => {
    process.env.RAZORPAY_KEY_ID = 'test-key';
    process.env.RAZORPAY_KEY_SECRET = 'test-secret';
    const resolver = new RazorpayMerchantResolver(undefined!, undefined!);
    expect(() => resolver.resolvePlatformMerchant()).toThrow(
      ServiceUnavailableException,
    );
  });
});
