import type { PublicSample } from '../lib/public-sample.ts';

export function PublicSampleView({ sample }: { readonly sample: PublicSample }) {
  return (
    <article className="document" aria-labelledby="document-title">
      <header className="document-header">
        <p className="eyebrow">Synthetic PUBLIC note · {sample.collection}</p>
        <h2 id="document-title">{sample.title}</h2>
        <p className="document-summary">{sample.summary}</p>
      </header>
      <div className="document-body">
        {sample.sections.map((section) => (
          <section key={section.title}>
            <h3>{section.title}</h3>
            <p>{section.body}</p>
          </section>
        ))}
        <section className="document-checklist">
          <h3>A starting checklist</h3>
          <p>This is an example list, not an interactive task tracker.</p>
          <ol>
            {sample.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </section>
      </div>
    </article>
  );
}
