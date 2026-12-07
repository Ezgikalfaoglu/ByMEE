/** Shared tool interface (BM-033). Simulated search, compare and document tools: BM-042. Messaging, calendar, tracking: BM-052. */
export { AGENT_FOR, createRegistry, registerReadTool, tools } from './registry';
export type { ActionDetails, ActionTool, ReadTool, Tool, ToolContext, ToolRegistry, ToolResult } from './types';
export { findOptions, kindForTask, searchTool } from './search';
export type { OptionKind, SearchInput, SearchOption } from './search';
export { buildComparison, compareTool, rankOptions } from './compare';
export type { Cell, CompareInput, Comparison, ComparisonRow, RankedOption } from './compare';
export { draftDocument, documentTool, kindForDraft } from './documents';
export type { DocumentKind, Draft, DraftInput } from './documents';
