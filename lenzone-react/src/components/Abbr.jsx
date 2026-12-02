import React from 'react';

// Plain-English meanings for the league's abbreviations, so a coworker who hovers (or long-presses)
// any "LP" or "PF" on the site can find out what it means. Use <Abbr term="LP" /> anywhere the short
// form appears; pass `children` to show different text (for example "League Points").
const TERMS = {
  LP: 'League Points: 2 for each in-conference win, 1 for each cross-conference win, half for a tie. Seeds 1-5 go to the most LP.',
  PF: 'Points For: all the fantasy points your team has scored this season. It decides the wild card (seed 6) and breaks LP ties.',
  PA: 'Points Against: the fantasy points your opponents scored against you.',
  wPA: 'Weighted Points Against, weighted like the scoring: each week counts two-thirds your in-conference opponent\'s score and one-third your cross-conference opponent\'s.'
};

export default function Abbr({ term, children }) {
  return (
    <abbr title={TERMS[term] || term} className="cursor-help no-underline decoration-dotted underline-offset-2 hover:underline">
      {children || term}
    </abbr>
  );
}

export { TERMS as ABBR_TERMS };
