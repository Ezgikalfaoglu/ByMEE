/** Shared tool interface (BM-033). Simulated search, compare and document tools: BM-042. Messaging, calendar, tracking: BM-052. */
export { AGENT_FOR, createRegistry, registerReadTool, tools } from './registry';
export type { ActionDetails, ActionTool, ReadTool, Tool, ToolContext, ToolRegistry, ToolResult } from './types';
export { findOptions, kindForTask, searchTool } from './search';
export type { OptionKind, SearchInput, SearchOption } from './search';
export { buildComparison, compareTool, rankOptions } from './compare';
export type { Cell, CompareInput, Comparison, ComparisonRow, RankedOption } from './compare';
export { draftDocument, documentTool, kindForDraft } from './documents';
export type { DocumentKind, Draft, DraftInput } from './documents';
export { CAN_WAIT_KINDS, TONES, URGENT_WITHIN_DAYS, draftReply, inboxTool, nameOf, proposeReply, replySubject, summarizeInbox, triageMail } from './messaging';
export type { CanWaitKind, InboxInput, InboxSummary, Mail, MailKind, ReplyDraft, Tone, TriagedMail, Urgency } from './messaging';
export { ISTANBUL_OFFSET_MS, calendarTool, clashes, dayKey, freeSlots, fromLocal, localTime, proposeCalendarAdd } from './calendar';
export type { CalendarAddPlan, CalendarEntry, CalendarInput, FreeSlotOptions, Slot } from './calendar';
export { Watchlist, trackTool, watchlist } from './tracking';
export type { PricePoint, TrackInput, Watch, WatchChange } from './tracking';
