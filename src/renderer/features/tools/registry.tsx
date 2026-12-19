import type { ComponentType, ReactNode } from 'react';
import { Base64Icon, Base64TextIcon, HtmlIcon, JsonIcon, KeyIcon, SvgIcon } from '../../components/Icons';
import { Base64Viewer } from './base64/Base64Viewer';
import { Base64Text } from './base64-text/Base64Text';
import { HtmlText } from './html/HtmlText';
import { JsonTools } from './json/JsonTools';
import { JwtDecoder } from './jwt/JwtDecoder';
import { SvgEditor } from './svg/SvgEditor';

/** A tool. Tools do not depend on the open vault; add new ones to TOOLS. */
export interface Tool {
  id: string;
  name: string;
  /** Section of the Tools panel the tool is listed under. */
  category: 'Content Tools' | 'Dev Tools';
  description: string;
  /** A few words for the side panel. */
  summary: string;
  icon: ReactNode;
  /** Extra words the command palette matches on. */
  keywords: string[];
  component: ComponentType;
}

export const TOOLS: Tool[] = [
  {
    id: 'base64',
    name: 'Base64 viewer',
    category: 'Content Tools',
    description: 'Decode base64 or a data URI and see what is inside, or turn a file into base64.',
    summary: 'Decode or encode files',
    icon: <Base64Icon size={16} />,
    keywords: ['base64', 'data uri', 'decode', 'encode', 'image', 'pdf', 'binary', 'file type'],
    component: Base64Viewer
  },
  {
    id: 'svg',
    name: 'SVG editor',
    category: 'Content Tools',
    description: 'Edit SVG code with a live preview, then save it as SVG or PNG.',
    summary: 'Edit and preview drawings',
    icon: <SvgIcon size={16} />,
    keywords: ['svg', 'vector', 'icon', 'image', 'draw', 'render', 'png', 'convert'],
    component: SvgEditor
  },
  {
    id: 'json',
    name: 'JSON tools',
    category: 'Dev Tools',
    description: 'Beautify or minify JSON, sort keys, and find syntax errors by line and column.',
    summary: 'Format, minify and check',
    icon: <JsonIcon size={16} />,
    keywords: ['json', 'beautify', 'format', 'prettify', 'minify', 'validate', 'pretty print'],
    component: JsonTools
  },
  {
    id: 'jwt',
    name: 'JWT decoder',
    category: 'Dev Tools',
    description: 'Read a token’s header and claims, check expiry and verify the signature.',
    summary: 'Read and verify tokens',
    icon: <KeyIcon size={16} />,
    keywords: ['jwt', 'token', 'jws', 'jwe', 'bearer', 'oauth', 'claims', 'signature', 'decode'],
    component: JwtDecoder
  },
  {
    id: 'base64-text',
    name: 'Base64 encode / decode',
    category: 'Dev Tools',
    description: 'Turn text into base64 and back, with a URL-safe option.',
    summary: 'Text to base64 and back',
    icon: <Base64TextIcon size={16} />,
    keywords: ['base64', 'base64url', 'encode', 'decode', 'text', 'string'],
    component: Base64Text
  },
  {
    id: 'html',
    name: 'HTML encode / decode',
    category: 'Dev Tools',
    description: 'Escape text for HTML, or turn entities back into characters.',
    summary: 'Escape and unescape',
    icon: <HtmlIcon size={16} />,
    keywords: ['html', 'entities', 'entity', 'escape', 'unescape', 'encode', 'decode', 'xml'],
    component: HtmlText
  }
];

export const findTool = (id: string) => TOOLS.find((t) => t.id === id);
