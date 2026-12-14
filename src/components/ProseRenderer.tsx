import React from 'react';

interface ProseRendererProps {
  content: string;
}

export function ProseRenderer({ content }: ProseRendererProps) {
  const blocks = content
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  let renderedFirstParagraph = false;

  return (
    <div className="space-y-6 text-[17px] leading-[1.78] text-[#27272A]">
      {blocks.map((block, index) => {
        if (block.startsWith('## ')) {
          return (
            <h2
              key={index}
              className="pt-4 font-serif text-2xl font-semibold tracking-tight text-[#09090B]"
            >
              {block.slice(3).trim()}
            </h2>
          );
        }

        if (block.startsWith('### ')) {
          return (
            <h3
              key={index}
              className="pt-2 font-serif text-xl font-semibold tracking-tight text-[#09090B]"
            >
              {block.slice(4).trim()}
            </h3>
          );
        }

        if (block.startsWith('> ')) {
          const quoteText = block
            .split('\n')
            .map((line) => line.replace(/^>\s?/, '').trim())
            .join(' ');
          return (
            <blockquote
              key={index}
              className="my-8 border-y border-[#E4E4E7] py-6 text-center font-serif text-xl italic leading-relaxed text-[#18181B]"
            >
              {quoteText}
            </blockquote>
          );
        }

        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        const isOrderedList = lines.length > 0 && lines.every((l) => /^\d+\.\s+/.test(l));
        if (isOrderedList) {
          return (
            <ol key={index} className="space-y-2.5 pl-6 list-decimal marker:text-[#1E3A8A] marker:font-medium">
              {lines.map((line, i) => (
                <li key={i} className="pl-1.5">
                  {line.replace(/^\d+\.\s+/, '')}
                </li>
              ))}
            </ol>
          );
        }

        const isBulletList = lines.length > 0 && lines.every((l) => /^[-*]\s+/.test(l));
        if (isBulletList) {
          return (
            <ul key={index} className="space-y-2.5 pl-6 list-disc marker:text-[#1E3A8A]">
              {lines.map((line, i) => (
                <li key={i} className="pl-1.5">
                  {line.replace(/^[-*]\s+/, '')}
                </li>
              ))}
            </ul>
          );
        }

        const isDropCap = !renderedFirstParagraph;
        renderedFirstParagraph = true;

        return (
          <p
            key={index}
            className={
              isDropCap
                ? 'first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-serif first-letter:text-5xl first-letter:font-semibold first-letter:leading-none first-letter:text-[#09090B]'
                : ''
            }
          >
            {block.split('\n').map((line, i, arr) => (
              <React.Fragment key={i}>
                {line}
                {i < arr.length - 1 ? <br /> : null}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
