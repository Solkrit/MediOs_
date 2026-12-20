import { assertRazorpayEnabled, isRazorpayEnabled } from './razorpay.config';

describe('Razorpay integration configuration', () => {
  const originalEnv = { ...process.env };
  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it.each(['false', '0', 'no'])('disables online payments with %s', (value) => {
    process.env.RAZORPAY_ENABLED = value;
    expect(isRazorpayEnabled()).toBe(false);
    expect(() => assertRazorpayEnabled()).toThrow(
      'Online payments are disabled',
    );
  });

  it.each(['true', '1', 'yes', '', 'invalid'])(
    'keeps credentials required with %s',
    (value) => {
      process.env.RAZORPAY_ENABLED = value;
      expect(isRazorpayEnabled()).toBe(true);
      expect(() => assertRazorpayEnabled()).not.toThrow();
    },
  );

  it('preserves enabled behavior when the flag is absent', () => {
    delete process.env.RAZORPAY_ENABLED;
    expect(isRazorpayEnabled()).toBe(true);
  });
});
