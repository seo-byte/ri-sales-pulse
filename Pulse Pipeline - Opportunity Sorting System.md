# Pulse Pipeline — Opportunity Sorting System

**For:** Vlad & Twyla
**Last Updated:** March 24, 2026

---

## What Is the Pulse Pipeline?

The Pulse Pipeline is a temperature-based view of every sales opportunity across Restoration Inbound. Instead of tracking where a lead sits in a traditional sales funnel (scheduled, showed, negotiating), Pulse sorts opportunities by **how engaged they actually are right now**.

Every opportunity from the five sales-related pipelines gets automatically copied into Pulse and placed into one of six stages based on two factors: where the lead is in the sales process, and how recently anyone has been in contact with them.

---

## The Six Pulse Stages

| Stage | What It Means |
|---|---|
| **Cold Lead** | New, untouched, or gone quiet. Either just came in and nobody has engaged yet, or contact was attempted but there's been no meaningful response. Also includes leads that were once active but have gone stale. |
| **Warm Lead** | Active conversation happening. Someone has connected with this lead — they've had an intro call, they're scheduled for something, or they're in an active back-and-forth. There's real engagement. |
| **Hot Lead** | High intent, close to closing. Analysis calls, negotiations, meetings that have been showed — these leads are in the final stretch and need priority attention. |
| **Opted Out** | Dead or disqualified. Closed lost, bad leads, failed BANT, cancelled — any lead that's no longer a viable opportunity. |
| **Sold** | Closed won. The deal is done. |

---

## How Leads Get Sorted

The system uses a two-layer approach. Layer 1 handles the obvious cases. Layer 2 handles everything else with a hybrid of stage position and recency.

### Layer 1 — Status Overrides

These are non-negotiable. If a lead's status or stage clearly indicates a final outcome, it goes directly to the right bucket with no further evaluation.

**Goes to Sold:** Any opportunity marked as "won" in the CRM, or sitting in a stage like Closed Won or Sold.

**Goes to Opted Out:** Any opportunity marked as "lost" or "abandoned" in the CRM, or sitting in a stage like Closed Lost, Bad Lead, Disqualified, or Client Cancelled.

### Layer 2 — Hybrid Scoring (Stage + Recency)

For every open opportunity, the system does two things:

**First, it sets a baseline temperature from the source stage name.** This is where the lead sits in the original pipeline:

- Stages like "New Lead," "Initial Inquiry," "Contact Attempted," "No Show," "Needs Rescheduling," and "Long Term Follow Up" start as **Cold Lead** — these are either brand new with no engagement, or the engagement has stalled.

- Stages like "Connected," "Intro Call Scheduled," "Intro Call Completed," "QA'd Lead," and "Reconnected" start as **Warm Lead** — there's an active conversation and the lead is responding.

- Stages like "Analysis Call Scheduled," "Analysis Call Completed," "Negotiations," "Appointment Set/Showed," and "Meeting Scheduled" start as **Hot Lead** — the lead is deep in the process and close to a decision.

**Second, it checks recency and demotes if the lead has gone stale.** This is the critical part. A lead's stage might say "Negotiations," but if nobody has touched it in two months, it's not really hot. The system uses three time thresholds:

| Time Since Last Activity | What Happens |
|---|---|
| **Under 7 days** | Temperature holds. Recent activity = trust the stage. |
| **8–30 days** | Hot leads get demoted to Warm. Everything else stays. |
| **Over 90 days** | Everything gets forced to Cold, regardless of stage. |

**The system only demotes, never promotes.** A Cold Lead that came in yesterday stays Cold — it doesn't jump to Hot just because it's fresh. But a Hot Lead in Negotiations that hasn't been contacted in 90+ days drops to Cold because it's clearly gone dark.

---

## Where the Data Comes From

Pulse pulls opportunities from five source pipelines:

1. **Sales Pipeline** — the primary legacy pipeline
2. **2026 Sales Pipeline** — the current active pipeline
3. **Inbound Pipeline** — inbound leads
4. **Outbound Pipeline** — outbound prospecting
5. **Facebook Sales Pipeline** — social leads

The system runs automatically every morning at 6:00 AM Central and also syncs on a recurring interval throughout the day. It checks every opportunity in these pipelines, determines the correct Pulse stage, and either creates it in the Pulse Pipeline (if new) or updates it (if the temperature has changed).

---

## What This Means for Day-to-Day Work

**Hot Leads** are the priority list. If something is in Hot, it means both the stage position and the recency say this lead is active and close. These need immediate attention.

**Warm Leads** are the working pipeline. Active conversations that need to be moved forward. Some of these may have been Hot leads that cooled off slightly — check the notes and re-engage.

**Cold Leads** are the opportunity pool. Some are brand new and need first contact. Others were once active but went quiet. The key question for each one: is there still a real opportunity here, or should it move to Opted Out?

**Opted Out** is the graveyard. Don't spend time here unless you're doing a recovery campaign.

The Pulse Pipeline gives a single, honest view of where every opportunity actually stands — not where someone last dragged it in the CRM, but where the engagement data says it belongs.
