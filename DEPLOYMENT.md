# Deployment

The application uses Vercel and Supabase. See [README.md](README.md) for initial configuration and [.env.example](.env.example) for environment variable names.

1. Apply [db/schema.sql](db/schema.sql) to a disposable local stack and run both suites in [TEST_REPORT.md](TEST_REPORT.md).
2. Verify the schema against a staging Supabase project with representative existing data. Confirm existing conversations and story history still open after the migration.
3. Have a Supabase administrator verify backup and recovery access and apply the schema to the correct hosted project.
4. Deploy the tested revision and verify sign-in, reciprocal thread creation, realtime delivery, notifications and Settings with authenticated test accounts.
5. Roll back the app through Vercel if needed. The previous client can still read and use existing conversations. Review database rollback separately before changing stored data.

The direct-chat migration was applied to the disposable local database. Hosted schema application requires authorized Supabase administrative access. A working server-only OpenAI key is required to verify hosted media safety checks. Future calls, live broadcasts, licensed audio and monetization require service and licensing decisions in their respective phases.
