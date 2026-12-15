import type { Metadata } from 'next';
import Link from 'next/link.js';
import { PublicSampleView } from '../../components/public-sample.tsx';
import { publicSample } from '../../lib/public-sample.ts';

export const metadata: Metadata = { title: 'Sample workspace' };

export default function SamplePage() {
  return (
    <div className="page-content">
      <header className="page-heading sample-heading">
        <div>
          <p className="eyebrow">Sample workspace</p>
          <h1>Project fieldnotes</h1>
          <p className="page-intro">
            A fictional collection for thinking through the start of a project.
          </p>
        </div>
        <Link className="text-link" href="/">
          Back to overview <span aria-hidden="true">↗</span>
        </Link>
      </header>
      <div className="sample-grid">
        <PublicSampleView sample={publicSample} />
        <aside className="context-panel" aria-labelledby="context-title">
          <p className="eyebrow">Alongside the note</p>
          <h2 id="context-title">A bit of context</h2>
          <dl>
            <div>
              <dt>Collection</dt>
              <dd>{publicSample.collection}</dd>
            </div>
            <div>
              <dt>Classification</dt>
              <dd>{publicSample.classification} · Synthetic</dd>
            </div>
            <div>
              <dt>Format</dt>
              <dd>Example note + checklist</dd>
            </div>
          </dl>
          <div className="context-note">
            <h3>Keep the next action close.</h3>
            <p>
              A short checklist can give a note a useful ending and the next session a place to
              begin.
            </p>
          </div>
          <p className="muted">
            Reading only. Editing and saving are not available in this preview.
          </p>
        </aside>
      </div>
    </div>
  );
}
