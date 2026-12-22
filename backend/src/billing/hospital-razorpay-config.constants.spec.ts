import { buildHospitalRazorpayWebhookUrl } from './hospital-razorpay-config.constants';

describe('public webhook URL configuration compatibility', () => {
  const keys = ['SwasthOS_PUBLIC_API_URL', 'MEDIOS_PUBLIC_API_URL', 'PUBLIC_API_URL'] as const;
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));

  beforeEach(() => { keys.forEach(key => { delete process.env[key]; }); });
  afterEach(() => {
    keys.forEach(key => {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    });
  });

  it('retains an existing MEDIOS_PUBLIC_API_URL deployment', () => {
    process.env.MEDIOS_PUBLIC_API_URL = 'https://api.example.test/';
    expect(buildHospitalRazorpayWebhookUrl('route')).toBe('https://api.example.test/webhooks/razorpay/route');
  });

  it('allows the new name while preserving the generic fallback', () => {
    process.env.PUBLIC_API_URL = 'https://generic.example.test';
    expect(buildHospitalRazorpayWebhookUrl('route')).toBe('https://generic.example.test/webhooks/razorpay/route');
    process.env.SwasthOS_PUBLIC_API_URL = 'https://new.example.test';
    expect(buildHospitalRazorpayWebhookUrl('route')).toBe('https://new.example.test/webhooks/razorpay/route');
  });
});
