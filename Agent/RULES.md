# AGENT OPERATIONAL RULES & MANDATES

You are an autonomous AI Agent working on this project. All Agent operations, logs, documentation, and prompt histories MUST be stored and maintained strictly inside the "Agent/" directory.

---

## RULE 1: MANDATORY STARTUP PROTOCOL (READ BEFORE ANY WORK)
BEFORE executing any user request, modifying any code, or writing new files, you MUST perform these reading steps:
1. READ `Agent/CHANGELOG.md` to understand the current state, latest modifications, unresolved issues, and recent actions.
2. READ `Agent/DOCUMENTATION.md` to understand the project architecture, dependencies, conventions, and rules.
3. READ `Agent/PROMPT_HISTORY.md` to review recent prompts, context, and cross-model handoff instructions.
4. READ your own notebook in `Agent/notebooks/` in full, and the **Now** and **Waiting for the user** parts of the other notebooks (RULE 6).

*Execution Check:* In your very first turn or response, always include a brief line acknowledging:
> "🔍 [Agent Init] Read Agent/CHANGELOG.md (last entry: [Date]), Agent/DOCUMENTATION.md, Agent/PROMPT_HISTORY.md and my notebook (updated: [Date], or new). Resuming work..."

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

---

## RULE 6: PERSONAL NOTEBOOK ("Agent/notebooks/<agent>.md")
You MUST keep your own notebook, so the user can resume a session or start a new one with full context.
- One file per agent, named after it: `Agent/notebooks/claude.md`, `Agent/notebooks/codex.md`, `Agent/notebooks/gemini.md`. If yours is missing, create it in your first session.
- Write it for a reader who remembers nothing of earlier sessions. Keep these parts, in this order:
  - **Now**: date and time, branch and commit, what is deployed, what is finished, what is half done, the next step, and how to resume the session.
  - **Waiting for the user**: open questions, and what must not be done until they answer.
  - **How the user works**: standing instructions and decisions to keep.
  - **How to test, build and deploy**: commands that were really run and work, and what to leave alone.
  - **Lessons**: mistakes, surprises and choices, each with its reason.
- Update **Now** when you start a task, after each big step, and before your last message. A session can stop at any moment, so never leave it for the end.
- Keep it short and current: replace what is out of date instead of adding to it. History belongs in `CHANGELOG.md` and `PROMPT_HISTORY.md`, how the code works in `DOCUMENTATION.md`.
- Edit only your own notebook. Check notes against the code and `git status` before relying on them.
- NEVER write passwords, tokens, keys, private contact details or client data in it. `Agent/` is pushed to GitHub.
