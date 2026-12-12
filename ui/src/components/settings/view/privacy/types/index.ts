import type { PilotDeckSettings } from '../../../../chat/types/types';
import type { decisions } from '../utils/constants';

export type Decision = typeof decisions[number] | 'default';
export type Rules = Pick<PilotDeckSettings, typeof decisions[number]>;
export type Scope = 'tool' | 'exact' | 'prefix' | 'pattern' | 'folder' | 'single';
export type Draft = { tool: string; scope: Scope; target: string; custom: string };
