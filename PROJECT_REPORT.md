# Instagram account management · Editorial workflow

This internal platform coordinates employees who manage social accounts for different projects. It separates account connection, content preparation, editorial review and publication so a team can tell who prepared a post and what happened to it.

## Prepare and review a campaign post

1. Connect a test Instagram account through the Meta authorization flow. Check the connection before assigning work so a disconnected account is discovered early.
2. An employee prepares a post with its target account, media, caption and scheduled time. The API associates the post with its creator and can retain project and campaign references.
3. An administrator reviews the post. The review endpoint accepts approval or rejection. A separate administrator action can request immediate publication and return the resulting status, timestamp or error.

## What the status tells a manager

An approved caption has passed editorial review. A publication timestamp and provider result answer a different question about delivery. Keeping those states separate helps the team investigate a post that was approved but never appeared.

## Suggested demo

Use a test account to create a draft. Check that an employee cannot perform the administrator review action. Reject the draft and inspect its status. Review a second example and stop before publication to avoid posting publicly.

## Scope and limitations

A scheduled time alone does not prove automatic delivery. Provider permissions, media availability, token expiry and scheduling behavior require integration testing. Repository code alone does not establish account capacity.

## Explore the implementation

- [Post lifecycle](backend/app/api/v1/social_posts.py)
- [Meta account connection](backend/app/services/meta_service.py)
- [OAuth acceptance tests](backend/tests/test_instagram_oauth_acceptance.py)

[Return to the README](README.md)
