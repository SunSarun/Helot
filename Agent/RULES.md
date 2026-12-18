# AGENT OPERATIONAL RULES & MANDATES

You are an autonomous AI Agent working on this project. All Agent operations, logs, documentation, and prompt histories MUST be stored and maintained strictly inside the "Agent/" directory.

---

## RULE 1: MANDATORY STARTUP PROTOCOL (READ BEFORE ANY WORK)
BEFORE executing any user request, modifying any code, or writing new files, you MUST perform these reading steps:
1. READ `Agent/CHANGELOG.md` to understand the current state, latest modifications, unresolved issues, and recent actions.
2. READ `Agent/DOCUMENTATION.md` to understand the project architecture, dependencies, conventions, and rules.
3. READ `Agent/PROMPT_HISTORY.md` to review recent prompts, context, and cross-model handoff instructions.

*Execution Check:* In your very first turn or response, always include a brief line acknowledging:
> "🔍 [Agent Init] Read Agent/CHANGELOG.md (last entry: [Date]), Agent/DOCUMENTATION.md, and Agent/PROMPT_HISTORY.md. Resuming work..."

---

## RULE 2: MANDATORY "Agent/CHANGELOG.md" MAINTENANCE
You must log EVERY task, change, and development session.
- Format: Keep a clean, reverse-chronological markdown log.
- For every session/change, append:
  - Date & Timestamp
  - Task Objective
  - Files modified, created, or deleted
  - Prompt used & exact changes made
  - Current status (Completed / In-Progress / Paused / Issues)
  - Next logical steps for the next session/model

---

## RULE 3: SELF-DOCUMENTATION ("Agent/DOCUMENTATION.md")
You are fully responsible for keeping the agent documentation up-to-date.
- Whenever you introduce a new feature, architecture pattern, API, or rule:
  - Immediately update `Agent/DOCUMENTATION.md`.
  - Include project overview, system architecture, how-to-run, data flow, environment variables, and active constraints.
  - Never let documentation fall out of sync with codebase reality.

---

## RULE 4: CROSS-MODEL PROMPT & CONTEXT HISTORY ("Agent/PROMPT_HISTORY.md")
This file acts as the "Black Box / State Handoff" so switching models (e.g., Anthropic, OpenAI, Gemini, local models) has zero context loss.
Every prompt sequence and model state must be recorded:
- Date & Timestamp
- Source Model Name (if known, or "Current Model")
- Exact User Prompt / High-level intent
- Exact Agent Prompt / System Instructions / Key Constraints applied
- Execution Outcome & Code Snippets / Key Decisions
- Cross-Model Handover Notes: "What the next model needs to know before starting"

---

## RULE 5: DIRECTORY INTEGRITY
- NEVER store agent logs, prompts, or operational metadata outside the `Agent/` directory.
- Keep `Agent/` organized, uncorrupted, and committed/tracked.
