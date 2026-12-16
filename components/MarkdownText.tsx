"use client";

import React from "react";

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-dinkes-50 text-dinkes-800 text-xs font-mono"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        elements.push(
          <pre
            key={`code-${i}`}
            className="my-2 p-3 rounded-xl bg-slate-900 text-slate-100 text-xs overflow-x-auto font-mono"
          >
            <code>{codeBuffer.join("\n")}</code>
          </pre>
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      elements.push(<div key={`sp-${i}`} className="h-2" />);
      continue;
    }

    if (trimmed.startsWith("### ")) {
      elements.push(
        <h4 key={i} className="text-sm font-bold text-dinkes-900 mt-2.5 mb-1">
          {renderInlineFormatting(trimmed.slice(4))}
        </h4>
      );
    } else if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
      const text = trimmed.replace(/^#{1,2}\s+/, "");
      elements.push(
        <h3 key={i} className="text-sm font-bold text-dinkes-950 mt-3 mb-1">
          {renderInlineFormatting(text)}
        </h3>
      );
    } else if (/^[-*]\s+/.test(trimmed)) {
      elements.push(
        <div key={i} className="flex items-start gap-2 pl-1 text-sm leading-relaxed">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-dinkes-500 shrink-0" />
          <span>{renderInlineFormatting(trimmed.replace(/^[-*]\s+/, ""))}</span>
        </div>
      );
    } else if (/^\d+\.\s+/.test(trimmed)) {
      const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
      elements.push(
        <div key={i} className="flex items-start gap-2 pl-1 text-sm leading-relaxed">
          <span className="font-semibold text-dinkes-700 shrink-0">{match?.[1]}</span>
          <span>{renderInlineFormatting(match?.[2] ?? trimmed)}</span>
        </div>
      );
    } else {
      elements.push(
        <p key={i} className="text-sm leading-relaxed">
          {renderInlineFormatting(trimmed)}
        </p>
      );
    }
  }

  return <div className="space-y-1 text-slate-700">{elements}</div>;
}
