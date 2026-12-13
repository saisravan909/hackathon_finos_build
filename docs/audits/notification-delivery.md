# Notification delivery contract

The supported in-app notification types are defined in the server notification rules and mirrored in the OpenAPI-generated schemas. Each supported type has a domain emitter:

- Registration submission and decisions: registration routes
- Team join requests and acceptance: collaboration routes
- Challenge proposal submission, review changes, and approval: collaboration routes
- Mentor assignment and request status changes: mentoring routes
- Submission receipt and validation issues: submission routes
- Judge assignment and judging reminders: judging routes and the scheduled reminder worker
- Results and awards: judging routes
- Contribution checkpoints: event operations routes
- Schedule and announcements: event operations routes

`TEAM_INVITATION` is intentionally not part of the supported contract. The product currently has no invitation state transition or invitation endpoint; its team workflow is join-request based. The database enum remains additive for historical compatibility, but new code must use `TEAM_JOIN_REQUEST` or `TEAM_JOIN_ACCEPTED`.

Notification action paths are restricted to internal paths that match shipped application routes. Recipient queries include the configured event wherever the relationship is event-scoped, and read operations require both the configured event and authenticated recipient.
