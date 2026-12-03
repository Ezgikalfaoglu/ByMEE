/**
 * Shared tool interface (BM-033, Eda).
 *
 * Two kinds of tools:
 * - Read tools (search, compare, draft_document, track) only look things up or prepare a draft.
 *   They change nothing outside Beemy, so the planner may call them directly.
 * - Action tools (book, pay, send_email, share_data, …) never run from here. They only turn a plan
 *   step into a ProposedAction; the executor (src/execution, BM-029) decides allowed / needs
 *   approval / blocked and runs it in the simulator. This is how "authority by code" holds.
 *
 * The real (simulated) tools come in BM-042 (search, compare, documents) and BM-052 (messaging,
 * calendar, tracking); they implement these interfaces.
 */

import type { AgentName, ProposedAction } from '@/execution/types';
import type { Id, Lang } from '@/types/common';
import type { BindingAction, ReadAction, TaskDefinition } from '@/types/taskDefinition';

export type ToolContext = {
  task: TaskDefinition;
  lang: Lang;
};

export type ToolResult<T> = { ok: true; data: T; simulated: boolean } | { ok: false; error: string };

/** A tool that only reads or drafts. */
export interface ReadTool<Input = Record<string, unknown>, Output = unknown> {
  kind: 'read';
  name: ReadAction;
  agent: AgentName;
  run(input: Input, ctx: ToolContext): Promise<ToolResult<Output>>;
}

/** What an action tool needs to describe a binding step. */
export type ActionDetails = {
  title: string;
  amount?: number;
  recipient?: string;
  data?: string[];
  payload?: Record<string, unknown>;
};

/** A tool for a state-changing action. It has no run(): it can only propose. */
export interface ActionTool {
  kind: 'action';
  name: BindingAction;
  agent: AgentName;
  propose(actionId: Id, details: ActionDetails, ctx: ToolContext): ProposedAction;
}

export type Tool = ReadTool | ActionTool;

export type ToolRegistry = {
  read: Partial<Record<ReadAction, ReadTool>>;
  action: Partial<Record<BindingAction, ActionTool>>;
};
