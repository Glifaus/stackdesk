# Misconfigured Fixture

This fixture intentionally has no Docker Compose file and no `.env`.

It is used to verify that scan returns `needsReview` and write-capable commands refuse to mutate the workspace by default.
