import Link from 'next/link.js';

export default function NotFoundPage() {
  return (
    <div className="page-content not-found">
      <p className="eyebrow">Page not found</p>
      <h1>This page is outside the preview.</h1>
      <p className="page-intro">
        This shell includes Overview and Sample workspace. Choose either page to continue exploring.
      </p>
      <Link className="primary-link" href="/">
        Return to overview <span aria-hidden="true">↗</span>
      </Link>
    </div>
  );
}
