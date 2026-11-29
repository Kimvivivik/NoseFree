# Unapplied SQL drafts

These files are proposals, not CLI migrations. Never move them into migrations/ or apply them to Cloud without explicit review and approval. Existing production migrations remain unchanged.

202611260001_report_assessments.sql proposes immutable environment/assessment history, rules, security-invoker read views and one additive parent composite UNIQUE. Tests execute it only inside disposable PGlite, not Supabase. See docs/architecture/report-storage-design.md for assumptions, untested cases and approval gates. No backend persistence endpoint or Report implementation exists yet.
