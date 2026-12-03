import type { AgentName, ProposedAction } from '@/execution/types';
import type { BindingAction, ReadAction } from '@/types/taskDefinition';
import type { ActionDetails, ActionTool, ReadTool, ToolContext, ToolRegistry } from './types';

/**
 * Default tools (BM-033, Eda).
 *
 * - One action tool per binding action: it only builds the ProposedAction for the executor.
 * - Read tools are placeholders that answer "nothing found yet" until BM-042 / BM-052 register
 *   the simulated search, compare, document and tracking tools with registerReadTool().
 */

/** Which agent card (23 Agents) a step belongs to. */
export const AGENT_FOR: Record<ReadAction | BindingAction, AgentName> = {
  search: 'prices',
  compare: 'prices',
  track: 'prices',
  draft_document: 'messages',
  send_email: 'messages',
  share_data: 'messages',
  book: 'booking',
  contract: 'booking',
  offer: 'prices',
  pay: 'payments',
  deposit: 'payments',
  calendar_add: 'calendar',
  delete: 'calendar',
};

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
    read: Object.fromEntries(READ.map((n) => [n, placeholderReadTool(n)])),
    action: Object.fromEntries(BINDING.map((n) => [n, actionTool(n)])),
  };
}

/** The app's registry. BM-042 / BM-052 replace the placeholders here. */
export const tools: ToolRegistry = createRegistry();

export function registerReadTool(tool: ReadTool, registry: ToolRegistry = tools) {
  registry.read[tool.name] = tool;
}
