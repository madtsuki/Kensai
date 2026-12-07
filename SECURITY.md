# Security

## Reporting a vulnerability

Please report security problems privately, not in a public issue or pull request: open the repository's **Security** tab and choose **Report a vulnerability**. We aim to answer within a week.

Useful to report:

- Getting past server-side run validation: scores, souls, loot or Mythics the server should have refused.
- Reading or changing another player's account, runs, items or settings.
- Authentication or session problems, leaked personal data, injection or cross-site scripting.

Not a vulnerability: changing the game in your own browser when the server still rejects or flags the result. The anti-cheat code is public on purpose; the server is the authority.

## Testing

Test against a local copy (`pnpm dev`, see `CONTRIBUTING.md`), never against other players' accounts or the production site. Do not run load tests or denial-of-service attempts against production.
