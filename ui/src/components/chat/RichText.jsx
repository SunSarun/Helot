import { memo, useMemo } from 'react';
import { parseRich } from '../../lib/richText';

function Inline({ nodes }) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case 'text': return node.value;
      case 'break': return <br key={index} />;
      case 'code': return <code key={index} className="rich-code">{node.value}</code>;
      case 'strong': return <strong key={index}><Inline nodes={node.children} /></strong>;
      case 'em': return <em key={index}><Inline nodes={node.children} /></em>;
      case 'u': return <u key={index}><Inline nodes={node.children} /></u>;
      case 's': return <s key={index}><Inline nodes={node.children} /></s>;
      case 'link': return <a key={index} href={node.href} target="_blank" rel="noopener noreferrer nofollow" className="rich-link"><Inline nodes={node.children} /></a>;
      default: return null;
    }
  });
}

function Blocks({ blocks }) {
  return blocks.map((block, index) => {
    switch (block.type) {
      case 'title': return <p key={index} className="rich-title"><Inline nodes={block.content} /></p>;
      case 'subtitle': return <p key={index} className="rich-subtitle"><Inline nodes={block.content} /></p>;
      case 'bullets': return <ul key={index}>{block.lines.map((line, item) => <li key={item}><Inline nodes={line} /></li>)}</ul>;
      case 'numbers': return <ol key={index} start={block.start > 1 ? block.start : undefined}>{block.lines.map((line, item) => <li key={item}><Inline nodes={line} /></li>)}</ol>;
      case 'quote': return <blockquote key={index}><Blocks blocks={block.blocks} /></blockquote>;
      case 'paragraph': return <p key={index}>{block.lines.map((line, item) => <span key={item}>{item > 0 && <br />}<Inline nodes={line} /></span>)}</p>;
      default: return <div key={index} className="rich-gap" aria-hidden="true" />;
    }
  });
}

// Renders a message body. Formatted bodies become React elements (never inserted as HTML);
// older plain-text bodies are shown exactly as they were written.
export const RichText = memo(function RichText({ body, className = '' }) {
  const blocks = useMemo(() => parseRich(body), [body]);
  if (!blocks) return <p className={`whitespace-pre-wrap ${className}`}>{body}</p>;
  return <div className={`rich-text ${className}`}><Blocks blocks={blocks} /></div>;
});
