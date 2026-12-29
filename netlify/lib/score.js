const POINTS = { pass: 1, warn: 0.5, fail: 0 };

export function gradeFor(score) {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 40) return "D";
  return "F";
}

export function scoreChecks(checks) {
  // "info" checks are shown but don't count toward the score
  const scored = checks.filter((c) => c.status !== "info");
  const earned = scored.reduce((sum, c) => sum + POINTS[c.status], 0);
  const score = scored.length ? Math.round((earned / scored.length) * 100) : 0;

  const counts = {
    passed: checks.filter((c) => c.status === "pass").length,
    toImprove: checks.filter((c) => c.status === "warn").length,
    missing: checks.filter((c) => c.status === "fail").length,
  };

  // per group, for the category cards: { Security: { passed: 4, total: 6 }, ... }
  const groups = {};
  for (const c of scored) {
    groups[c.group] ??= { passed: 0, total: 0 };
    groups[c.group].total += 1;
    if (c.status === "pass") groups[c.group].passed += 1;
  }

  return { score, grade: gradeFor(score), counts, groups };
}