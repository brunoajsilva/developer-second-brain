declare module '*.css';
declare module '*?url' { const url: string; export default url; }
declare module '*?raw' { const text: string; export default text; }

declare module 'markdown-it-footnote' { import type { PluginSimple } from 'markdown-it'; const p: PluginSimple; export default p; }
declare module 'markdown-it-deflist' { import type { PluginSimple } from 'markdown-it'; const p: PluginSimple; export default p; }
declare module 'markdown-it-sub' { import type { PluginSimple } from 'markdown-it'; const p: PluginSimple; export default p; }
declare module 'markdown-it-sup' { import type { PluginSimple } from 'markdown-it'; const p: PluginSimple; export default p; }
declare module 'markdown-it-mark' { import type { PluginSimple } from 'markdown-it'; const p: PluginSimple; export default p; }
declare module 'markdown-it-abbr' { import type { PluginSimple } from 'markdown-it'; const p: PluginSimple; export default p; }
declare module 'markdown-it-emoji' { import type { PluginSimple } from 'markdown-it'; export const full: PluginSimple; export const light: PluginSimple; export const bare: PluginSimple; }
