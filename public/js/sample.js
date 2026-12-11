// All the Me That I Was: 2026 - v 00.11-g
// An invented year for an invented person: a piano tuner who became a restorer.
// Any likeness to a real person is accidental. Used to demonstrate the journal.
export const SAMPLE_YEAR = {
  version: 1,
  year: 2026,
  sample: true,
  reader: null,
  areas: {
    mind: {
      jan: { dial: 2, line: 'Scattered. I had not finished a book in a year.' },
      year: { text: 'Read eleven books, most of them on the ferry. Kept a notebook of ideas for the first time since school.' },
      dec: { dial: 4, line: 'Clearer. I think in whole paragraphs again.' },
    },
    body: {
      jan: { dial: 3, line: 'Walking to the jetty most mornings.' },
      year: { text: 'The walks stopped in March when the workshop got busy. I took the lift more than the stairs.' },
      dec: { dial: 2, line: 'Stiff, and I know why.' },
    },
    kin: {
      jan: { dial: 3, line: 'Saw my sister monthly, friends when it suited.' },
      year: { text: 'Missed two birthdays for workshop deadlines. Taught my niece to tune a string, which was the best afternoon of the year.' },
      dec: { dial: 3, line: 'Fond of everyone, present for few.' },
    },
    hearth: {
      jan: { dial: 3, line: 'A flat above the chandlery. Damp in winter, half unpacked.' },
      year: { text: 'Barely there. I slept at home and lived at the workshop. In August I finally fixed the window and hung the two pictures that had leaned against the wall for a year.' },
      dec: { dial: 3, line: 'Still half unpacked, but the window shuts.' },
    },
    craft: {
      jan: { dial: 2, line: "Tuning other people's pianos and restless about it." },
      year: { text: 'Rented a bench in a shared workshop. Restored a 1920s upright from a wreck and sold it in October.' },
      dec: { dial: 5, line: 'I restore instruments now. People ring me.' },
    },
  },
  dreams: [
    { kind: 'do', horizon: 'next', area: 'craft', text: 'Restore a grand piano from start to finish' },
    { kind: 'do', horizon: 'next', area: 'body', text: 'Walk the coast track end to end' },
    { kind: 'be', horizon: 'five', area: 'kin', text: 'Be someone my niece can ring at any hour' },
    { kind: 'have', horizon: 'five', area: 'craft', text: 'Have a workshop of my own' },
    { kind: 'see', horizon: 'someday', area: null, text: 'See the northern lights' },
  ],
};
