import { LEARN_SECTIONS } from '../data/docs.ts';

export function LearnView() {
  return (
    <div className="space-y-8 animate-view-in max-w-5xl">
      <div className="pb-4 border-b border-[var(--border-hairline)] space-y-1">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
          System Prompts vs. Master Prompts
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)] max-w-2xl">
          How to separate durable behavioral guardrails from reusable parameterized task templates so your prompts stay reliable as models and workflows evolve.
        </p>
      </div>

      {/* Crisp architectural inline SVG diagram */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] bg-arch-grid p-6 overflow-x-auto">
        <svg
          viewBox="0 0 820 210"
          className="w-full min-w-[640px] h-auto"
          role="img"
          aria-label="Architecture diagram showing System Prompt layer, Master Prompt blueprint, and Runtime Variable Intake feeding the final model call"
        >
          {/* Layer 1: System Prompt */}
          <rect
            x="16"
            y="24"
            width="210"
            height="162"
            rx="10"
            fill="var(--bg-surface)"
            stroke="var(--accent)"
            strokeWidth="1.5"
          />
          <rect x="16" y="24" width="210" height="32" rx="10" fill="var(--accent-soft)" />
          <text
            x="32"
            y="45"
            fontSize="12"
            fontWeight="700"
            fill="var(--accent-text)"
            fontFamily="var(--font-display)"
          >
            1. System Prompt
          </text>
          <text x="32" y="78" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            Role &amp; working style
          </text>
          <text x="32" y="100" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            Accuracy &amp; safety rules
          </text>
          <text x="32" y="122" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            Voice, tone &amp; refusal policy
          </text>
          <text x="32" y="158" fontSize="10.5" fill="var(--text-muted)" fontFamily="var(--font-mono)">
            Changes rarely · versioned
          </text>

          {/* Arrow 1 */}
          <path d="M226 105 L268 105" stroke="var(--border-strong)" strokeWidth="1.5" />
          <path d="M262 100 L270 105 L262 110" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />

          {/* Layer 2: Master Prompt Blueprint */}
          <rect
            x="274"
            y="24"
            width="225"
            height="162"
            rx="10"
            fill="var(--bg-surface)"
            stroke="var(--border-strong)"
            strokeWidth="1.5"
          />
          <rect x="274" y="24" width="225" height="32" rx="10" fill="var(--bg-subtle)" />
          <text
            x="290"
            y="45"
            fontSize="12"
            fontWeight="700"
            fill="var(--text-primary)"
            fontFamily="var(--font-display)"
          >
            2. Master Prompt Template
          </text>
          <text x="290" y="78" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            Repeatable task structure
          </text>
          <text x="290" y="100" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-mono)">
            {'{{audience}}, {{constraints}}'}
          </text>
          <text x="290" y="122" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            Explicit output format
          </text>
          <text x="290" y="158" fontSize="10.5" fill="var(--text-muted)" fontFamily="var(--font-mono)">
            Reusable blueprint
          </text>

          {/* Arrow 2 */}
          <path d="M499 105 L541 105" stroke="var(--border-strong)" strokeWidth="1.5" />
          <path d="M535 100 L543 105 L535 110" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />

          {/* Layer 3: Compiled Run */}
          <rect
            x="547"
            y="24"
            width="255"
            height="162"
            rx="10"
            fill="var(--bg-surface)"
            stroke="var(--success)"
            strokeWidth="1.5"
          />
          <rect x="547" y="24" width="255" height="32" rx="10" fill="var(--success-soft)" />
          <text
            x="563"
            y="45"
            fontSize="12"
            fontWeight="700"
            fill="var(--success)"
            fontFamily="var(--font-display)"
          >
            3. Verified Request Payload
          </text>
          <text x="563" y="78" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            Single-pass variable fill
          </text>
          <text x="563" y="100" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            Pre-send secret &amp; override scan
          </text>
          <text x="563" y="122" fontSize="11.5" fill="var(--text-secondary)" fontFamily="var(--font-sans)">
            API test, A/B diff, or platform send
          </text>
          <text x="563" y="158" fontSize="10.5" fill="var(--text-muted)" fontFamily="var(--font-mono)">
            Logged with latency &amp; tokens
          </text>
        </svg>
      </div>

      {/* Comparison table */}
      <section className="space-y-3">
        <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Side-by-side comparison</h2>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold w-40">Dimension</th>
                  <th className="px-4 py-2.5 font-semibold">System Prompt</th>
                  <th className="px-4 py-2.5 font-semibold">Master Prompt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {LEARN_SECTIONS.comparison.map((row) => (
                  <tr key={row.dimension}>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)] align-top">
                      {row.dimension}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] align-top leading-relaxed">
                      {row.systemPrompt}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] align-top leading-relaxed">
                      {row.masterPrompt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Why it matters */}
      <section className="space-y-3">
        <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Why this separation matters</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LEARN_SECTIONS.whyItMatters.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5"
            >
              <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">{item.title}</h3>
              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Weak vs Strong examples */}
      <section className="space-y-3">
        <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Weak vs. strong examples</h2>
        <div className="space-y-4">
          {LEARN_SECTIONS.weakVsStrong.map((ex) => (
            <div
              key={ex.topic}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[13px] font-semibold text-[var(--text-primary)]">
                {ex.topic}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)]">
                <div className="p-4 space-y-1.5">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--danger)]">
                    Weak prompt
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)] font-mono leading-relaxed">
                    {ex.weak}
                  </p>
                </div>
                <div className="p-4 space-y-2">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--success)]">
                    Strong layered prompt
                  </div>
                  <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
                    <strong className="text-[var(--text-primary)]">System:</strong> {ex.strongSystem}
                  </p>
                  <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
                    <strong className="text-[var(--text-primary)]">Prompt:</strong> {ex.strongPrompt}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Anti-patterns & Glossary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="space-y-3">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Common anti-patterns</h2>
          <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
            {LEARN_SECTIONS.antiPatterns.map((ap) => (
              <div key={ap.title} className="py-3 space-y-1">
                <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)]">{ap.title}</h3>
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{ap.fix}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Plain-language glossary</h2>
          <dl className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
            {LEARN_SECTIONS.glossary.map((g) => (
              <div key={g.term} className="py-3 space-y-0.5">
                <dt className="text-[13.5px] font-semibold text-[var(--text-primary)]">{g.term}</dt>
                <dd className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{g.def}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
