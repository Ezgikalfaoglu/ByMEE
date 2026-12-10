import type { AgentName, ProposedAction } from '@/execution/types';
import type { BindingAction, ReadAction } from '@/types/taskDefinition';
import { AGENT_FOR } from './agents';
import { compareTool } from './compare';
import { documentTool } from './documents';
import { searchTool } from './search';
import { trackTool } from './tracking';
import type { ActionDetails, ActionTool, ReadTool, ToolContext, ToolRegistry } from './types';

/**
 * Default tools (BM-033, Eda).
 *
 * - One action tool per binding action: it only builds the ProposedAction for the executor.
 * - Read tools: search, compare and draft_document run on the simulator (BM-042); track watches
 *   prices (BM-052). The inbox and the calendar are read with inboxTool / calendarTool (messaging.ts,
 *   calendar.ts): they are `search` steps too, called by the screens and scenarios that need them.
 */

export { AGENT_FOR };

function actionTool(name: BindingAction): ActionTool {
  return {
    kind: 'action',
    name,
    agent: AGENT_FOR[name],
    propose(actionId, details: ActionDetails, ctx: ToolContext): ProposedAction {
      return {
        id: actionId,
        taskId: ctx.task.id,
        type: name,
        title: details.title,
        amount: details.amount,
        recipient: details.recipient,
        data: details.data ?? [],
        payload: details.payload ?? {},
        proposedBy: AGENT_FOR[name],
      };
    },
  };
}

function placeholderReadTool(name: ReadAction): ReadTool {
  return {
    kind: 'read',
    name,
    agent: AGENT_FOR[name],
    run: async () => ({ ok: true, data: [], simulated: true }),
  };
}

const BINDING: BindingAction[] = ['book', 'pay', 'deposit', 'contract', 'send_email', 'share_data', 'calendar_add', 'delete', 'offer'];
const READ: ReadAction[] = ['search', 'compare', 'draft_document', 'track'];

export function createRegistry(): ToolRegistry {
  return {
    read: {
      ...Object.fromEntries(READ.map((n) => [n, placeholderReadTool(n)])),
      search: searchTool as ReadTool,
      compare: compareTool as ReadTool,
      draft_document: documentTool as ReadTool,
      track: trackTool as ReadTool,
    },
    action: Object.fromEntries(BINDING.map((n) => [n, actionTool(n)])),
  };
}

/** The app's registry. */
export const tools: ToolRegistry = createRegistry();

export function registerReadTool(tool: ReadTool, registry: ToolRegistry = tools) {
  registry.read[tool.name] = tool;
}
