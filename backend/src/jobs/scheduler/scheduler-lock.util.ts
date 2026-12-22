/** Deterministic PostgreSQL advisory lock key for SwasthOS scheduler leader election. */
export const SwasthOS_JOB_SCHEDULER_LOCK_KEY = 'SwasthOS:job-scheduler:leader';

/** Production default; override via JOB_SCHEDULER_LEADER_LOCK_KEY for isolated integration tests. */
export function resolveJobSchedulerLeaderLockKey(): string {
  const override = process.env.JOB_SCHEDULER_LEADER_LOCK_KEY?.trim();
  return override || SwasthOS_JOB_SCHEDULER_LOCK_KEY;
}
