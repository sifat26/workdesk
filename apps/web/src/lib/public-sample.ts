export interface PublicSample {
  readonly classification: 'PUBLIC';
  readonly synthetic: true;
  readonly title: string;
  readonly summary: string;
  readonly collection: string;
  readonly sections: readonly {
    readonly title: string;
    readonly body: string;
  }[];
  readonly checklist: readonly string[];
}

/** Deliberately authored fiction; never substitute real notes or activity here. */
export const publicSample: PublicSample = {
  classification: 'PUBLIC',
  synthetic: true,
  title: 'A calmer start to a project',
  summary: 'A small field guide for turning a loose idea into a clear first task.',
  collection: 'Project fieldnotes',
  sections: [
    {
      title: 'Start with one useful outcome',
      body: 'Describe what someone should be able to do when the first version is ready. Keep the outcome small enough to explain in a sentence.',
    },
    {
      title: 'Keep the context beside the work',
      body: 'Collect the question, the constraint, and the next action in one note. A short explanation is easier to return to than a pile of disconnected fragments.',
    },
    {
      title: 'Leave a clear place to return',
      body: 'End the note with the next concrete action. A future session should begin with a useful starting point, rather than reconstructing the whole idea.',
    },
  ],
  checklist: [
    'Write a one-sentence outcome.',
    'Name the most important constraint.',
    'Choose one small next action.',
  ],
};
