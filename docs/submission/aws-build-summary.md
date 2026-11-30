# Astrashop Build Summary

We developed Astrashop from an exact-item reservation workflow into a campus shop and student exchange prototype. The current interface is deployed on AWS. This summary explains the build process, key engineering decisions, and the checks completed before release.

## Define the main journey

We started with one student searching for a course supply, reserving a unit, and collecting it from a shop. We defined the catalog and reservation API contract before connecting the two interfaces. The local server runs the actual request handlers with disposable in-memory stores, so we could test complete flows without changing production data.

## Protect inventory and retries

We built the shop API in Node.js 22. A DynamoDB transaction reduces stock and creates the reservation together. Conditional writes protect the last unit and the limit of three active holds per student per shop. The client reuses a request ID after a lost response. Shelf recounts include the expected version, so a concurrent reservation cannot be overwritten. Collection, release, and expiry can close each hold only once.

## Add accounts and shared campus services

We added Cognito campus sign-in, account-bound pickup passes, and roles for staff, owners, moderators, and platform administrators. Shop permissions come from tenancy records. The marketplace adds listings, profiles, saved offers, comments, private messages, confirmed exchanges, buyer reviews, and moderation. A private Valkey service applies request limits.

## Build and review the interface

We used React, TypeScript, and Vite for the responsive web app. The redesign introduced a shared teal and cream interface, product photography, marketplace navigation, and a separate staff workspace. We fixed account-switch response races, malformed item links, item error recovery, sign-in focus, and text overflow. A later review fixed accessible link names, heading levels, stock form semantics, and text contrast.

## Deploy and verify the release

SAM and CloudFormation provision the backend. We deployed the services in Sydney and published the revised frontend through AWS CloudShell and Amplify. On 30 November 2026, Amplify job 2 succeeded for source commit aa7de7f9daf905d99b03a8f5e3119bbb3534ed55. We matched the public HTML, JavaScript, and CSS hashes to the tested build, then checked the live catalog, item pages, marketplace, sign-in gates, and Cognito redirect.

<!-- pagebreak -->

## AWS architecture

The browser loads the interface from Amplify and calls the shop and marketplace APIs over HTTPS. API Gateway routes each request to Lambda. The functions check identity and permissions before reading or changing DynamoDB records.

| Layer | Implementation |
| --- | --- |
| Web interface | Amplify Hosting with React, TypeScript, and Vite |
| Identity | Cognito campus accounts with OAuth authorization code flow and PKCE |
| Requests | API Gateway HTTP APIs and Node.js 22 Lambda functions |
| Application records | Four DynamoDB tables for items, reservations, tenancy, and marketplace data |
| Request limits | Private ElastiCache Serverless for Valkey and Secrets Manager |
| Uploaded photos | Private S3 storage delivered through CloudFront |
| Operations | EventBridge hold expiry and CloudWatch logs, metrics, and alarms |
| Delivery | SAM, CloudFormation, and GitHub Actions |

## Validation completed

All 19 frontend tests and 89 default backend tests passed locally. Three service-dependent tests were skipped in that command. The real-service CI job passed. All six CI jobs passed for the released source, including service integration, browser regressions, templates, and container stress and recovery.

Twelve feature workflow groups, ten browser regression groups, and 42 axe scans passed. Accessibility checks covered desktop and phone layouts, headings, contrast, form semantics, and button hover states. The results apply to the checked states.

Live public API reads returned HTTP 200. Private reservation and inbox routes returned HTTP 401 without a token. CORS allowed the production origin. The site retained CSP, HSTS, and nosniff headers. The deployed browser checks recorded no page errors.

## Current scope and next step

The live catalog uses sample stock and labelled reference photos. Complete authenticated flows were tested with local demo accounts. A production reservation and handover still need a real campus account and an assigned shop team. Supply payments take place at the counter. A supervised campus pilot should measure confirmation time, completed pickups, and no-shows.

## Project access and evidence

Live prototype: https://main.d122punxfnd0ue.amplifyapp.com/

Code repository: https://github.com/StackOverHack-Hub/Astrashop

Release CI: https://github.com/StackOverHack-Hub/Astrashop/actions/runs/46444512562

The repository contains the architecture, setup instructions, test scripts, release review, and deployment record under README.md and docs/.
