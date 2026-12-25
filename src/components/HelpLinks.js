// Help and legal links (SPEC_account_deletion A14, Dan 2026-12-24): the Profile sheet's Help group, and one quiet line
// under the signed-out Sign In / Sign Up pair. The pages live on velayo.ai, one copy: link to them, never repeat their
// words here. Each opens in a new tab. Off grid the tap says "Needs signal for now" (onNeedsSignal) instead of opening
// a page that can't load.
export const HELP_LINKS = {
  support: { label: "Help & support", short: "Support", href: "https://velayo.ai/support" },
  privacy: { label: "Privacy policy", short: "Privacy", href: "https://velayo.ai/privacy" },
  terms: { label: "Terms of service", short: "Terms", href: "https://velayo.ai/terms" },
};

function HelpLink({ link, offline, onNeedsSignal, className, children }) {
  // noopener alone, as the spec asks: velayo.ai is ours, so it may see where a visit came from.
  /* eslint-disable react/jsx-no-target-blank */
  return (
    <a
      className={className}
      href={link.href}
      target="_blank"
      rel="noopener"
      onClick={(e) => { if (offline) { e.preventDefault(); onNeedsSignal(); } }}
    >{children}</a>
  );
  /* eslint-enable react/jsx-no-target-blank */
}

export function HelpGroup({ offline, onNeedsSignal }) {
  return (
    <div className="op-help" role="group" aria-labelledby="op-help-label">
      <div className="op-help-label" id="op-help-label">Help</div>
      {[HELP_LINKS.support, HELP_LINKS.privacy, HELP_LINKS.terms].map((link) => (
        <HelpLink key={link.href} link={link} offline={offline} onNeedsSignal={onNeedsSignal} className="op-help-row">
          <span>{link.label}</span><span aria-hidden="true">→</span>
        </HelpLink>
      ))}
    </div>
  );
}

export function WelcomeLinks({ offline, onNeedsSignal }) {
  return (
    <nav className="home-welcome-links" aria-label="Privacy, terms and support">
      {[HELP_LINKS.privacy, HELP_LINKS.terms, HELP_LINKS.support].map((link, i) => (
        <span key={link.href}>
          {i > 0 && <span aria-hidden="true">·</span>}
          <HelpLink link={link} offline={offline} onNeedsSignal={onNeedsSignal}>{link.short}</HelpLink>
        </span>
      ))}
    </nav>
  );
}
