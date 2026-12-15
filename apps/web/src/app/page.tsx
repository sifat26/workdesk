import Link from 'next/link.js';
import { publicSample } from '../lib/public-sample.ts';

export default function OverviewPage() {
  return (
    <div className="page-content">
      <header className="page-heading">
        <p className="eyebrow">Overview</p>
        <h1>A little room for your next idea.</h1>
        <p className="page-intro">
          A place for useful notes and the context around them. Take a look through a small,
          fictional workspace to see how it could feel.
        </p>
      </header>
      <section className="featured-workspace" aria-labelledby="featured-title">
        <div className="featured-copy">
          <p className="eyebrow">Explore the example</p>
          <h2 id="featured-title">Project fieldnotes</h2>
          <p>
            One thoughtful note. A few clear next actions. Enough structure to find your way back.
          </p>
          <Link className="primary-link" href="/sample">
            Open sample workspace <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="note-preview">
          <span className="note-label">Synthetic PUBLIC note</span>
          <h3>{publicSample.title}</h3>
          <p>{publicSample.summary}</p>
          <div className="note-preview-footer">
            <span>{publicSample.sections.length} short sections</span>
            <span>Read-only example</span>
          </div>
        </div>
      </section>
      <section className="overview-details" aria-labelledby="preview-title">
        <div>
          <p className="eyebrow">Make yourself familiar</p>
          <h2 id="preview-title">A preview with clear boundaries.</h2>
        </div>
        <dl className="boundary-list">
          <div>
            <dt>Explore freely</dt>
            <dd>
              Overview and Sample workspace are working pages. You can move between them at any
              time.
            </dd>
          </div>
          <div>
            <dt>Only fictional content</dt>
            <dd>
              Every example was written for this preview. There are no personal notes or activity
              records.
            </dd>
          </div>
          <div>
            <dt>Just a first look</dt>
            <dd>
              Accounts, editing, capture, vault, and sync are future work and are unavailable here.
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
