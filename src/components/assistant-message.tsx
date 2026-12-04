import { Fragment } from "react";
/** Render a small safe Markdown subset as React nodes; model HTML is always text. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2,-2)}</strong> : part.startsWith("`") && part.endsWith("`") ? <code key={i}>{part.slice(1,-1)}</code> : <Fragment key={i}>{part}</Fragment>);
}
export default function AssistantMessage({text}:{text:string}) {
  return <div className="assistant-markdown">{text.split(/(```[\s\S]*?```)/g).map((part, index) => {
    if(part.startsWith("```")) { const source=part.slice(3,-3).replace(/^[\w+-]*\n/,"");return <pre key={index}><code>{source}</code></pre>; }
    return <Fragment key={index}>{part.split(/\n\s*\n/).map((block, i) => {
      const lines=block.split("\n");
      if(lines.every(line=>/^\s*[-*] /.test(line)))return <ul key={i}>{lines.map((line,n)=><li key={n}>{inline(line.replace(/^\s*[-*] /,""))}</li>)}</ul>;
      if(lines.every(line=>/^\s*\d+\. /.test(line)))return <ol key={i}>{lines.map((line,n)=><li key={n}>{inline(line.replace(/^\s*\d+\. /,""))}</li>)}</ol>;
      if(/^#{1,6} /.test(block))return <h4 key={i}>{inline(block.replace(/^#{1,6} /,""))}</h4>;
      return block ? <p key={i}>{inline(block)}</p> : null;
    })}</Fragment>;
  })}</div>;
}
