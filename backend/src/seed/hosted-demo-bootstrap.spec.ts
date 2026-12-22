import { validateNeonDemoTarget } from './hosted-demo-bootstrap';

describe('hosted demo target validation', () => {
  const valid =
    'postgresql://owner:private-password@ep-demo.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

  it('returns only non-secret target details for a direct Neon connection', () => {
    expect(validateNeonDemoTarget(valid)).toEqual({
      host: 'ep-demo.ap-southeast-1.aws.neon.tech',
      database: 'neondb',
    });
  });

  it.each([
    'not-a-url',
    'postgresql://owner:private-password@localhost:5433/SwasthOS?sslmode=require',
    valid.replace('.neon.tech/', '.neon.tech.example.com/'),
    valid.replace('?sslmode=require&channel_binding=require', ''),
    valid.replace('sslmode=require', 'sslmode=disable'),
    valid.replace('owner:private-password@', 'owner@'),
    valid.replace('/neondb?', '/?'),
    valid.replace('ep-demo.', 'ep-demo-pooler.'),
  ])(
    'rejects invalid, local, insecure or pooled targets without disclosing secrets',
    (value) => {
      expect(() => validateNeonDemoTarget(value)).toThrow();
      try {
        validateNeonDemoTarget(value);
      } catch (error) {
        expect((error as Error).message).not.toContain('private-password');
        expect((error as Error).message).not.toContain(value);
      }
    },
  );
});
