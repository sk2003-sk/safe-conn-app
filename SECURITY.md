# Security

Session checks protect authenticated screens and the moderation API. Postgres grants protect private profile fields, and RLS restricts chat rows, messages, media and notifications to the relevant members. The direct-chat RPC derives its caller from the session JWT and runs under the caller's database privileges.

Open issues include enforcing moderation at publish time, validating authenticated hosted schema policies, migrating legacy story assets to protected delivery, and reviewing production auth configuration and rate limits. The legacy public media bucket cannot enforce story expiry for a copied asset URL. Story viewers cannot use the Storage API to mint a signed URL for someone else’s story. The server streams new assets after the audience check. Keep moderation, server storage and database administration credentials server-side and out of Git.
