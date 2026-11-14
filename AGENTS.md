# Rules for humans and AI agents

These rules apply to everyone who changes this repo: the three team members and any AI coding agent (Claude Code, Codex, Cursor, Copilot or anything else). Agents must follow them without being reminded.

## 1. No comments in code

Never write comments in any code or config file. That includes `//`, `/* */`, JSDoc, `#` in YAML, HTML comments, `TODO` or `FIXME` notes and commented-out code. Use clear names instead. Explanations belong in `README.md`. Planned work belongs in the README team split or as `it.todo` in tests.

## 2. A new README revision with every change

Every time you change the app (code, dependencies, structure or behaviour), you write a new README revision in the same commit:

1. Read the revision number in the header block at the top of `README.md`, for example `0002`.
2. Copy the current `README.md` unchanged into `docs/readme-archive/` as `<rev>_<date>_<author-slug>.md`, using the revision, date and author of the README you are archiving. Then add this header block at the very top of the archived file:

   ```
   > **Archived README · Revision <rev>**
   > Date: <date> · Human: <name> · Agent: <agent and model, or none> · Replaced by revision <next rev>

   ```

3. Write the new `README.md` with the next revision number and this header block at the very top:

   ```
   > **README revision <next rev>** · <YYYY-MM-DD>
   > Human: <who asked for the change> · Agent: <agent name (model)>, or none
   > Changes: <one or two sentences on what changed in the app and in the README>
   > Previous revision: [<rev>](docs/readme-archive/<archived file name>)
   ```

4. Update **Current state** so it describes the app as it is right now: what works, what is still a placeholder, what is next.
5. Add a row to the top of the **README history** table, and change the previous row's file column to link to its archive file.

Author slugs are lowercase with dashes, for example `claude-code-opus-5-5`, `codex-gpt-5`, `cursor`, or `human-<name>` for hand-written revisions. Never edit or delete files in `docs/readme-archive/`.

## 3. Say who you are

Agents state their tool and model in the README header and in commit messages, for example a `Co-Authored-By:` trailer. The human column is the team member who asked for the change.

## 4. Ownership

`README.md` lists who owns which files. Only change files in your own area unless the owner agreed. `packages/core/src/types.ts` and `packages/core/src/config.ts` are the shared contract: changing them needs agreement from the whole team and a README revision that explains the change.

## 5. Before every commit

Run `pnpm check`. It must pass. Work on a branch named `<member>/<area>`, for example `b/pitch`, never directly on `main`.
