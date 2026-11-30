# assessment

Implemented: score.ts pure validation/weights/classification; riskPolicy.ts approved versioned scale engine; service.ts pure same-owner/current-KST-date/provenance assessment; HomeAssessment.tsx composes existing record/environment states.

Application policy environment-risk-v1 is now approved: PM2.5-only, upper-inclusive [15,25,35,55,75] boundaries; humidity is display-only. Home calculates when today's own record and fresh same-KST-day model PM2.5 exist. Legacy TEST-ONLY policies remain test fixtures. No DB writes or historical recalculation. See docs/architecture/environment-risk-v1.md for current behavior; assessment-implementation.md records the previous unconfirmed-policy phase.
