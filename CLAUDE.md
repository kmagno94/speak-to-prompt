# Working rules for Claude sessions

## Notion writes come last, in one batch
Do all the code work first (edits, tests, commits, pushes). Save every Notion write
(Building Log, Agent Inbox, task pages) for the very end of the task and make them
together in one batch, so Kevin only approves once. If something worth logging comes
up mid-task, hold it for that final batch instead of writing it right away.

## Promote in bundles
Kevin prefers to let staging builds stack up and promote them together in one pass,
up to the 20-build release limit, so there are fewer waits on the Promote check. Don't
suggest promoting after every feature, and don't call a big bundle a problem in the
🔁 Loop check. Only raise it when staging gets close to 20 builds ahead of live.
