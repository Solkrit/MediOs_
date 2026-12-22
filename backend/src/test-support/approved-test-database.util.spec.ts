import {
  ApprovedTestDatabaseConfigError,
  assertApprovedTestDatabaseConfiguredUrl,
  ISOLATED_E2E_DATABASE_NAME,
} from '../../test/support/isolated-test-database.util';

describe('approved test database URL validation', () => {
  it('accepts SwasthOS_test in DATABASE_URL', () => {
    const url =
      'postgresql://user:secret@localhost:5432/SwasthOS_test?schema=public';
    expect(assertApprovedTestDatabaseConfiguredUrl(url)).toBe(url);
  });

  it('rejects the development SwasthOS database name', () => {
    expect(() =>
      assertApprovedTestDatabaseConfiguredUrl(
        'postgresql://user:secret@localhost:5433/SwasthOS?schema=public',
      ),
    ).toThrow(ApprovedTestDatabaseConfigError);

    try {
      assertApprovedTestDatabaseConfiguredUrl(
        'postgresql://user:secret@localhost:5433/SwasthOS?schema=public',
      );
    } catch (error) {
      expect(error).toBeInstanceOf(ApprovedTestDatabaseConfigError);
      const message = (error as Error).message;
      expect(message).toContain('SwasthOS');
      expect(message).toContain(ISOLATED_E2E_DATABASE_NAME);
      expect(message).not.toContain('secret');
      expect(message).not.toContain('postgresql://');
    }
  });

  it('rejects other non-test database names', () => {
    try {
      assertApprovedTestDatabaseConfiguredUrl(
        'postgresql://user:secret@localhost:5432/production?schema=public',
      );
      fail('expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(ApprovedTestDatabaseConfigError);
      expect((error as Error).message).toContain(
        `must name database "${ISOLATED_E2E_DATABASE_NAME}"`,
      );
      expect((error as Error).message).toContain('configured name: "production"');
      expect((error as Error).message).not.toContain('secret');
    }
  });

  it('rejects missing DATABASE_URL', () => {
    expect(() => assertApprovedTestDatabaseConfiguredUrl(undefined)).toThrow(
      /DATABASE_URL must be set/,
    );
  });
});