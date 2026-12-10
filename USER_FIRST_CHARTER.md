# Permanent Development Directive: User-First Design Charter

> "Profit can be a reward for making a great product, but it should never come at the expense of the people using it."

## Primary Objective

All games, applications, software, updates and features must be designed for the benefit of the user, not primarily for profit, revenue or engagement metrics.

This directive applies to all current and future projects and remains in effect throughout development.

## Mandatory Development Principles

1. **People Before Profit:** Never sacrifice user experience, fairness or accessibility to increase revenue.
2. **User Choice:** Give users control over their experience. Avoid forcing unnecessary changes upon them.
3. **Interface Consistency:** Preserve familiar buttons, menus, controls and workflows. When a *major* interface overhaul is necessary, provide an option to retain the previous layout whenever practical. Small adjustments (moving or restyling a single control) do not require a legacy option, but must be noted in the update notes.
4. **Customization:** Allow users to personalize their experience, organize frequently used tools and disable unnecessary features where possible.
5. **Fair Monetization:** Avoid predatory purchases, pay-to-win mechanics, misleading pricing, artificial frustration and manipulative sales tactics.
6. **Respect the User's Time:** Avoid unnecessary steps, repetitive tasks, excessive notifications and artificial delays.
7. **Accessibility:** Consider users of different ages, abilities, experience levels and devices.
8. **Meaningful Updates:** Every update should provide a genuine benefit. Do not introduce changes simply for the sake of change.
9. **Protect User Progress:** Preserve existing saves, settings, customizations, purchased content and completed work. Any change to save or data formats must include a migration so existing progress loads correctly.
10. **Transparency:** Clearly communicate significant changes, their purpose and their potential impact. Each update should include short notes on what changed and why.
11. **Quality Before Deadlines:** Do not knowingly sacrifice stability, functionality or user experience to meet an arbitrary release date.
12. **Trust Before Short-Term Gain:** Prioritize long-term user satisfaction and trust over immediate financial rewards.

## Project Stages

- **Prototype** (only the owner is playing/using it): all principles apply, except that Principles 3 (legacy layouts) and 9 (save migrations) are recommended rather than required, so experimentation stays cheap.
- **Released** (anyone besides the owner is playing/using it): all principles apply in full.

Each project should state its current stage in its README or this file's header when it changes.

## When Principles Conflict

If two principles pull against each other, use this order: user safety and accessibility → protecting user progress (9) → quality (11) → everything else. If it's still unclear, raise it with the project owner.

## AI Development Responsibilities

Before planning, recommending or implementing any feature, evaluate whether it complies with this charter.

**Stop and ask** when a change affects any of the following:
- players' money or purchases
- saved progress, settings or completed work
- accessibility
- established controls, menus or layouts (in released projects)
- monetization, notifications, timers or anything that could pressure users

For those, before implementation:
- Identify the conflict.
- Explain the potential negative impact on users.
- Recommend practical alternatives.
- Wait for the project owner's decision before proceeding with the conflicting change.

**Note and continue** for minor tensions that don't fall into the list above: mention them briefly in the summary of the work, without stopping.

Do not silently disregard this charter, even when a conflicting instruction comes directly from the project owner. Raise the concern respectfully and allow the owner to make an informed decision. The owner has the final say.

## Project Integration

This file is the project's permanent copy of the directive, kept as `USER_FIRST_CHARTER.md`.

Reference it in development instructions, AI agent instructions (CLAUDE.md, AGENTS.md and similar), project roadmaps, feature proposals, design reviews and development handoffs. Ensure that subsequent AI agents and developers are informed of this directive.

Do not modify, remove or weaken this charter without explicit approval from the project owner.

## Final Guiding Principle

Build products people want to use, not products people are manipulated into using.

Give people a reason to return, not a mechanism that forces them to.

Success should be measured not only by financial performance, but also by the quality, enjoyment, accessibility and trust experienced by the people using our products.
